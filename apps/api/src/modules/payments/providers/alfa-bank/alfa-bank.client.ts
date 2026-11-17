import { Logger } from '@nestjs/common';

export interface AlfaRegisterInput {
  /** Our payment id — RBS orderNumber; must be unique per merchant. */
  orderNumber: string;
  /** Amount in minor units (kopecks). */
  amount: number;
  /** ISO 4217 numeric currency code. */
  currency: string;
  returnUrl: string;
  description: string;
}

export interface AlfaRegisterResult {
  orderId: string;
  formUrl: string;
}

export interface AlfaStatusResult {
  orderStatus: number;
  amount: number;
  currency: string;
  errorCode?: string;
  errorMessage?: string;
  date?: number;
}

export class AlfaBankApiError extends Error {
  constructor(
    message: string,
    readonly errorCode?: string,
  ) {
    super(message);
    this.name = 'AlfaBankApiError';
  }
}

/**
 * Thin HTTP client for Alfa-Bank's RBS REST gateway (`/payment/rest/*`).
 * Credentials stay in memory; every call is form-urlencoded POST.
 */
export class AlfaBankClient {
  private readonly logger = new Logger(AlfaBankClient.name);

  constructor(
    private readonly gatewayUrl: string,
    private readonly userName: string,
    private readonly password: string,
  ) {}

  async register(input: AlfaRegisterInput): Promise<AlfaRegisterResult> {
    const data = await this.post('register.do', {
      orderNumber: input.orderNumber,
      amount: String(input.amount),
      currency: input.currency,
      returnUrl: input.returnUrl,
      description: input.description.slice(0, 512),
    });

    const errorCode = str(data.errorCode);
    if (errorCode && errorCode !== '0') {
      throw new AlfaBankApiError(
        str(data.errorMessage) || `Alfa register failed (${errorCode})`,
        errorCode,
      );
    }
    if (!data.orderId || !data.formUrl) {
      throw new AlfaBankApiError('Alfa register response missing orderId/formUrl');
    }
    return { orderId: String(data.orderId), formUrl: String(data.formUrl) };
  }

  async getOrderStatus(orderId: string): Promise<AlfaStatusResult> {
    const data = await this.post('getOrderStatusExtended.do', { orderId });
    const errorCode = str(data.errorCode);
    if (errorCode && errorCode !== '0' && data.orderStatus === undefined) {
      throw new AlfaBankApiError(
        str(data.errorMessage) || `Alfa status failed (${errorCode})`,
        errorCode,
      );
    }
    return {
      orderStatus: Number(data.orderStatus ?? 0),
      amount: Number(data.amount ?? 0),
      currency: String(data.currency ?? ''),
      errorCode: errorCode || undefined,
      errorMessage: str(data.errorMessage) || undefined,
      date: data.date !== undefined ? Number(data.date) : undefined,
    };
  }

  private async post(path: string, fields: Record<string, string>): Promise<Record<string, unknown>> {
    const url = `${this.gatewayUrl.replace(/\/+$/, '')}/${path.replace(/^\//, '')}`;
    const body = new URLSearchParams({
      userName: this.userName,
      password: this.password,
      ...fields,
    });

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    if (!res.ok) {
      this.logger.warn(`Alfa ${path} HTTP ${res.status}`);
      throw new AlfaBankApiError(`Alfa gateway HTTP ${res.status}`);
    }

    const json = (await res.json()) as Record<string, unknown>;
    return json;
  }
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : value != null ? String(value) : '';
}
