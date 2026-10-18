import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  type AccountType,
  type Country,
  type PaymentMethod,
  type PaymentProvider,
  type PaymentPurpose,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import type { PaymentMethodAdmin } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { toMethodAdmin } from './payments.mapper';
import { PaymentProviderRegistry } from './providers/provider-registry';

/** Every writable field of a method; all optional for an update. */
export interface PaymentMethodChanges {
  providerMethod?: string | null;
  countries?: Country[];
  accountTypes?: AccountType[];
  purposes?: PaymentPurpose[];
  minAmount?: number | null;
  maxAmount?: number | null;
  isEnabled?: boolean;
  sortOrder?: number;
  name?: string;
  nameEn?: string | null;
  nameTr?: string | null;
  nameFa?: string | null;
  nameEs?: string | null;
  description?: string | null;
  descriptionEn?: string | null;
  descriptionTr?: string | null;
  descriptionFa?: string | null;
  descriptionEs?: string | null;
  settings?: Record<string, unknown> | null;
}

export interface NewPaymentMethod extends PaymentMethodChanges {
  code: string;
  provider: PaymentProvider;
  name: string;
}

// Optional text: blank means "no translation", stored as NULL like the catalog.
const OPTIONAL_TEXT = [
  'nameEn', 'nameTr', 'nameFa', 'nameEs',
  'description', 'descriptionEn', 'descriptionTr', 'descriptionFa', 'descriptionEs',
  'providerMethod',
] as const;

/**
 * The owner's catalog of payment methods: which provider, offered where, to
 * whom, in what order and under which names. Credentials are never stored here.
 */
@Injectable()
export class PaymentMethodsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: PaymentProviderRegistry,
  ) {}

  async list(): Promise<PaymentMethodAdmin[]> {
    const methods = await this.prisma.paymentMethod.findMany({
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    });
    return methods.map((m) => this.toAdmin(m));
  }

  async create(input: NewPaymentMethod): Promise<PaymentMethodAdmin> {
    const existing = await this.prisma.paymentMethod.findUnique({ where: { code: input.code } });
    if (existing) throw new ConflictException(`A payment method "${input.code}" already exists`);

    const data = this.normalize(input);
    this.assertConsistent({
      provider: input.provider,
      isEnabled: data.isEnabled ?? false,
      countries: data.countries ?? [],
      minAmount: data.minAmount ?? null,
      maxAmount: data.maxAmount ?? null,
      settings: data.settings ?? null,
    });

    const created = await this.prisma.paymentMethod.create({
      data: {
        ...data,
        code: input.code,
        provider: input.provider,
        name: input.name.trim(),
        countries: data.countries ?? [],
        settings: toJson(data.settings),
      },
    });
    return this.toAdmin(created);
  }

  async update(id: string, changes: PaymentMethodChanges): Promise<PaymentMethodAdmin> {
    const existing = await this.prisma.paymentMethod.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Payment method not found');

    const data = this.normalize(changes);
    this.assertConsistent({
      provider: existing.provider,
      isEnabled: data.isEnabled ?? existing.isEnabled,
      countries: data.countries ?? existing.countries,
      minAmount: data.minAmount !== undefined ? data.minAmount : existing.minAmount,
      maxAmount: data.maxAmount !== undefined ? data.maxAmount : existing.maxAmount,
      settings: data.settings !== undefined ? data.settings : existing.settings,
    });

    const updated = await this.prisma.paymentMethod.update({
      where: { id },
      data: { ...data, settings: data.settings === undefined ? undefined : toJson(data.settings) },
    });
    return this.toAdmin(updated);
  }

  private toAdmin(method: PaymentMethod): PaymentMethodAdmin {
    return toMethodAdmin(method, this.registry.readiness(method));
  }

  private normalize(changes: PaymentMethodChanges): PaymentMethodChanges {
    const blanksToNull = Object.fromEntries(
      OPTIONAL_TEXT.filter((key) => changes[key] !== undefined).map((key) => {
        const value = changes[key]?.trim() ?? '';
        return [key, value === '' ? null : value];
      }),
    );
    return {
      ...changes,
      ...blanksToNull,
      ...(changes.name !== undefined ? { name: changes.name.trim() } : {}),
    };
  }

  /**
   * An enabled method must be offerable: in at least one country and, when its
   * adapter runs here, with valid settings. Disabled methods may hold drafts.
   */
  private assertConsistent(m: {
    provider: PaymentProvider;
    isEnabled: boolean;
    countries: Country[];
    minAmount: Decimal.Value | null;
    maxAmount: Decimal.Value | null;
    settings: unknown;
  }): void {
    const errors: string[] = [];
    if (m.minAmount !== null && m.maxAmount !== null && new Decimal(m.minAmount).gt(m.maxAmount)) {
      errors.push('minAmount must not exceed maxAmount');
    }
    if (m.isEnabled) {
      if (m.countries.length === 0) errors.push('an enabled method needs at least one country');
      errors.push(...this.registry.readiness(m).settingsErrors);
    }
    if (errors.length > 0) throw new BadRequestException(errors);
  }
}

function toJson(
  settings: Record<string, unknown> | null | undefined,
): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return settings ? (settings as Prisma.InputJsonValue) : Prisma.DbNull;
}
