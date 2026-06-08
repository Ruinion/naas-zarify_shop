'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { X, MapPin, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useYandexMap } from '@/hooks/useYandexMap';
import { reverseGeocode, type GeocodedAddress } from '@/lib/yandexGeocode';
import { useI18n } from '@/lib/i18n';

interface Props {
  onSelect: (addr: GeocodedAddress) => void;
  onClose: () => void;
}

export function YandexMapPicker({ onSelect, onClose }: Props) {
  const { t } = useI18n();
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const placemarkRef = useRef<any>(null);
  const { isReady } = useYandexMap();
  const [pickedAddress, setPickedAddress] = useState<GeocodedAddress | null>(null);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [hasClicked, setHasClicked] = useState(false);

  const handleMapClick = useCallback(async (lat: number, lon: number) => {
    setHasClicked(true);
    setIsGeocoding(true);
    setPickedAddress(null);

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

    const addr = await reverseGeocode(lat, lon);
    setPickedAddress(addr);
    setIsGeocoding(false);
  }, []);

  useEffect(() => {
    if (!isReady || !mapRef.current || mapInstance.current) return;

    const ymaps = window.ymaps;
    const map = new ymaps.Map(
      mapRef.current,
      { center: [55.751574, 37.573856], zoom: 10, controls: ['zoomControl'] },
      { suppressMapOpenBlock: true }
    );

    map.events.add('click', (e: any) => {
      const coords: [number, number] = e.get('coords');
      handleMapClick(coords[0], coords[1]);
    });

    mapInstance.current = map;

    return () => {
      mapInstance.current?.destroy();
      mapInstance.current = null;
      placemarkRef.current = null;
    };
  }, [isReady, handleMapClick]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="flex h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-primary/15 bg-[#0c0c0c] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-primary/10 px-5 py-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-medium text-cream">
              {t('checkout.pickOnMap')}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded p-1.5 text-cream/30 transition-colors hover:text-cream/70"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Map */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          {!isReady && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#111]">
              <Loader2 className="h-8 w-8 animate-spin text-primary/40" />
            </div>
          )}
          <div ref={mapRef} className="h-full w-full" />
          {isReady && !hasClicked && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/60 px-4 py-2 text-sm text-cream/70 backdrop-blur-sm">
              {t('checkout.mapHint')}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-primary/10 p-4">
          {isGeocoding ? (
            <div className="flex items-center gap-2 text-sm text-cream/40">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t('checkout.mapGeocoding')}</span>
            </div>
          ) : pickedAddress ? (
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-cream">{pickedAddress.formatted}</p>
                {pickedAddress.zipCode && (
                  <p className="mt-0.5 text-xs text-cream/40">{pickedAddress.zipCode}</p>
                )}
              </div>
              <Button size="sm" onClick={() => onSelect(pickedAddress)} className="shrink-0">
                {t('checkout.mapConfirm')}
              </Button>
            </div>
          ) : (
            <p className="text-sm text-cream/30">{t('checkout.mapNoAddress')}</p>
          )}
        </div>
      </div>
    </div>
  );
}
