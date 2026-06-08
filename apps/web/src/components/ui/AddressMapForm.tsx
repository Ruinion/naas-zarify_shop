'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Loader2, Navigation } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useYandexMap } from '@/hooks/useYandexMap';
import { reverseGeocode, type GeocodedAddress } from '@/lib/yandexGeocode';
import { useI18n } from '@/lib/i18n';
import { Country } from '@zarify/shared-types';

export interface SavedAddress {
  label: string;
  city: string;
  street: string;
  building: string;
  apartment: string;
  zipCode: string;
  country: Country;
  comment: string;
}

/** Cast the ISO 3166-1 code from Yandex directly to the Country enum, fall back to RU. */
const SUPPORTED_COUNTRIES = new Set<string>(Object.values(Country));

function resolveCountry(isoCode: string): Country {
  return SUPPORTED_COUNTRIES.has(isoCode) ? (isoCode as Country) : Country.RU;
}

interface Props {
  onSave: (addr: SavedAddress) => Promise<void> | void;
  onCancel: () => void;
  isSaving?: boolean;
  initialLabel?: string;
  initialComment?: string;
}

export function AddressMapForm({
  onSave,
  onCancel,
  isSaving,
  initialLabel = '',
  initialComment = '',
}: Props) {
  const { t } = useI18n();
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const placemarkRef = useRef<any>(null);
  const { isReady } = useYandexMap();

  const [label, setLabel] = useState(initialLabel);
  const [comment, setComment] = useState(initialComment);
  const [pendingCoords, setPendingCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [geocodedAddr, setGeocodedAddr] = useState<GeocodedAddress | null>(null);
  const [isGeocoding, setIsGeocoding] = useState(false);

  const dropPin = useCallback((lat: number, lon: number) => {
    setPendingCoords({ lat, lon });
    setGeocodedAddr(null);

    const ymaps = window.ymaps;
    if (placemarkRef.current) {
      placemarkRef.current.geometry.setCoordinates([lat, lon]);
    } else if (mapInstance.current) {
      placemarkRef.current = new ymaps.Placemark(
        [lat, lon],
        {},
        { preset: 'islands#redDotIcon' }
      );
      mapInstance.current.geoObjects.add(placemarkRef.current);
    }
  }, []);

  useEffect(() => {
    if (!isReady || !mapRef.current || mapInstance.current) return;

    const ymaps = window.ymaps;
    const map = new ymaps.Map(
      mapRef.current,
      { center: [55.751574, 37.573856], zoom: 9, controls: ['zoomControl'] },
      { suppressMapOpenBlock: true }
    );

    map.events.add('click', (e: any) => {
      const coords: [number, number] = e.get('coords');
      dropPin(coords[0], coords[1]);
    });

    mapInstance.current = map;

    return () => {
      mapInstance.current?.destroy();
      mapInstance.current = null;
      placemarkRef.current = null;
    };
  }, [isReady, dropPin]);

  const handleSelectAddress = async () => {
    if (!pendingCoords) return;
    setIsGeocoding(true);
    const addr = await reverseGeocode(pendingCoords.lat, pendingCoords.lon);
    setGeocodedAddr(addr);
    setIsGeocoding(false);
  };

  const handleSave = async () => {
    if (!geocodedAddr) return;
    await onSave({
      label,
      city: geocodedAddr.city,
      street: geocodedAddr.street,
      building: geocodedAddr.building,
      apartment: '',
      zipCode: geocodedAddr.zipCode,
      country: resolveCountry(geocodedAddr.countryCode),
      comment,
    });
  };

  return (
    <div className="space-y-4">
      {/* Title */}
      <div>
        <Label className="mb-1.5 block text-xs font-medium text-cream/60">
          {t('checkout.addressTitle')}
        </Label>
        <Input
          value={label}
          placeholder={t('checkout.labelPlaceholder')}
          onChange={(e) => setLabel(e.target.value)}
        />
      </div>

      {/* Address line */}
      <div>
        <Label className="mb-1.5 block text-xs font-medium text-cream/60">
          {t('checkout.addressLine')}
        </Label>
        {geocodedAddr ? (
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 text-sm text-cream">
            {geocodedAddr.formatted}
          </div>
        ) : (
          <div className="rounded-lg border border-primary/10 px-3 py-2.5 text-sm text-cream/25">
            {isGeocoding ? (
              <span className="flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t('checkout.mapGeocoding')}
              </span>
            ) : (
              t('checkout.mapNoAddress')
            )}
          </div>
        )}
      </div>

      {/* Embedded map */}
      <div className="overflow-hidden rounded-xl border border-primary/10" style={{ height: 450 }}>
        {!isReady ? (
          <div className="flex h-full items-center justify-center bg-[#111]">
            <Loader2 className="h-6 w-6 animate-spin text-primary/40" />
          </div>
        ) : null}
        <div ref={mapRef} className="h-full w-full" />
      </div>

      {isReady && !pendingCoords && (
        <p className="text-center text-xs text-cream/30">{t('checkout.mapHint')}</p>
      )}

      {/* Coordinates + Выбрать адрес */}
      {pendingCoords && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-primary/10 bg-surface px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Navigation className="h-3.5 w-3.5 shrink-0 text-primary/50" />
            <span className="truncate font-sans text-xs text-cream/50">
              {pendingCoords.lat.toFixed(6)}, {pendingCoords.lon.toFixed(6)}
            </span>
          </div>
          <Button
            size="sm"
            onClick={handleSelectAddress}
            disabled={isGeocoding}
            className="shrink-0"
          >
            {isGeocoding && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            {t('checkout.selectAddress')}
          </Button>
        </div>
      )}

      {/* Comment */}
      <div>
        <Label className="mb-1.5 block text-xs font-medium text-cream/60">
          {t('checkout.comment')}
        </Label>
        <textarea
          value={comment}
          placeholder={t('checkout.commentPlaceholder')}
          onChange={(e) => setComment(e.target.value)}
          rows={3}
          className="w-full resize-none rounded-lg border border-primary/15 bg-transparent px-3 py-2 text-sm text-cream placeholder:text-cream/25 focus:border-primary/40 focus:outline-none transition-colors"
        />
      </div>

      {/* Actions */}
      <div className="flex gap-2 pt-1">
        <Button size="sm" disabled={!geocodedAddr || isSaving} onClick={handleSave}>
          {isSaving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          {t('checkout.saveAddress')}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          {t('profile.cancel')}
        </Button>
      </div>
    </div>
  );
}
