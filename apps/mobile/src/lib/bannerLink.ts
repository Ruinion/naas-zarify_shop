import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { parseBannerLink } from '@zarify/shared-types';

/**
 * Where tapping a home banner goes: a store screen (the same paths as the
 * website — /product/<id>, /catalog/list?…) or an outside page, which opens
 * in the in-app browser like the legal documents' links.
 */
export type BannerTarget =
  | { kind: 'screen'; href: string | { pathname: string; params: Record<string, string> } }
  | { kind: 'web'; url: string };

/** null for no link, or one this app version cannot follow. */
export function bannerTarget(linkUrl: string | null): BannerTarget | null {
  const link = linkUrl ? parseBannerLink(linkUrl) : null;
  if (!link) return null;
  switch (link.kind) {
    case 'product':
      return { kind: 'screen', href: `/product/${link.productId}` };
    case 'category': {
      const { kind: _kind, ...levels } = link;
      return { kind: 'screen', href: { pathname: '/catalog/list', params: levels as Record<string, string> } };
    }
    case 'search':
      return { kind: 'screen', href: { pathname: '/catalog/list', params: { search: link.query } } };
    case 'url':
      return { kind: 'web', url: link.url };
  }
}

export function openBannerTarget(target: BannerTarget): void {
  if (target.kind === 'web') {
    WebBrowser.openBrowserAsync(target.url).catch(() => undefined);
    return;
  }
  router.push(target.href as never);
}
