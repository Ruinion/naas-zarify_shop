'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { X, MapPin, Loader2 } from 'lucide-react';
import { Button } from '@zarify/ui';
import { useYandexMap } from '@/hooks/useYandexMap';
import { reverseGeocode, type GeocodedAddress } from '@/lib/yandexGeocode';
import { useI18n } from '@/lib/i18n';

export interface PickedPoint {
  lat: number;
  lon: number;
  /** What Yandex knows at that point; null when the geocoder had nothing or failed. */
  address: GeocodedAddress | null;
}

interface Props {
  /** Where the map opens: the address's current point, or Moscow when there is none. */
  initialPoint?: { lat: number; lon: number } | null;
  onSelect: (point: PickedPoint) => void;
  onClose: () => void;
}

const DEFAULT_CENTER: [number, number] = [55.751574, 37.573856];
const DEFAULT_ZOOM = 10;
const POINT_ZOOM = 16;

/**
 * Full-screen Yandex map for pinning the gate or ramp of an address. The pin
 * is the deliverable: it can be confirmed even when the reverse geocoder has
 * nothing to say about the spot.
 */
export function YandexMapPicker({ initialPoint, onSelect, onClose }: Props) {
  const { t } = useI18n();
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const placemarkRef = useRef<any>(null);
  // Read once at mount: the parent may pass a fresh object on every render.
  const startPoint = useRef(initialPoint ?? null);
  const geocodeSeq = useRef(0);
  const { isReady } = useYandexMap();
  const [picked, setPicked] = useState<{ lat: number; lon: number } | null>(initialPoint ?? null);
  const [address, setAddress] = useState<GeocodedAddress | null>(null);
  const [isGeocoding, setIsGeocoding] = useState(false);

  const placePin = useCallback((lat: number, lon: number) => {
    const ymaps = window.ymaps;
    if (placemarkRef.current) {
      placemarkRef.current.geometry.setCoordinates([lat, lon]);
    } else if (mapInstance.current) {
      placemarkRef.current = new ymaps.Placemark([lat, lon], {}, { preset: 'islands#redDotIcon' });
      mapInstance.current.geoObjects.add(placemarkRef.current);
    }
  }, []);

  const handleMapClick = useCallback(async (lat: number, lon: number) => {
    setPicked({ lat, lon });
    setAddress(null);
    placePin(lat, lon);

    const seq = ++geocodeSeq.current;
    setIsGeocoding(true);
    const found = await reverseGeocode(lat, lon);
    // A later click wins; its own lookup will clear the spinner.
    if (seq !== geocodeSeq.current) return;
    setAddress(found);
    setIsGeocoding(false);
  }, [placePin]);

  useEffect(() => {
    if (!isReady || !mapRef.current || mapInstance.current) return;

    const ymaps = window.ymaps;
    const start = startPoint.current;
    const map = new ymaps.Map(
      mapRef.current,
      {
        center: start ? [start.lat, start.lon] : DEFAULT_CENTER,
        zoom: start ? POINT_ZOOM : DEFAULT_ZOOM,
        controls: ['zoomControl'],
      },
      { suppressMapOpenBlock: true }
    );
    mapInstance.current = map;
    if (start) placePin(start.lat, start.lon);

    map.events.add('click', (e: any) => {
      const coords: [number, number] = e.get('coords');
      void handleMapClick(coords[0], coords[1]);
    });

    return () => {
      mapInstance.current?.destroy();
      mapInstance.current = null;
      placemarkRef.current = null;
    };
  }, [isReady, handleMapClick, placePin]);

  const pointLabel = picked ? `${picked.lat.toFixed(5)}, ${picked.lon.toFixed(5)}` : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('checkout.pickOnMap')}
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
            type="button"
            onClick={onClose}
            aria-label={t('shell.close')}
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
          {isReady && !picked && (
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
          ) : picked ? (
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-cream">
                  {address ? <bdi>{address.formatted}</bdi> : <span dir="ltr">{pointLabel}</span>}
                </p>
                <p className="mt-0.5 text-xs text-cream/40" dir="ltr">
                  {address ? pointLabel : t('checkout.mapNoAddress')}
                </p>
              </div>
              <Button size="sm" onClick={() => onSelect({ ...picked, address })} className="shrink-0">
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
