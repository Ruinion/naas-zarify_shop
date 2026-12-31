import type { MetadataRoute } from 'next';

/**
 * PWA manifest: added to a phone's home screen the storefront opens
 * standalone, on the obsidian background, without browser chrome — the
 * closest a web page gets to "the app" without a store install.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Naas-Zarify',
    short_name: 'Naas-Zarify',
    description: 'Оптовые закупки одежды, обуви и аксессуаров для бизнеса.',
    lang: 'ru',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#080808',
    theme_color: '#080808',
    icons: [
      { src: '/pwa-icon?size=192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icon?size=512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icon?size=512&maskable=1', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
