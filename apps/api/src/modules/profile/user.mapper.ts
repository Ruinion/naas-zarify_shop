import type {
  Currency,
  Language,
  Role,
  UserProfile,
} from '@zarify/shared-types';

// The minimal row shape needed by `toUserProfile`. Profile/auth endpoints
// all select this exact column set, so the type matches what they query.
export type UserProfileRow = {
  id: string;
  email: string;
  role: string;
  fullName: string | null;
  companyName: string | null;
  phone: string | null;
  inn: string | null;
  kpp: string | null;
  legalName: string | null;
  language: string;
  currency: string;
};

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
    inn: u.inn,
    kpp: u.kpp,
    legalName: u.legalName,
    language: u.language as Language,
    currency: u.currency as Currency,
  };
}
