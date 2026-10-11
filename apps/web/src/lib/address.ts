import type { Address } from '@/lib/api';
import type { SavedAddress } from '@/components/ui/AddressMapForm';

const COUNTRY_KEY: Record<string, string> = {
  RU: 'orders.countryRU',
  BY: 'orders.countryBY',
  TR: 'orders.countryTR',
};

/** The create / update payload the API accepts from the map form's draft. */
export function buildAddressPayload(addr: SavedAddress): Omit<Address, 'id'> {
  const { comment: _comment, apartment, building, zipCode, label, ...required } = addr;
  return {
    ...required,
    ...(label ? { label } : {}),
    ...(building ? { building } : {}),
    ...(apartment ? { apartment } : {}),
    ...(zipCode ? { zipCode } : {}),
  };
}

/** One line: "Country, ZIP, city, street, bld., apt." like the app's address rows. */
export function formatAddressLine(addr: Address, t: (key: string) => string): string {
  const country = COUNTRY_KEY[addr.country] ? t(COUNTRY_KEY[addr.country]) : addr.country;
  return [country, addr.zipCode, addr.city, addr.street, addr.building, addr.apartment]
    .filter(Boolean)
    .join(', ');
}
