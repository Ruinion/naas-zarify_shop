export interface SuggestComponent {
  name: string;
  kind: string[];
}

export interface SuggestResult {
  title: { text: string };
  subtitle?: { text: string };
  address?: {
    formatted_address: string;
    component: SuggestComponent[];
  };
}

export interface ParsedAddress {
  city: string;
  street: string;
  zipCode: string;
}

const SUGGEST_KEY = process.env.EXPO_PUBLIC_YANDEX_SUGGEST_KEY ?? '';

export async function fetchYandexSuggestions(text: string, lang = 'ru_RU'): Promise<SuggestResult[]> {
  if (!text || text.length < 3 || !SUGGEST_KEY) return [];
  const params = new URLSearchParams({
    apikey: SUGGEST_KEY,
    text,
    lang,
    countries: 'ru,by,tr',
    print_address: '1',
    results: '7',
  });
  try {
    const res = await fetch(`https://suggest-maps.yandex.ru/v1/suggest?${params}`);
    if (!res.ok) return [];
    const data = await res.json() as { results?: SuggestResult[] };
    return data.results ?? [];
  } catch {
    return [];
  }
}

export function parseYandexAddress(components: SuggestComponent[]): ParsedAddress {
  let city = '';
  let streetName = '';
  let houseNumber = '';
  let zipCode = '';
  for (const c of components) {
    const kind = c.kind[0]?.toUpperCase();
    if (kind === 'LOCALITY') city = c.name;
    else if (kind === 'STREET') streetName = c.name;
    else if (kind === 'HOUSE') houseNumber = c.name;
    else if (kind === 'POSTAL_CODE') zipCode = c.name;
  }
  // Mobile Address type stores street + building in one `street` field
  const street = houseNumber ? `${streetName}, ${houseNumber}` : streetName;
  return { city, street, zipCode };
}
