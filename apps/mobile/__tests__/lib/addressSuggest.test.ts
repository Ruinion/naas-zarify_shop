import { fetchAddressSuggestions, resolveSuggestion, toFormFields } from '@/lib/addressSuggest';
import { addressApi } from '@/lib/api';
import type { AddressSuggestion } from '@/types';

jest.mock('@/lib/api', () => ({
  addressApi: { suggest: jest.fn(), resolve: jest.fn() },
}));

const suggest = addressApi.suggest as jest.Mock;
const resolve = addressApi.resolve as jest.Mock;

const tverskaya: AddressSuggestion = {
  value: 'г Москва, ул Тверская, д 12',
  unrestrictedValue: '125375, г Москва, ул Тверская, д 12',
  country: 'RU',
  city: 'Москва',
  street: 'ул Тверская',
  building: '12',
  zipCode: '125375',
  precision: 'house',
};

beforeEach(() => {
  suggest.mockReset();
  resolve.mockReset();
});

describe('fetchAddressSuggestions', () => {
  it('passes the country and the trimmed query to the API and reports a non-empty list', async () => {
    suggest.mockResolvedValue({ status: 'OK', suggestions: [tverskaya] });
    const answer = await fetchAddressSuggestions('RU', '  москва тверская 12 ');
    expect(suggest).toHaveBeenCalledWith('RU', 'москва тверская 12');
    expect(answer).toEqual({ status: 'ok', suggestions: [tverskaya] });
  });

  it('distinguishes an empty answer from an outage', async () => {
    suggest.mockResolvedValue({ status: 'OK', suggestions: [] });
    expect((await fetchAddressSuggestions('RU', 'nowhere')).status).toBe('empty');
    suggest.mockResolvedValue({ status: 'UNAVAILABLE', suggestions: [] });
    expect((await fetchAddressSuggestions('RU', 'москва')).status).toBe('unavailable');
  });

  it('treats a failed request (offline, 429) as unavailable instead of throwing', async () => {
    suggest.mockRejectedValue(new Error('Network Error'));
    expect(await fetchAddressSuggestions('BY', 'минск')).toEqual({ status: 'unavailable', suggestions: [] });
  });
});

describe('resolveSuggestion', () => {
  it('adds the point the list entry lacked and keeps everything the list said', async () => {
    resolve.mockResolvedValue({
      status: 'OK',
      address: { ...tverskaya, zipCode: undefined, latitude: 55.7639, longitude: 37.6073, precision: 'street' },
    });
    const merged = await resolveSuggestion('RU', tverskaya);
    expect(resolve).toHaveBeenCalledWith('RU', tverskaya.unrestrictedValue);
    expect(merged).toMatchObject({ zipCode: '125375', precision: 'house', latitude: 55.7639, longitude: 37.6073 });
  });

  it('returns the list entry untouched when the lookup has nothing or fails', async () => {
    resolve.mockResolvedValue({ status: 'UNAVAILABLE', address: null });
    expect(await resolveSuggestion('RU', tverskaya)).toBe(tverskaya);
    resolve.mockRejectedValue(new Error('timeout'));
    expect(await resolveSuggestion('RU', tverskaya)).toBe(tverskaya);
  });
});

describe('toFormFields', () => {
  it('maps a suggestion onto the form, blank strings and null point for what is missing', () => {
    expect(toFormFields({ ...tverskaya, street: undefined, building: undefined })).toEqual({
      city: 'Москва',
      street: '',
      building: '',
      apartment: '',
      zipCode: '125375',
      latitude: null,
      longitude: null,
    });
    expect(toFormFields({ ...tverskaya, apartment: '7', latitude: 55.76, longitude: 37.6 })).toMatchObject({
      apartment: '7',
      latitude: 55.76,
      longitude: 37.6,
    });
  });
});
