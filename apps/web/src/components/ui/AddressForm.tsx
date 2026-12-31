'use client';

import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { cn } from '@zarify/ui';
import { Country, mergeResolvedAddress, type AddressSuggestion } from '@zarify/shared-types';
import { addressApi, type Address } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useAddressSuggest } from '@/hooks/useAddressSuggest';
import { FormField, PrimaryButton } from '@/components/shell/FormField';
import { IonIcon } from '@/components/shell/IonIcon';
import { YandexMapPicker, type PickedPoint } from '@/components/ui/YandexMapPicker';

/** The form's draft: every text field is a string, the point is null when there is none. */
export interface SavedAddress {
  label: string;
  country: Country;
  city: string;
  street: string;
  building: string;
  apartment: string;
  zipCode: string;
  latitude: number | null;
  longitude: number | null;
}

type TextField = Exclude<keyof SavedAddress, 'country' | 'latitude' | 'longitude'>;

/** Fields a standardised suggestion (and its point) describe. */
const LOCATION_FIELDS: readonly TextField[] = ['city', 'street', 'building'];
const COUNTRY_CODES = Object.values(Country);
/** The map row needs the Yandex JS API key; without it the form is address-only. */
const MAP_ENABLED = Boolean(process.env.NEXT_PUBLIC_YANDEX_MAPS_JS_KEY);

function toDraft(initial?: Address | null): SavedAddress {
  return {
    label: initial?.label ?? '',
    country: initial?.country ?? Country.RU,
    city: initial?.city ?? '',
    street: initial?.street ?? '',
    building: initial?.building ?? '',
    apartment: initial?.apartment ?? '',
    zipCode: initial?.zipCode ?? '',
    latitude: initial?.latitude ?? null,
    longitude: initial?.longitude ?? null,
  };
}

interface Props {
  onSave: (addr: SavedAddress) => Promise<void> | void;
  onCancel: () => void;
  isSaving?: boolean;
  /** The saved address being edited; omit for a new one. */
  initial?: Address | null;
}

/**
 * Address-first saved-address form, shared by the phone shell and the
 * desktop pages. The buyer types the address once; the API answers with
 * DaData's standardised suggestions, and the chosen one fills the fields and
 * brings the coordinates. Every field stays editable: when suggestions are
 * unavailable, or for a country DaData only knows to the city, the buyer
 * completes the fields by hand. A pin on the map is optional and only sets
 * the point (gate, ramp); it never overwrites a typed address.
 */
export function AddressForm({ onSave, onCancel, isSaving, initial }: Props) {
  const { t } = useI18n();
  const listId = useId();
  const [form, setForm] = useState<SavedAddress>(() => toDraft(initial));
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [standardised, setStandardised] = useState<AddressSuggestion | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  // Where the point came from: a suggestion's point is dropped once the
  // address is edited by hand (it no longer matches), a pinned one is kept.
  const [pointSource, setPointSource] = useState<'suggest' | 'map' | null>(
    initial?.latitude != null && initial?.longitude != null ? 'map' : null,
  );
  const [mapOpen, setMapOpen] = useState(false);
  const [cityMissing, setCityMissing] = useState(false);

  const { status, suggestions } = useAddressSuggest(query, form.country, searchOpen);
  const listOpen = searchOpen && suggestions.length > 0;
  const point = form.latitude !== null && form.longitude !== null ? { lat: form.latitude, lon: form.longitude } : null;

  const setCountry = (country: Country) => {
    if (country === form.country) return;
    setForm((f) => ({ ...f, country }));
    setQuery('');
    setStandardised(null);
  };

  const setField = (key: TextField, value: string) => {
    const dropsPoint = LOCATION_FIELDS.includes(key) && pointSource === 'suggest';
    setForm((f) => (dropsPoint ? { ...f, [key]: value, latitude: null, longitude: null } : { ...f, [key]: value }));
    if (LOCATION_FIELDS.includes(key)) setStandardised(null);
    if (dropsPoint) setPointSource(null);
    if (key === 'city' && value.trim()) setCityMissing(false);
  };

  const applySuggestion = (s: AddressSuggestion) => {
    const coords = s.latitude !== undefined && s.longitude !== undefined ? { latitude: s.latitude, longitude: s.longitude } : null;
    setForm((f) => ({
      ...f,
      country: s.country,
      city: s.city,
      street: s.street ?? '',
      building: s.building ?? '',
      apartment: s.apartment ?? f.apartment,
      zipCode: s.zipCode ?? '',
      ...(coords ?? {}),
    }));
    if (coords) setPointSource('suggest');
    setStandardised(s);
    setCityMissing(false);
  };

  const pick = async (s: AddressSuggestion) => {
    setSearchOpen(false);
    setActiveIndex(-1);
    setQuery(s.value);
    applySuggestion(s);
    // The one-address lookup adds what the list entry lacked (usually the
    // point); it never overrides what the buyer saw in the list.
    setIsResolving(true);
    try {
      const res = await addressApi.resolve(s.country, s.unrestrictedValue);
      if (res.status === 'OK' && res.address) applySuggestion(mergeResolvedAddress(s, res.address));
    } catch {
      // The fields are already filled from the list entry; only the point is missing.
    } finally {
      setIsResolving(false);
    }
  };

  const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && suggestions.length > 0) {
      e.preventDefault();
      setSearchOpen(true);
      setActiveIndex((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp' && suggestions.length > 0) {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      // Enter picks the highlighted suggestion and never submits the form from here.
      e.preventDefault();
      const active = suggestions[activeIndex];
      if (listOpen && active) void pick(active);
    } else if (e.key === 'Escape') {
      setSearchOpen(false);
    }
  };

  const onPointPicked = (picked: PickedPoint) => {
    // A pin on an empty form also fills the address from the map; a typed address stays.
    const fillsAddress = picked.address !== null && !form.city.trim() && !form.street.trim();
    const fromMap = fillsAddress && picked.address
      ? { city: picked.address.city, street: picked.address.street, building: picked.address.building, zipCode: picked.address.zipCode || form.zipCode }
      : {};
    setForm((f) => ({ ...f, ...fromMap, latitude: picked.lat, longitude: picked.lon }));
    if (fillsAddress) setCityMissing(false);
    setPointSource('map');
    setMapOpen(false);
  };

  const removePoint = () => {
    setForm((f) => ({ ...f, latitude: null, longitude: null }));
    setPointSource(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.city.trim()) {
      setCityMissing(true);
      return;
    }
    await onSave(form);
  };

  const hint = (() => {
    if (status === 'unavailable') return { tone: 'warn' as const, text: t('checkout.addressUnavailable') };
    if (status === 'empty') return { tone: 'muted' as const, text: t('checkout.addressNoResults') };
    if (standardised) {
      const note =
        standardised.precision === 'street' ? t('checkout.addressPrecisionStreet')
        : standardised.precision === 'city' ? t('checkout.addressPrecisionCity')
        : null;
      return { tone: 'ok' as const, text: note ? `${t('checkout.addressStandardised')}. ${note}` : t('checkout.addressStandardised') };
    }
    return { tone: 'muted' as const, text: t('checkout.addressSearchHint') };
  })();

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4" data-testid="address-form">
      <FormField
        label={t('checkout.addressTitle')}
        placeholder={t('checkout.labelPlaceholder')}
        value={form.label}
        onChange={(e) => setField('label', e.target.value)}
        autoComplete="organization"
        data-testid="address-label"
      />

      {/* Country: a segmented control like the app's address form. */}
      <div>
        <span className="t-label mb-1.5 block text-[13px] text-cream-dim">{t('checkout.addressCountry')}</span>
        <div role="group" aria-label={t('checkout.addressCountry')} className="grid grid-cols-3 gap-1 rounded-[10px] border border-border bg-field p-1">
          {COUNTRY_CODES.map((code) => {
            const active = form.country === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={active}
                onClick={() => setCountry(code)}
                className={cn(
                  't-label h-9 rounded-lg text-[13px] transition-colors',
                  active ? 'bg-primary text-ink' : 'text-cream-dim hover:text-cream',
                )}
              >
                {t(`orders.country${code}`)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Address search: a combobox over the API's standardised suggestions. */}
      <div className="relative">
        <label className="block">
          <span className="t-label mb-1.5 block text-[13px] text-cream-dim">{t('checkout.addressSearch')}</span>
          <span className="relative block">
            <IonIcon name="search-outline" size={18} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              role="combobox"
              aria-expanded={listOpen}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={listOpen && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
              data-testid="address-search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchOpen(true);
                setActiveIndex(-1);
              }}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setSearchOpen(false)}
              onKeyDown={onSearchKeyDown}
              placeholder={t('checkout.addressSearchPlaceholder')}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="t-body h-12 w-full rounded-[10px] border border-border bg-field pe-10 ps-10 text-base text-cream outline-none transition-colors placeholder:text-muted focus:border-primary"
            />
            {status === 'loading' || isResolving ? (
              <span aria-hidden className="absolute end-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
            ) : null}
          </span>
        </label>
        {listOpen ? (
          <ul
            id={listId}
            role="listbox"
            className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-[10px] border border-border bg-surface shadow-lg"
          >
            {suggestions.map((s, i) => (
              <li
                key={s.unrestrictedValue}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === activeIndex}
                data-testid="address-suggestion"
                // pointerdown (not click) keeps the focus in the input, so the
                // list is still open when the choice lands.
                onPointerDown={(e) => {
                  e.preventDefault();
                  void pick(s);
                }}
                className={cn('cursor-pointer border-b border-border px-3.5 py-3 last:border-b-0', i === activeIndex && 'bg-surface-elevated')}
              >
                <p className="t-title text-[14px] text-cream"><bdi>{s.value}</bdi></p>
                <p className="t-body mt-0.5 text-[12px] text-cream-dim"><bdi>{s.unrestrictedValue}</bdi></p>
              </li>
            ))}
          </ul>
        ) : null}
        <p
          aria-live="polite"
          className={cn(
            't-body mt-1.5 flex items-start gap-1.5 text-[13px]',
            hint.tone === 'ok' ? 'text-success' : hint.tone === 'warn' ? 'text-warning' : 'text-cream-dim',
          )}
        >
          {hint.tone === 'ok' ? <IonIcon name="checkmark-circle" size={16} className="mt-px shrink-0" /> : null}
          <span>{hint.text}</span>
        </p>
      </div>

      {/* The standardised fields, always editable. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField
          label={t('profile.city')}
          value={form.city}
          onChange={(e) => setField('city', e.target.value)}
          error={cityMissing ? t('checkout.cityRequired') : undefined}
          autoComplete="address-level2"
          data-testid="address-city"
        />
        <FormField
          label={t('profile.street')}
          value={form.street}
          onChange={(e) => setField('street', e.target.value)}
          autoComplete="address-line1"
          data-testid="address-street"
        />
        <div className="grid grid-cols-2 gap-3">
          <FormField
            label={t('profile.building')}
            value={form.building}
            onChange={(e) => setField('building', e.target.value)}
            data-testid="address-building"
          />
          <FormField
            label={t('checkout.apartmentOrOffice')}
            value={form.apartment}
            onChange={(e) => setField('apartment', e.target.value)}
            data-testid="address-apartment"
          />
        </div>
        <FormField
          label={t('checkout.zipCode')}
          value={form.zipCode}
          onChange={(e) => setField('zipCode', e.target.value)}
          inputMode="numeric"
          autoComplete="postal-code"
          data-testid="address-zip"
        />
      </div>

      {/* Optional point on the map. */}
      {MAP_ENABLED ? (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3.5">
          <IonIcon name="map-outline" size={22} className="shrink-0 text-primary-light" />
          <div className="min-w-0 flex-1">
            <p className="t-title text-[15px] text-cream">{t('checkout.mapOptional')}</p>
            <p className="t-body text-[13px] text-cream-dim">
              {point ? <span dir="ltr">{point.lat.toFixed(5)}, {point.lon.toFixed(5)}</span> : t('checkout.mapOptionalHint')}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setMapOpen(true)}
              className="t-label h-9 rounded-lg border border-border-strong px-3 text-[13px] text-cream transition-colors hover:border-primary"
            >
              {point ? t('checkout.mapChange') : t('checkout.pickOnMap')}
            </button>
            {point ? (
              <button
                type="button"
                onClick={removePoint}
                aria-label={t('checkout.mapRemove')}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-cream-dim transition-colors hover:text-cream"
              >
                <IonIcon name="close" size={18} />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse sm:items-center">
        <PrimaryButton type="submit" busy={isSaving} testId="address-save" className="sm:w-auto sm:min-w-[200px]">
          {t('checkout.saveAddress')}
        </PrimaryButton>
        <button
          type="button"
          onClick={onCancel}
          className="t-label h-12 rounded-xl px-4 text-[15px] text-cream-dim transition-colors hover:text-cream"
        >
          {t('profile.cancel')}
        </button>
      </div>

      {mapOpen ? (
        <YandexMapPicker initialPoint={point} onSelect={onPointPicked} onClose={() => setMapOpen(false)} />
      ) : null}
    </form>
  );
}
