'use client';
import { useState, useEffect } from 'react';

declare global {
  interface Window {
    ymaps: any;
    _ymapsLoading?: boolean;
    _ymapsReadyCallbacks?: (() => void)[];
  }
}

export function useYandexMap() {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onReady = () => setIsReady(true);

    if (window.ymaps?.Map) {
      onReady();
      return;
    }

    window._ymapsReadyCallbacks = window._ymapsReadyCallbacks ?? [];
    window._ymapsReadyCallbacks.push(onReady);

    if (window._ymapsLoading) return;
    window._ymapsLoading = true;

    const key = process.env.NEXT_PUBLIC_YANDEX_MAPS_JS_KEY ?? '';
    const script = document.createElement('script');
    script.src = `https://api-maps.yandex.ru/2.1/?apikey=${key}&lang=ru_RU`;
    script.async = true;
    script.onload = () => {
      window.ymaps.ready(() => {
        window._ymapsLoading = false;
        (window._ymapsReadyCallbacks ?? []).forEach((cb) => cb());
        window._ymapsReadyCallbacks = [];
      });
    };
    document.head.appendChild(script);
  }, []);

  return { isReady };
}
