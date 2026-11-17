import {
  Country,
  type Currency,
  type Language,
  type Role,
  type UserProfile,
} from '@zarify/shared-types';

/** Every country the shop serves: what the owner sees. */
const ALL_COUNTRIES: Country[] = Object.values(Country);

// The minimal row shape needed by `toUserProfile`. Profile/auth endpoints
// all select this exact column set, so the type matches what they query.
export type UserProfileRow = {
  id: string;
  email: string;
  role: string;
  fullName: string | null;
  companyName: string | null;
  phone: string | null;
  avatarUrl: string | null;
  emailVerifiedAt: Date | null;
  inn: string | null;
  kpp: string | null;
  legalName: string | null;
  language: string;
  currency: string;
  /** Selected by the profile endpoints; auth answers may leave it out. */
  managedCountries?: string[];
};

/** The countries a staff account works with; buyers have none. */
function staffCountries(u: UserProfileRow): Country[] | undefined {
  if (u.role === 'OWNER') return ALL_COUNTRIES;
  if (u.role === 'MANAGER') return (u.managedCountries ?? []) as Country[];
  return undefined;
}

/**
 * Convert a Prisma `User` selection into the wire-shape `UserProfile`.
 * Prisma's `$Enums.Role`/`Language`/`Currency` are nominally distinct from the
 * shared-types versions even though string literals match — cast to bridge.
 */
export function toUserProfile(u: UserProfileRow): UserProfile {
  return {
    id: u.id,
    email: u.email,
    role: u.role as Role,
    fullName: u.fullName,
    companyName: u.companyName,
    phone: u.phone,
    avatarUrl: u.avatarUrl,
    emailVerifiedAt: u.emailVerifiedAt ? u.emailVerifiedAt.toISOString() : null,
    inn: u.inn,
    kpp: u.kpp,
    legalName: u.legalName,
    language: u.language as Language,
    currency: u.currency as Currency,
    ...(staffCountries(u) ? { managedCountries: staffCountries(u) } : {}),
  };
}
