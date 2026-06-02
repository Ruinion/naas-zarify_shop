import { Injectable, NotFoundException } from '@nestjs/common';
import type { DeliveryCalcResult, DeliveryTariffDto } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDeliveryTariffDto, UpdateDeliveryTariffDto, CalcDeliveryDto } from './dto/delivery.dto';
import { toDeliveryCalcResult, toDeliveryTariffDto } from './delivery.mapper';

@Injectable()
export class DeliveryService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Tariff CRUD ───

  async findAll(): Promise<DeliveryTariffDto[]> {
    const tariffs = await this.prisma.deliveryTariff.findMany({
      orderBy: [{ country: 'asc' }, { deliveryType: 'asc' }],
    });
    return tariffs.map(toDeliveryTariffDto);
  }

  async findOne(id: string): Promise<DeliveryTariffDto> {
    const tariff = await this.prisma.deliveryTariff.findUnique({ where: { id } });
    if (!tariff) throw new NotFoundException('Delivery tariff not found');
    return toDeliveryTariffDto(tariff);
  }

  async create(dto: CreateDeliveryTariffDto): Promise<DeliveryTariffDto> {
    const created = await this.prisma.deliveryTariff.create({
      data: {
        country: dto.country,
        deliveryType: dto.deliveryType,
        ratePerKg: dto.ratePerKg,
        ratePerM3: dto.ratePerM3,
        fixedFee: dto.fixedFee ?? 0,
      },
    });
    return toDeliveryTariffDto(created);
  }

  async update(id: string, dto: UpdateDeliveryTariffDto): Promise<DeliveryTariffDto> {
    await this.findOne(id);
    const updated = await this.prisma.deliveryTariff.update({
      where: { id },
      data: dto,
    });
    return toDeliveryTariffDto(updated);
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.deliveryTariff.delete({ where: { id } });
    return { deleted: true };
  }

  // ─── Delivery cost calculator ───

  async calculate(dto: CalcDeliveryDto): Promise<DeliveryCalcResult> {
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

    return toDeliveryCalcResult({
      country: dto.country,
      deliveryType: dto.deliveryType,
      cost: +totalCost.toFixed(2),
      breakdown: {
        weightCost: +weightCost.toFixed(2),
        volumeCost: +volumeCost.toFixed(2),
        appliedCost: variableCost === weightCost ? 'weight' : 'volume',
        fixedFee,
      },
    });
  }
}
