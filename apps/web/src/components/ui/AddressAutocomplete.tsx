'use client';
import { useState, useRef, useEffect } from 'react';
import { MapPin, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useYandexSuggest, parseYandexAddress, type ParsedAddress } from '@/hooks/useYandexSuggest';

interface Props {
  onSelect: (addr: ParsedAddress) => void;
  lang?: string;
  placeholder?: string;
}

export function AddressAutocomplete({ onSelect, lang = 'ru_RU', placeholder = 'Start typing address…' }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { results, isLoading } = useYandexSuggest(open ? query : '', lang);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const showDropdown = open && query.length >= 3 && (isLoading || results.length > 0);

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary/50" />
        {isLoading && (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-primary/40" />
        )}
        <Input
          className="pl-9 pr-8"
          placeholder={placeholder}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          autoComplete="off"
        />
      </div>

      {showDropdown && (
        <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-lg border border-primary/15 bg-[#111111] shadow-2xl">
          {results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-cream/40">Searching…</p>
          ) : (
            results.map((r, i) => (
              <button
                key={i}
                type="button"
                className="w-full border-b border-primary/5 px-4 py-3 text-left transition-colors last:border-0 hover:bg-primary/5"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onSelect(parseYandexAddress(r.address?.component ?? []));
                  setQuery(r.title.text);
                  setOpen(false);
                }}
              >
                <p className="text-sm font-medium text-cream">{r.title.text}</p>
                {r.subtitle?.text && (
                  <p className="mt-0.5 text-xs text-cream/40">{r.subtitle.text}</p>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
