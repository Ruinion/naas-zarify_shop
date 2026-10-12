import type { Address } from '@/lib/api';
import type { SavedAddress } from '@/components/ui/AddressForm';

const COUNTRY_KEY: Record<string, string> = {
  RU: 'orders.countryRU',
  BY: 'orders.countryBY',
  TR: 'orders.countryTR',
};

/**
 * The create / update payload the API accepts from the form's draft. Text
 * fields are always sent (an empty string clears one on edit); the point is
 * `null` when the address has none.
 */
export function buildAddressPayload(addr: SavedAddress): Omit<Address, 'id'> {
  return {
    country: addr.country,
    city: addr.city.trim(),
    street: addr.street.trim(),
    building: addr.building.trim(),
    apartment: addr.apartment.trim(),
    zipCode: addr.zipCode.trim(),
    label: addr.label.trim(),
    latitude: addr.latitude,
    longitude: addr.longitude,
  };
}

/** One line: "Country, ZIP, city, street, bld., apt." like the app's address rows. */
export function formatAddressLine(addr: Address, t: (key: string) => string): string {
  const country = COUNTRY_KEY[addr.country] ? t(COUNTRY_KEY[addr.country]) : addr.country;
  return [country, addr.zipCode, addr.city, addr.street, addr.building, addr.apartment]
    .filter(Boolean)
    .join(', ');
}
