import { Injectable } from '@nestjs/common';
import { Decimal } from '@prisma/client/runtime/library';
import type { PaymentSettingsView } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';

/** Used only if the singleton row is missing; the migration inserts it. */
export const DEFAULT_DEPOSIT_PERCENT = 5;
const SETTINGS_ID = 1;

@Injectable()
export class PaymentSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Share of the estimated total a buyer pays right after ordering. */
  async depositPercent(): Promise<Decimal> {
    const row = await this.prisma.paymentSettings.findUnique({ where: { id: SETTINGS_ID } });
    return new Decimal(row?.depositPercent ?? DEFAULT_DEPOSIT_PERCENT);
  }

  async get(): Promise<PaymentSettingsView> {
    return { depositPercent: (await this.depositPercent()).toNumber() };
  }

  /** Affects orders placed from now on; existing orders keep their snapshot. */
  async update(depositPercent: number): Promise<PaymentSettingsView> {
    const row = await this.prisma.paymentSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID, depositPercent },
      update: { depositPercent },
    });
    return { depositPercent: Number(row.depositPercent) };
  }
}
