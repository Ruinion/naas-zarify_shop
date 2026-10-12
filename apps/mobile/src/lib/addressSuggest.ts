import { mergeResolvedAddress } from '@zarify/shared-types';
import { addressApi } from '@/lib/api';
import type { AddressSuggestion, Country } from '@/types';

/**
 * Address suggestions for the address forms, through the API's DaData proxy
 * (GET /addresses/suggest and /resolve): the same standardised answers the
 * storefront shows, limited to the chosen country, no client-side key.
 */

export type SuggestStatus = 'idle' | 'loading' | 'ok' | 'empty' | 'unavailable' | 'picked';

/** What a picked suggestion writes into the address form. */
export interface AddressFields {
  city: string;
  street: string;
  building: string;
  apartment: string;
  zipCode: string;
  latitude: number | null;
  longitude: number | null;
}

export interface SuggestAnswer {
  status: 'ok' | 'empty' | 'unavailable';
  suggestions: AddressSuggestion[];
}

/** An outage, an exhausted quota and a rate limit all read as `unavailable`: the form falls back to manual entry. */
export async function fetchAddressSuggestions(country: Country, text: string): Promise<SuggestAnswer> {
  try {
    const res = await addressApi.suggest(country, text.trim());
    if (res.status !== 'OK') return { status: 'unavailable', suggestions: [] };
    return { status: res.suggestions.length > 0 ? 'ok' : 'empty', suggestions: res.suggestions };
  } catch {
    return { status: 'unavailable', suggestions: [] };
  }
}

/**
 * The one-address lookup of a picked suggestion: adds what the list entry
 * lacked (usually the point) and never overrides it. On any failure the list
 * entry is returned as it was.
 */
export async function resolveSuggestion(country: Country, picked: AddressSuggestion): Promise<AddressSuggestion> {
  try {
    const res = await addressApi.resolve(country, picked.unrestrictedValue);
    return res.status === 'OK' && res.address ? mergeResolvedAddress(picked, res.address) : picked;
  } catch {
    return picked;
  }
}

export function toFormFields(s: AddressSuggestion): AddressFields {
  return {
    city: s.city,
    street: s.street ?? '',
    building: s.building ?? '',
    apartment: s.apartment ?? '',
    zipCode: s.zipCode ?? '',
    latitude: s.latitude ?? null,
    longitude: s.longitude ?? null,
  };
}
