import type { Address } from '@prisma/client';
import type { AddressDto, Country } from '@zarify/shared-types';

/**
 * Convert a Prisma `Address` row into the wire-shape `AddressDto`.
 * Prisma's `$Enums.Country` is nominally distinct from shared-types' `Country`
 * even though they share the same string literals, so we cast.
 */
export function toAddressDto(a: Address): AddressDto {
  return {
    id: a.id,
    country: a.country as Country,
    city: a.city,
    street: a.street ?? undefined,
    building: a.building ?? undefined,
    apartment: a.apartment ?? undefined,
    zipCode: a.zipCode ?? undefined,
    label: a.label ?? undefined,
    isPrimary: a.isPrimary,
    latitude: a.latitude ?? undefined,
    longitude: a.longitude ?? undefined,
  };
}
