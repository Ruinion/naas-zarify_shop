import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDeliveryTariffDto, UpdateDeliveryTariffDto, CalcDeliveryDto } from './dto/delivery.dto';

@Injectable()
export class DeliveryService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Tariff CRUD ───

  async findAll() {
    return this.prisma.deliveryTariff.findMany({
      orderBy: [{ country: 'asc' }, { deliveryType: 'asc' }],
    });
  }

  async findOne(id: string) {
    const tariff = await this.prisma.deliveryTariff.findUnique({ where: { id } });
    if (!tariff) throw new NotFoundException('Delivery tariff not found');
    return tariff;
  }

  async create(dto: CreateDeliveryTariffDto) {
    return this.prisma.deliveryTariff.create({
      data: {
        country: dto.country,
        deliveryType: dto.deliveryType,
        ratePerKg: dto.ratePerKg,
        ratePerM3: dto.ratePerM3,
        fixedFee: dto.fixedFee ?? 0,
      },
    });
  }

  async update(id: string, dto: UpdateDeliveryTariffDto) {
    await this.findOne(id);
    return this.prisma.deliveryTariff.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.deliveryTariff.delete({ where: { id } });
    return { deleted: true };
  }

  // ─── Delivery cost calculator ───

  async calculate(dto: CalcDeliveryDto) {
    const tariff = await this.prisma.deliveryTariff.findUnique({
      where: {
        country_deliveryType: {
          country: dto.country,
          deliveryType: dto.deliveryType,
        },
      },
    });

    if (!tariff) {
      throw new NotFoundException(
        `No tariff found for ${dto.country} / ${dto.deliveryType}`,
      );
    }

    const weightCost = dto.totalWeightKg * Number(tariff.ratePerKg);
    const volumeCost = dto.totalVolumeM3 * Number(tariff.ratePerM3);
    const fixedFee = Number(tariff.fixedFee);

    // Use the higher of weight-based or volume-based cost
    const variableCost = Math.max(weightCost, volumeCost);
    const totalCost = variableCost + fixedFee;

    return {
      country: dto.country,
      deliveryType: dto.deliveryType,
      cost: +totalCost.toFixed(2),
      breakdown: {
        weightCost: +weightCost.toFixed(2),
        volumeCost: +volumeCost.toFixed(2),
        appliedCost: variableCost === weightCost ? 'weight' : 'volume',
        fixedFee,
      },
    };
  }
}
