import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  DeliveryType,
  type DeliveryBreakdown,
  type DeliveryCalcResult,
  type DeliveryQuote,
  type DeliveryRateDto,
  type DeliveryTariffDto,
  type DeliveryZoneDto,
} from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import {
  CalcDeliveryDto,
  CreateDeliveryZoneDto,
  UpdateDeliveryZoneDto,
  UpsertDeliveryRateDto,
} from './dto/delivery.dto';
import {
  toDeliveryCalcResult,
  toDeliveryRateDto,
  toDeliveryZoneDto,
  toLegacyTariffDto,
  toPlannerRate,
  toPlannerWarehouse,
} from './delivery.mapper';
import { laneCost, planDelivery, type PlannerLine } from './shipment-planner';
import { zoneChain } from './zone-match';

/** Display order, fastest first — the order clients list the options in. */
export const DELIVERY_TYPE_ORDER: DeliveryType[] = [DeliveryType.AIR, DeliveryType.TRUCK, DeliveryType.RAILWAY];

const ZONE_ORDER = [{ country: 'asc' as const }, { sortOrder: 'asc' as const }, { name: 'asc' as const }];

interface Destination {
  country: string;
  city: string;
}

@Injectable()
export class DeliveryService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Zones ───

  async findZones(): Promise<DeliveryZoneDto[]> {
    const rows = await this.prisma.deliveryZone.findMany({ orderBy: ZONE_ORDER });
    return rows.map(toDeliveryZoneDto);
  }

  async createZone(dto: CreateDeliveryZoneDto): Promise<DeliveryZoneDto> {
    const isFallback = dto.isFallback ?? false;
    if (isFallback) await this.assertNoOtherFallback(dto.country);
    const created = await onFallbackRace(() =>
      this.prisma.deliveryZone.create({
        data: { ...dto, isFallback, cities: isFallback ? [] : cleanCities(dto.cities) },
      }),
    );
    return toDeliveryZoneDto(created);
  }

  async updateZone(id: string, dto: UpdateDeliveryZoneDto): Promise<DeliveryZoneDto> {
    const current = await this.prisma.deliveryZone.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Delivery zone not found');
    const country = dto.country ?? current.country;
    const isFallback = dto.isFallback ?? current.isFallback;
    if (isFallback) await this.assertNoOtherFallback(country, id);
    const updated = await onFallbackRace(() =>
      this.prisma.deliveryZone.update({
        where: { id },
        data: {
          ...dto,
          ...(dto.cities !== undefined && { cities: cleanCities(dto.cities) }),
          ...(isFallback && { cities: [] }),
        },
      }),
    );
    return toDeliveryZoneDto(updated);
  }

  async removeZone(id: string): Promise<{ deleted: true }> {
    const found = await this.prisma.deliveryZone.findUnique({ where: { id }, select: { id: true } });
    if (!found) throw new NotFoundException('Delivery zone not found');
    await this.prisma.deliveryZone.delete({ where: { id } });
    return { deleted: true };
  }

  private async assertNoOtherFallback(country: string, exceptId?: string): Promise<void> {
    const other = await this.prisma.deliveryZone.findFirst({
      where: { country: country as never, isFallback: true, ...(exceptId && { id: { not: exceptId } }) },
      select: { name: true },
    });
    if (other) {
      throw new BadRequestException(`"${other.name}" is already the rest-of-country zone for ${country}`);
    }
  }

  // ─── Rates ───

  async findRates(warehouseId?: string): Promise<DeliveryRateDto[]> {
    const rows = await this.prisma.deliveryRate.findMany({
      where: warehouseId ? { warehouseId } : undefined,
      orderBy: [{ warehouseId: 'asc' }, { zoneId: 'asc' }, { deliveryType: 'asc' }],
    });
    return rows.map(toDeliveryRateDto);
  }

  async upsertRate(dto: UpsertDeliveryRateDto): Promise<DeliveryRateDto> {
    const [rate] = await this.upsertRates([dto]);
    return rate;
  }

  /** One transaction, so a spreadsheet import either lands whole or not at all. */
  async upsertRates(rows: UpsertDeliveryRateDto[]): Promise<DeliveryRateDto[]> {
    for (const r of rows) {
      if (r.transitDaysMin != null && r.transitDaysMax != null && r.transitDaysMin > r.transitDaysMax) {
        throw new BadRequestException('transitDaysMin cannot exceed transitDaysMax');
      }
    }
    try {
      const saved = await this.prisma.$transaction(
        rows.map((r) => {
          const values = {
            ratePerKg: r.ratePerKg,
            ratePerM3: r.ratePerM3,
            fixedFee: r.fixedFee ?? 0,
            minCharge: r.minCharge ?? 0,
            transitDaysMin: r.transitDaysMin ?? null,
            transitDaysMax: r.transitDaysMax ?? null,
          };
          return this.prisma.deliveryRate.upsert({
            where: {
              warehouseId_zoneId_deliveryType: {
                warehouseId: r.warehouseId,
                zoneId: r.zoneId,
                deliveryType: r.deliveryType,
              },
            },
            create: { warehouseId: r.warehouseId, zoneId: r.zoneId, deliveryType: r.deliveryType, ...values },
            update: values,
          });
        }),
      );
      return saved.map(toDeliveryRateDto);
    } catch (err) {
      // P2003 = foreign key: an unknown warehouseId or zoneId.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        throw new BadRequestException('Unknown warehouse or zone');
      }
      throw err;
    }
  }

  async removeRate(id: string): Promise<{ deleted: true }> {
    const found = await this.prisma.deliveryRate.findUnique({ where: { id }, select: { id: true } });
    if (!found) throw new NotFoundException('Delivery rate not found');
    await this.prisma.deliveryRate.delete({ where: { id } });
    return { deleted: true };
  }

  // ─── Quote (buyer cart → address) ───

  async quoteForUser(userId: string, addressId: string): Promise<DeliveryQuote> {
    const address = await this.prisma.address.findFirst({ where: { id: addressId, userId } });
    if (!address) throw new NotFoundException('Delivery address not found');
    const lines = await this.cartLines(userId);
    return this.quote(lines, { country: address.country, city: address.city });
  }

  /**
   * Prices the buyer's cart for an order. Throws when the chosen transport
   * cannot reach the address, so an order never carries a made-up cost.
   */
  async priceForOrder(
    userId: string,
    destination: Destination,
    // Prisma's and shared-types' DeliveryType are nominally distinct enums
    // with the same values; accept either.
    type: DeliveryType | `${DeliveryType}`,
  ): Promise<{ cost: number; breakdown: DeliveryBreakdown }> {
    const deliveryType = type as DeliveryType;
    const lines = await this.cartLines(userId);
    const quote = await this.quote(lines, destination, [deliveryType]);
    const option = quote.options[0];
    if (!option?.available || option.cost === null || !quote.zone) {
      throw new BadRequestException(
        `Delivery by ${deliveryType} is not available to this address (${option?.unavailableReason ?? 'NO_ZONE'})`,
      );
    }
    return {
      cost: option.cost,
      breakdown: {
        zoneId: quote.zone.id,
        zoneName: quote.zone.name,
        deliveryType,
        transitDaysMin: option.transitDaysMin,
        transitDaysMax: option.transitDaysMax,
        shipments: option.shipments,
      },
    };
  }

  private async quote(
    lines: PlannerLine[],
    destination: Destination,
    types: DeliveryType[] = DELIVERY_TYPE_ORDER,
  ): Promise<DeliveryQuote> {
    const [warehouses, zones] = await Promise.all([
      this.prisma.warehouse.findMany(),
      this.prisma.deliveryZone.findMany({ where: { country: destination.country as never } }),
    ]);
    // City zone first, then the rest-of-country zone for lanes it does not price.
    const chain = zoneChain(zones, destination.country, destination.city);
    const zone = chain[0] ?? null;
    const zoneIds = chain.map((z) => z.id);
    const rates = zoneIds.length ? await this.prisma.deliveryRate.findMany({ where: { zoneId: { in: zoneIds } } }) : [];
    const plannerWarehouses = warehouses.map(toPlannerWarehouse);
    const plannerRates = rates.map(toPlannerRate);

    return {
      country: destination.country as DeliveryQuote['country'],
      city: destination.city,
      zone: zone ? { id: zone.id, name: zone.name } : null,
      totalWeightKg: +lines.reduce((s, l) => s + l.weightKg * l.quantity, 0).toFixed(3),
      totalVolumeM3: +lines.reduce((s, l) => s + l.volumeM3 * l.quantity, 0).toFixed(4),
      options: types.map((deliveryType) =>
        planDelivery({ lines, warehouses: plannerWarehouses, zoneIds, rates: plannerRates, deliveryType }),
      ),
    };
  }

  /** Cart lines with per-unit weight/volume (variant overrides product) and warehouses. */
  private async cartLines(userId: string): Promise<PlannerLine[]> {
    const items = await this.prisma.cartItem.findMany({
      where: { userId },
      select: {
        quantity: true,
        product: {
          select: { id: true, weightKg: true, volumeM3: true, warehouses: { select: { warehouseId: true } } },
        },
        variant: { select: { weightKgOverride: true, volumeM3Override: true } },
      },
    });
    return items.map((i) => ({
      productId: i.product.id,
      warehouseIds: i.product.warehouses.map((w) => w.warehouseId),
      weightKg: Number(i.variant?.weightKgOverride ?? i.product.weightKg ?? 0),
      volumeM3: Number(i.variant?.volumeM3Override ?? i.product.volumeM3 ?? 0),
      quantity: i.quantity,
    }));
  }

  // ─── Legacy contract (installed app builds) ───
  // One tariff per destination × transport: the default warehouse's rate to
  // each country's rest-of-country zone. Orders are still priced by the
  // planner, so these only drive what an old build displays.

  async findAll(): Promise<DeliveryTariffDto[]> {
    const rates = await this.prisma.deliveryRate.findMany({
      where: { warehouse: { isDefault: true, isActive: true }, zone: { isFallback: true } },
      include: { zone: { select: { country: true } } },
      orderBy: [{ zone: { country: 'asc' } }, { deliveryType: 'asc' }],
    });
    return rates.map((r) => toLegacyTariffDto(r, r.zone.country));
  }

  async calculate(dto: CalcDeliveryDto): Promise<DeliveryCalcResult> {
    const zones = await this.prisma.deliveryZone.findMany({ where: { country: dto.country } });
    let rate = null;
    for (const zone of zoneChain(zones, dto.country, dto.city ?? '')) {
      rate = await this.prisma.deliveryRate.findFirst({
        where: { zoneId: zone.id, deliveryType: dto.deliveryType, warehouse: { isDefault: true, isActive: true } },
      });
      if (rate) break;
    }
    if (!rate) {
      throw new NotFoundException(`No tariff found for ${dto.country} / ${dto.deliveryType}`);
    }
    const priced = laneCost(toPlannerRate(rate), dto.totalWeightKg, dto.totalVolumeM3);
    return toDeliveryCalcResult({
      country: dto.country,
      deliveryType: dto.deliveryType,
      cost: priced.cost,
      breakdown: {
        weightCost: priced.weightCost,
        volumeCost: priced.volumeCost,
        appliedCost: priced.weightCost >= priced.volumeCost ? 'weight' : 'volume',
        fixedFee: Number(rate.fixedFee),
      },
    });
  }
}

/** Two concurrent "rest of country" saves meet the partial unique index (P2002). */
async function onFallbackRace<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictException('This country already has a rest-of-country zone');
    }
    throw err;
  }
}

/** Trims, drops blanks and case-insensitive duplicates, keeps the owner's spelling. */
function cleanCities(cities: string[] | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of cities ?? []) {
    const city = raw.trim();
    const key = city.toLowerCase();
    if (city && !seen.has(key)) {
      seen.add(key);
      out.push(city);
    }
  }
  return out;
}
