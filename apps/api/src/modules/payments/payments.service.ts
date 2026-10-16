import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AccountType,
  PaymentProvider,
  PaymentTxStatus,
  Prisma,
  Role,
  type Order,
  type Payment,
  type PaymentMethod,
  type PaymentPurpose,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import type {
  ContentLang,
  CreatedPayment,
  OrderDetail,
  PaymentAction,
  PaymentMethodOption,
  PaymentView,
} from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import type { JwtUser } from '../auth/decorators/current-user.decorator';
import { ORDER_DETAIL_INCLUDE } from '../orders/orders.includes';
import { toOrderDetail } from '../orders/orders.mapper';
import { derivePaymentState, type PaymentState } from './payment-state';
import { selectAvailableMethods } from './method-availability';
import { isAllowedReturnUrl, parseReturnUrlPrefixes, withPaymentId } from './return-url';
import {
  PaymentLedgerService,
  receivedDate,
  type ManualPaymentInput,
} from './payment-ledger.service';
import { lockOrder } from './order-lock';
import { voidStaleAttempts } from './stale-attempts';
import { paymentPurposeText, toMethodOption, toPaymentView } from './payments.mapper';
import { PaymentProviderRegistry } from './providers/provider-registry';
import type { CreatePaymentInput, PaymentProviderAdapter } from './providers/payment-provider';
import { StaffScopeService } from '../access/staff-scope.service';

export interface CreateAttemptInput {
  methodCode: string;
  returnUrl?: string;
}

export interface MarkReceivedInput {
  reference: string;
  receivedAt?: string;
}

// One buyer may start this many attempts per window (each can call a provider).
const ATTEMPTS_PER_WINDOW = 10;
const ATTEMPT_WINDOW_SECONDS = 60;

/**
 * Buyer and manager payment flows. Money is never written here — every status
 * change goes through PaymentLedgerService.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: PaymentProviderRegistry,
    private readonly ledger: PaymentLedgerService,
    private readonly config: ConfigService,
    private readonly redis: RedisService,
    private readonly scope: StaffScopeService,
  ) {}

  // ─── Buyer ───

  async listMethodsForOrder(
    orderId: string,
    user: JwtUser,
    lang: ContentLang,
  ): Promise<PaymentMethodOption[]> {
    const { order, accountType } = await this.loadOrderFor(orderId, user);
    const state = derivePaymentState(order);
    if (!state.purpose) return [];

    const methods = await this.availableMethods(order, accountType, state.purpose, state.amountDue);
    return methods.map((m) => toMethodOption(m, this.flowOf(m), lang));
  }

  async createAttempt(
    orderId: string,
    user: JwtUser,
    input: CreateAttemptInput,
  ): Promise<CreatedPayment> {
    await this.limitAttemptRate(user.sub);
    const { order, accountType } = await this.loadOrderFor(orderId, user);
    const state = derivePaymentState(order);
    if (!state.purpose) {
      throw new ConflictException('Nothing is payable on this order right now');
    }

    const method = await this.prisma.paymentMethod.findUnique({ where: { code: input.methodCode } });
    const offered =
      method !== null &&
      (await this.availableMethods(order, accountType, state.purpose, state.amountDue)).some(
        (m) => m.id === method.id,
      );
    if (!method || !offered) {
      throw new BadRequestException('This payment method is not available for this order');
    }

    // Offered ⇒ the adapter is registered and ready.
    const adapter = this.registry.find(method.provider) as PaymentProviderAdapter;
    const returnUrl = adapter.kind === 'online' ? this.checkReturnUrl(input.returnUrl) : null;

    const claim = await this.claimAttempt(order.id, method, adapter, returnUrl, user.sub);
    if (claim.reused) {
      return {
        payment: toPaymentView({ ...claim.payment, method: { code: method.code } }),
        action: await this.actionFor(claim.payment, adapter, order, method),
      };
    }
    const payment = claim.payment;

    let result;
    try {
      result = await adapter.createPayment(this.createInput(payment, order, method));
    } catch (err) {
      // Buyers see a stable code; what the provider actually said stays in the log.
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: PaymentTxStatus.FAILED, failureReason: 'provider_unavailable' },
      });
      this.logger.error(
        `Payment ${payment.id} (${method.provider}) could not be created: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      throw new BadGatewayException('The payment provider is unavailable. Please try again.');
    }

    const saved = await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        providerPaymentId: result.providerPaymentId,
        providerStatus: result.providerStatus,
        confirmationUrl: result.action.type === 'redirect' ? result.action.url : null,
        expiresAt: result.expiresAt,
      },
    });

    return {
      payment: toPaymentView({ ...saved, method: { code: method.code } }),
      action: result.action,
    };
  }

  async getAttempt(orderId: string, paymentId: string, user: JwtUser): Promise<PaymentView> {
    await this.loadOrderFor(orderId, user);
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { method: { select: { code: true } } },
    });
    if (!payment || payment.orderId !== orderId) {
      throw new NotFoundException('Payment not found');
    }
    return toPaymentView(payment);
  }

  // ─── Manager ───

  async recordManualPayment(
    orderId: string,
    manager: JwtUser,
    input: ManualPaymentInput,
  ): Promise<OrderDetail> {
    await this.loadOrderFor(orderId, manager);
    await this.ledger.recordManualPayment(orderId, manager.sub, input);
    return this.orderDetail(orderId);
  }

  async markReceived(
    paymentId: string,
    manager: JwtUser,
    input: MarkReceivedInput,
  ): Promise<OrderDetail> {
    const paidAt = receivedDate(input.receivedAt);
    const payment = await this.pendingBankTransfer(paymentId, manager);
    const applied = await this.ledger.applyProviderStatus(
      payment.id,
      {
        status: PaymentTxStatus.SUCCEEDED,
        providerStatus: 'received',
        amount: new Decimal(payment.amount).toFixed(2),
        currency: payment.currency,
      },
      { recordedById: manager.sub, reference: input.reference.trim(), paidAt },
    );
    if (!applied) throw new ConflictException('This payment was settled in the meantime');
    return this.orderDetail(payment.orderId);
  }

  async cancelAttempt(paymentId: string, manager: JwtUser): Promise<OrderDetail> {
    const payment = await this.pendingBankTransfer(paymentId, manager);
    await this.ledger.applyProviderStatus(
      payment.id,
      {
        status: PaymentTxStatus.CANCELED,
        providerStatus: 'canceled',
        amount: new Decimal(payment.amount).toFixed(2),
        currency: payment.currency,
        failureReason: 'canceled_by_manager',
      },
      { recordedById: manager.sub },
    );
    return this.orderDetail(payment.orderId);
  }

  // ─── Internals ───

  /**
   * The order, if the caller may see it: staff the orders of their countries
   * (the owner every order), anyone else only their own (404 otherwise).
   * Fail-closed — a future role is treated as a buyer until someone decides
   * otherwise.
   */
  private async loadOrderFor(
    orderId: string,
    user: JwtUser,
  ): Promise<{ order: Order; accountType: AccountType }> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    const isStaff = user.role === Role.MANAGER || user.role === Role.OWNER;
    const visible =
      order !== null &&
      (isStaff
        ? this.scope.covers(await this.scope.scopeOf(user), order.country)
        : order.userId === user.sub);
    if (!order || !visible) {
      throw new NotFoundException('Order not found');
    }
    const owner = await this.prisma.user.findUnique({
      where: { id: order.userId },
      select: { accountType: true },
    });
    return { order, accountType: owner?.accountType ?? AccountType.INDIVIDUAL };
  }

  private async availableMethods(
    order: Order,
    accountType: AccountType,
    purpose: PaymentPurpose,
    amount: Decimal,
  ): Promise<PaymentMethod[]> {
    const methods = await this.prisma.paymentMethod.findMany();
    const ready = new Set(
      methods.filter((m) => this.registry.readiness(m).ready).map((m) => m.code),
    );
    return selectAvailableMethods(methods, {
      country: order.country,
      accountType,
      purpose,
      amount,
      isProviderReady: (m) => ready.has(m.code),
    });
  }

  /**
   * Each attempt can call out to a provider, so one buyer starting attempts in
   * a loop is throttled. Fails open: a Redis outage must not stop payments.
   */
  private async limitAttemptRate(userId: string): Promise<void> {
    let allowed = true;
    try {
      ({ allowed } = await this.redis.checkRateLimit(
        `ratelimit:payments:create:${userId}`,
        ATTEMPTS_PER_WINDOW,
        ATTEMPT_WINDOW_SECONDS,
      ));
    } catch (err) {
      this.logger.warn(`Payment rate limit unavailable: ${err instanceof Error ? err.message : err}`);
    }
    if (!allowed) {
      throw new HttpException('Too many payment attempts. Please wait a minute.', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private flowOf(method: PaymentMethod): PaymentMethodOption['flow'] {
    return this.registry.find(method.provider)?.kind === 'online' ? 'redirect' : 'offline';
  }

  private checkReturnUrl(returnUrl: string | undefined): string {
    const prefixes = parseReturnUrlPrefixes(this.config.get<string>('PAYMENT_RETURN_URL_PREFIXES'));
    if (!returnUrl || !isAllowedReturnUrl(returnUrl, prefixes)) {
      throw new BadRequestException('returnUrl is missing or not allowed');
    }
    return returnUrl;
  }

  /**
   * Finds or creates the attempt under the order row lock, re-reading the
   * amount due there: two taps arriving together cannot both create a payable
   * attempt, and money that landed since the pay screen opened is respected.
   */
  private async claimAttempt(
    orderId: string,
    method: PaymentMethod,
    adapter: PaymentProviderAdapter,
    returnUrl: string | null,
    createdById: string,
  ): Promise<{ payment: Payment; reused: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, orderId);
      const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
      const state = derivePaymentState(order);
      if (!state.purpose) {
        throw new ConflictException('Nothing is payable on this order right now');
      }

      const reusable = await this.findReusableAttempt(tx, order, state, method, adapter, returnUrl);
      if (reusable) return { payment: reusable, reused: true };

      const payment = await tx.payment.create({
        data: {
          orderId,
          methodId: method.id,
          provider: method.provider,
          purpose: state.purpose,
          amount: state.amountDue,
          currency: order.currency,
          returnUrl,
          createdById,
        },
      });
      // The buyer switched method or device: the older attempt for this stage
      // must not stay payable alongside the new one.
      await voidStaleAttempts(tx, orderId, 'superseded', {
        purpose: state.purpose,
        exceptPaymentId: payment.id,
      });
      return { payment, reused: false };
    });
  }

  /**
   * A double tap, or reopening the pay screen, must not create a second
   * attempt that could be paid twice: a PENDING, unexpired attempt for the same
   * stage, amount, method and return URL is handed back instead.
   */
  private async findReusableAttempt(
    tx: Prisma.TransactionClient,
    order: Order,
    state: PaymentState,
    method: PaymentMethod,
    adapter: PaymentProviderAdapter,
    returnUrl: string | null,
  ): Promise<Payment | null> {
    const existing = await tx.payment.findFirst({
      where: {
        orderId: order.id,
        methodId: method.id,
        purpose: state.purpose as PaymentPurpose,
        status: PaymentTxStatus.PENDING,
        amount: state.amountDue,
        returnUrl,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!existing) return null;
    if (adapter.kind === 'online' && !existing.confirmationUrl) return null;
    return existing;
  }

  private async actionFor(
    payment: Payment,
    adapter: PaymentProviderAdapter,
    order: Order,
    method: PaymentMethod,
  ): Promise<PaymentAction> {
    if (adapter.kind === 'online') {
      return { type: 'redirect', url: payment.confirmationUrl as string };
    }
    // Offline adapters have no side effects: rebuilding the instructions is safe.
    return (await adapter.createPayment(this.createInput(payment, order, method))).action;
  }

  private createInput(payment: Payment, order: Order, method: PaymentMethod): CreatePaymentInput {
    return {
      paymentId: payment.id,
      amount: new Decimal(payment.amount),
      currency: payment.currency,
      purpose: payment.purpose,
      description: paymentPurposeText(order.orderNumber, payment.purpose, order.depositPercent),
      order: { id: order.id, orderNumber: order.orderNumber },
      method: { providerMethod: method.providerMethod, settings: method.settings },
      returnUrl: payment.returnUrl ? withPaymentId(payment.returnUrl, payment.id) : null,
    };
  }

  /**
   * A pending bank transfer the manager may settle by hand. Another region's
   * payment is "not found" before anything about its state is said.
   */
  private async pendingBankTransfer(paymentId: string, manager: JwtUser): Promise<Payment> {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundException('Payment not found');
    await this.loadOrderFor(payment.orderId, manager);
    if (payment.provider !== PaymentProvider.BANK_TRANSFER) {
      throw new ConflictException('Only bank transfers are confirmed by hand');
    }
    if (payment.status === PaymentTxStatus.SUCCEEDED) {
      throw new ConflictException('This payment is already succeeded');
    }
    if (payment.status !== PaymentTxStatus.PENDING) {
      // A voided invoice can still be paid from the buyer's bank: the money is
      // then booked as a manual payment, not by reviving the invoice.
      throw new ConflictException(
        `This payment is already ${payment.status.toLowerCase()}. ` +
          'If the money arrived anyway, record it as a manual payment.',
      );
    }
    return payment;
  }

  private async orderDetail(orderId: string): Promise<OrderDetail> {
    const order = await this.prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: ORDER_DETAIL_INCLUDE,
    });
    return toOrderDetail(order);
  }
}
