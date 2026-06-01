import { useState, useEffect } from 'react';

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
  building: string;
  zipCode: string;
}

export function parseYandexAddress(components: SuggestComponent[]): ParsedAddress {
  let city = '';
  let street = '';
  let building = '';
  let zipCode = '';
  for (const c of components) {
    const kind = c.kind[0]?.toUpperCase();
    if (kind === 'LOCALITY') city = c.name;
    else if (kind === 'STREET') street = c.name;
    else if (kind === 'HOUSE') building = c.name;
    else if (kind === 'POSTAL_CODE') zipCode = c.name;
  }
  return { city, street, building, zipCode };
}

export function useYandexSuggest(query: string, lang = 'ru_RU') {
  const [results, setResults] = useState<SuggestResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!query || query.length < 3) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsLoading(true);
      try {
        const params = new URLSearchParams({
          apikey: process.env.NEXT_PUBLIC_YANDEX_SUGGEST_KEY ?? '',
          text: query,
          lang,
          countries: 'ru,by,tr',
          print_address: '1',
          results: '7',
        });
        const res = await fetch(`https://suggest-maps.yandex.ru/v1/suggest?${params}`);
        if (!res.ok) { setResults([]); return; }
        const data = await res.json() as { results?: SuggestResult[] };
        setResults(data.results ?? []);
      } catch {
        setResults([]);
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, lang]);

  return { results, isLoading };
}
