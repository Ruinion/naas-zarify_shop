export interface GeocodedAddress {
  /** ISO 3166-1 alpha-2 code returned by Yandex — matches the Country enum directly. */
  countryCode: string;
  /** Human-readable country name (ru_RU locale) for display in formatted address. */
  countryName: string;
  province: string;
  city: string;
  street: string;
  building: string;
  zipCode: string;
  formatted: string;
  lat: number;
  lon: number;
}

interface GeocodeComponent {
  kind: string;
  name: string;
}

interface GeocodeResponse {
  response?: {
    GeoObjectCollection?: {
      featureMember?: Array<{
        GeoObject?: {
          metaDataProperty?: {
            GeocoderMetaData?: {
              Address?: {
                country_code?: string;
                postal_code?: string;
                Components?: GeocodeComponent[];
              };
            };
          };
        };
      }>;
    };
  };
}

export async function reverseGeocode(lat: number, lon: number): Promise<GeocodedAddress | null> {
  const apikey = process.env.NEXT_PUBLIC_YANDEX_MAPS_JS_KEY ?? '';
  const params = new URLSearchParams({
    apikey,
    format: 'json',
    geocode: `${lon},${lat}`,
    results: '1',
  });

  try {
    const res = await fetch(`https://geocode-maps.yandex.ru/1.x/?${params}`);
    if (!res.ok) return null;
    const data = (await res.json()) as GeocodeResponse;

    const members = data?.response?.GeoObjectCollection?.featureMember ?? [];
    if (members.length === 0) return null;

    const addr = members[0].GeoObject?.metaDataProperty?.GeocoderMetaData?.Address;
    const components = addr?.Components ?? [];
    const countryCode = addr?.country_code ?? '';
    const zipCode = addr?.postal_code ?? '';

    let countryName = '';
    let province = '';
    let area = '';
    let locality = '';
    let street = '';
    let building = '';

    for (const c of components) {
      if (c.kind === 'country') countryName = c.name;
      else if (c.kind === 'province') province = c.name;
      else if (c.kind === 'area') area = c.name;
      else if (c.kind === 'locality') locality = c.name;
      else if (c.kind === 'street') street = c.name;
      else if (c.kind === 'house') building = c.name;
    }

    // For rural locations outside cities, fall back to area or province as the "city"
    const city = locality || area || province;

    // Build formatted address: postal code, country name, province, city, street, building
    const parts: string[] = [];
    if (zipCode) parts.push(zipCode);
    if (countryName) parts.push(countryName);
    if (province && province !== city) parts.push(province);
    if (locality || area) parts.push(locality || area);
    if (street) parts.push(street);
    if (building) parts.push(building);
    const formatted = parts.join(', ');

    return { countryCode, countryName, province, city, street, building, zipCode, formatted, lat, lon };
  } catch {
    return null;
  }
}
