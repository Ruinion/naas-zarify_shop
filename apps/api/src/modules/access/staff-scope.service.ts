import { Injectable } from '@nestjs/common';
import { Country, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Which countries a staff account works with.
 * - `all`: the owner — every country, every order, buyer and chat.
 * - `countries`: a manager — only these (possibly none). Anyone else gets an
 *   empty list, so a new role is locked out until someone decides otherwise.
 */
export type StaffScope = { kind: 'all' } | { kind: 'countries'; countries: Country[] };

export interface ScopeActor {
  sub: string;
  role: string;
}

const NONE: StaffScope = { kind: 'countries', countries: [] };

/**
 * Regional access for staff. An order belongs to its delivery country; a
 * buyer belongs to their region: the sign-up country, or the country of their
 * primary address for accounts created before the country step. A buyer with
 * neither is unassigned and only the owner sees them.
 *
 * Read from the database on every call (not from the JWT), so a change the
 * owner makes applies to the manager's next request.
 */
@Injectable()
export class StaffScopeService {
  constructor(private readonly prisma: PrismaService) {}

  async scopeOf(actor: ScopeActor): Promise<StaffScope> {
    if (actor.role === Role.OWNER) return { kind: 'all' };
    if (actor.role !== Role.MANAGER) return NONE;
    const user = await this.prisma.user.findUnique({
      where: { id: actor.sub },
      select: { managedCountries: true, isBlocked: true },
    });
    if (!user || user.isBlocked) return NONE;
    return { kind: 'countries', countries: user.managedCountries };
  }

  /** Does the scope include this country? An unassigned (null) country is the owner's alone. */
  covers(scope: StaffScope, country: Country | null | undefined): boolean {
    if (scope.kind === 'all') return true;
    return country != null && scope.countries.includes(country);
  }

  /** Orders the scope may see. */
  orderWhere(scope: StaffScope): Prisma.OrderWhereInput {
    return scope.kind === 'all' ? {} : { country: { in: scope.countries } };
  }

  /** Buyers whose region the scope covers: the scope's conversations. Deleted accounts are gone. */
  regionWhere(scope: StaffScope): Prisma.UserWhereInput {
    if (scope.kind === 'all') return { role: Role.BUYER, deletedAt: null };
    return { role: Role.BUYER, deletedAt: null, OR: this.inRegion(scope.countries) };
  }

  /**
   * Buyers the scope may open: their region, or an order of theirs delivered
   * to one of the scope's countries. Matches canSeeBuyer. Deleted accounts are
   * left out of lists (their old orders still lead to the erased record).
   */
  buyerWhere(scope: StaffScope): Prisma.UserWhereInput {
    if (scope.kind === 'all') return { role: Role.BUYER, deletedAt: null };
    return {
      role: Role.BUYER,
      deletedAt: null,
      OR: [
        ...this.inRegion(scope.countries),
        { orders: { some: { country: { in: scope.countries } } } },
      ],
    };
  }

  private inRegion(countries: Country[]): Prisma.UserWhereInput[] {
    return [
      { country: { in: countries } },
      { country: null, addresses: { some: { isPrimary: true, country: { in: countries } } } },
    ];
  }

  /** May the scope chat with this buyer? Conversations follow the buyer's region only. */
  async coversBuyerRegion(scope: StaffScope, buyerId: string): Promise<boolean> {
    if (scope.kind === 'all') return true;
    return this.covers(scope, await this.buyerRegion(buyerId));
  }

  /** A buyer's region, null when unassigned. */
  async buyerRegion(buyerId: string): Promise<Country | null> {
    const buyer = await this.prisma.user.findUnique({
      where: { id: buyerId },
      select: {
        country: true,
        addresses: { where: { isPrimary: true }, select: { country: true }, take: 1 },
      },
    });
    return regionOf(buyer);
  }

  /**
   * May the scope open this buyer's profile? Their region, or an order of
   * theirs delivered to one of the scope's countries.
   */
  async canSeeBuyer(scope: StaffScope, buyerId: string): Promise<boolean> {
    if (scope.kind === 'all') return true;
    if (this.covers(scope, await this.buyerRegion(buyerId))) return true;
    const order = await this.prisma.order.findFirst({
      where: { userId: buyerId, country: { in: scope.countries } },
      select: { id: true },
    });
    return order !== null;
  }

  /** Staff to tell about something in `country`: its managers and every owner. */
  async staffIdsFor(country: Country | null): Promise<string[]> {
    const staff = await this.prisma.user.findMany({
      where: {
        isBlocked: false,
        OR: [
          { role: Role.OWNER },
          ...(country ? [{ role: Role.MANAGER, managedCountries: { has: country } }] : []),
        ],
      },
      select: { id: true },
    });
    return staff.map((s) => s.id);
  }
}

/** Sign-up country, else the primary address's country, else unassigned. */
export function regionOf(
  buyer: { country: Country | null; addresses?: { country: Country }[] } | null | undefined,
): Country | null {
  if (!buyer) return null;
  return buyer.country ?? buyer.addresses?.[0]?.country ?? null;
}
