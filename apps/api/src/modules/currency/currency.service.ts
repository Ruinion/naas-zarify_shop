import { Injectable, Logger } from '@nestjs/common';
import { Currency } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CurrencyService {
  private readonly logger = new Logger(CurrencyService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getAllRates() {
    return this.prisma.currencyRate.findMany({
      orderBy: [{ from: 'asc' }, { to: 'asc' }],
    });
  }

  async getRate(from: Currency, to: Currency) {
    if (from === to) return { from, to, rate: 1 };

    const rate = await this.prisma.currencyRate.findUnique({
      where: { from_to: { from, to } },
    });

    return rate ?? { from, to, rate: null, message: 'Rate not found' };
  }

  async convertPrice(amount: number, from: Currency, to: Currency) {
    if (from === to) return { amount, from, to, converted: amount };

    const rate = await this.prisma.currencyRate.findUnique({
      where: { from_to: { from, to } },
    });

    if (!rate) return { amount, from, to, converted: null, message: 'Rate not found' };

    return {
      amount,
      from,
      to,
      rate: Number(rate.rate),
      converted: +(amount * Number(rate.rate)).toFixed(2),
    };
  }

  // Manual rate update (manager)
  async updateRate(from: Currency, to: Currency, newRate: number) {
    const rate = await this.prisma.currencyRate.upsert({
      where: { from_to: { from, to } },
      update: { rate: newRate },
      create: { from, to, rate: newRate },
    });

    this.logger.log(`Currency rate updated: ${from}→${to} = ${newRate}`);
    return rate;
  }

  // Mock auto-refresh (in production: call CBR/ECB API via BullMQ cron)
  async refreshRates() {
    this.logger.log('💱 Currency refresh triggered (mock — rates unchanged)');
    return { refreshed: true, message: 'Mock mode: rates not changed. Connect real API on Cloud.' };
  }
}
