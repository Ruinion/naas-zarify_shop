'use client';

import { useMemo } from 'react';
import { SHOP_PHOTOS_MIN, SHOP_PHOTOS_MAX } from '@zarify/shared-types';
import { interpolate } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import {
  appAndroidIntent,
  appDeepLink,
  appQrImageUrl,
  getAppStoreLinks,
  type AppDeepLinkPath,
} from '@/lib/appLinks';
import { IonIcon } from '@/components/shell/IonIcon';

interface RegisterOnMobileNoticeProps {
  /** Which mobile screen to open (default: register). */
  path?: AppDeepLinkPath;
}

/**
 * Web/PC cannot capture shop photos — registration must finish in the mobile app.
 * Offers a deep link, optional store links, and a QR of the same deep link.
 */
export function RegisterOnMobileNotice({ path = 'register' }: RegisterOnMobileNoticeProps) {
  const { t } = useI18n();
  const deepLink = useMemo(() => appDeepLink(path), [path]);
  const stores = useMemo(() => getAppStoreLinks(), []);
  const qrSrc = useMemo(() => appQrImageUrl(deepLink), [deepLink]);
  const hasStore =
    Boolean(stores.playStore) || Boolean(stores.ruStore) || Boolean(stores.appStore);

  function openApp() {
    // Prefer the custom scheme; on Android also fire an intent as a second try.
    const isAndroid = /Android/i.test(navigator.userAgent);
    window.location.href = isAndroid ? appAndroidIntent(path) : deepLink;
  }

  return (
    <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/10 px-4 py-3.5">
      <div className="flex items-start gap-3">
        <IonIcon name="phone-portrait-outline" size={22} className="mt-0.5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-sm font-semibold text-cream">{t('auth.shopPhotosTitle')}</p>
          <p className="text-sm leading-relaxed text-cream/80">{t('auth.registerOnMobile')}</p>
          <p className="text-xs text-cream/50">
            {interpolate(t('auth.shopPhotosHint'), {
              min: SHOP_PHOTOS_MIN,
              max: SHOP_PHOTOS_MAX,
            })}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <button
            type="button"
            onClick={openApp}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-ink transition-colors hover:bg-primary-light"
          >
            <IonIcon name="phone-portrait-outline" size={18} />
            {t('auth.openMobileApp')}
          </button>

          {hasStore ? (
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {stores.playStore ? (
                <a
                  href={stores.playStore}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-primary underline-offset-2 hover:text-primary-light hover:underline"
                >
                  {t('auth.getOnPlayStore')}
                </a>
              ) : null}
              {stores.ruStore ? (
                <a
                  href={stores.ruStore}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-primary underline-offset-2 hover:text-primary-light hover:underline"
                >
                  {t('auth.getOnRuStore')}
                </a>
              ) : null}
              {stores.appStore ? (
                <a
                  href={stores.appStore}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-primary underline-offset-2 hover:text-primary-light hover:underline"
                >
                  {t('auth.getOnAppStore')}
                </a>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-cream/45">{t('auth.appInstallHint')}</p>
          )}
        </div>

        <figure className="mx-auto flex w-[148px] shrink-0 flex-col items-center gap-1.5 sm:mx-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- external QR API, size fixed */}
          <img
            src={qrSrc}
            width={148}
            height={148}
            alt={t('auth.scanQrToOpenApp')}
            className="rounded-md border border-cream/15 bg-cream p-1"
          />
          <figcaption className="text-center text-[11px] text-cream/45">{t('auth.scanQrToOpenApp')}</figcaption>
        </figure>
      </div>
    </div>
  );
}
