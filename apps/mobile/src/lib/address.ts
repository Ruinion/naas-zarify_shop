import type { TFunction } from 'i18next';
import type { Address } from '@/types';

type AddressParts = Pick<Address, 'city' | 'country' | 'street' | 'building' | 'apartment' | 'zipCode'>;

/**
 * Address presentation lines shared by the checkout address step, the saved
 * addresses screen and the order confirmation card.
 *
 * The separators and the city / country / ZIP order come from the translation
 * bundle (common.listSeparator, addresses.cityLine, addresses.cityZipLine)
 * rather than a Latin ", " glued in JSX, so Persian can use its own comma (،)
 * and word order.
 */

/** "Street, building, apartment" — whichever parts exist; '' when none. */
export function formatStreetLine(t: TFunction, address: AddressParts): string {
  return [address.street, address.building, address.apartment]
    .filter(Boolean)
    .join(t('common.listSeparator'));
}

/** "City, Country ZIP" — the ZIP clause is dropped when the address has none. */
export function formatCityLine(t: TFunction, address: AddressParts): string {
  const country = t(`countries.${address.country}`);
  return address.zipCode
    ? t('addresses.cityZipLine', { city: address.city, country, zip: address.zipCode })
    : t('addresses.cityLine', { city: address.city, country });
}
