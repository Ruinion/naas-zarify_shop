'use client';

import { useEffect, useRef, useState } from 'react';
import { Select } from 'antd';
import { apiGet } from '@/lib/api';

const SEARCH_DEBOUNCE_MS = 300;
const PAGE_SIZE = 20;

interface ProductOption {
  value: string;
  label: string;
}

interface ProductRow {
  id: string;
  name: string;
  sku: string;
}

const toOption = (p: ProductRow): ProductOption => ({ value: p.id, label: `${p.name} · ${p.sku}` });

interface ProductSelectProps {
  value?: string;
  onChange?: (value: string) => void;
  placeholder: string;
}

/** Finds a product by name or SKU on the server; a Form.Item control. */
export function ProductSelect({ value, onChange, placeholder }: ProductSelectProps) {
  const [results, setResults] = useState<ProductOption[]>([]);
  // The chosen product stays listed whatever the search shows, so the field
  // never falls back to a bare id.
  const [selected, setSelected] = useState<ProductOption | null>(null);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(0);

  useEffect(() => {
    if (!value || selected?.value === value) return;
    const known = results.find((o) => o.value === value);
    if (known) {
      setSelected(known);
      return;
    }
    let active = true;
    apiGet<ProductRow>(`/products/${value}`)
      .then((p) => active && setSelected(toOption(p)))
      .catch(() => active && setSelected({ value, label: value }));
    return () => {
      active = false;
    };
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const search = (query: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const request = ++latest.current;
      setLoading(true);
      try {
        const res = await apiGet<{ data: ProductRow[] }>('/products', {
          search: query.trim() || undefined,
          pageSize: PAGE_SIZE,
        });
        if (request === latest.current) setResults(res.data.map(toOption));
      } catch {
        if (request === latest.current) setResults([]);
      } finally {
        if (request === latest.current) setLoading(false);
      }
    }, SEARCH_DEBOUNCE_MS);
  };

  useEffect(() => {
    search('');
    return () => clearTimeout(timer.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const options =
    selected && !results.some((o) => o.value === selected.value) ? [selected, ...results] : results;

  return (
    <Select
      showSearch
      value={value}
      placeholder={placeholder}
      filterOption={false}
      onSearch={search}
      onChange={(next: string) => {
        setSelected(options.find((o) => o.value === next) ?? null);
        onChange?.(next);
      }}
      options={options}
      loading={loading}
      data-testid="banner-product"
    />
  );
}
