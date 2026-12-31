'use client';

import { useEffect, useState } from 'react';
import {
  socialNetworkLinks,
  type ContactChannels,
  type SocialNetworkKind,
} from '@zarify/shared-types';
import { contactsApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { IonIcon, type IonIconName } from '@/components/shell/IonIcon';

const META: Record<
  SocialNetworkKind,
  { icon: IonIconName; label: string; color: string; tint: string }
> = {
  instagram: {
    icon: 'logo-instagram',
    label: 'Instagram',
    color: '#E1306C',
    tint: 'rgba(225, 48, 108, 0.15)',
  },
  facebook: {
    icon: 'logo-facebook',
    label: 'Facebook',
    color: '#1877F2',
    tint: 'rgba(24, 119, 242, 0.15)',
  },
  telegramChannel: {
    icon: 'paper-plane',
    label: 'Telegram',
    color: '#2AABEE',
    tint: 'rgba(42, 171, 238, 0.15)',
  },
  vkontakte: {
    icon: 'logo-vk',
    label: 'ВКонтакте',
    color: '#0077FF',
    tint: 'rgba(0, 119, 255, 0.15)',
  },
};

// Shared with ContactButton so home and profile do not each hit the API.
let channelsRequest: Promise<ContactChannels | null> | null = null;
function loadChannels(): Promise<ContactChannels | null> {
  channelsRequest ??= contactsApi.get().catch(() => {
    channelsRequest = null;
    return null;
  });
  return channelsRequest;
}

/**
 * Public «Наши соцсети» badges from admin Contacts. Renders nothing until at
 * least one social link is configured.
 */
export function SocialNetworks({ className }: { className?: string }) {
  const { t } = useI18n();
  const [channels, setChannels] = useState<ContactChannels | null>(null);

  useEffect(() => {
    let active = true;
    loadChannels().then((c) => active && setChannels(c));
    return () => {
      active = false;
    };
  }, []);

  const links = socialNetworkLinks(channels);
  if (links.length === 0) return null;

  return (
    <section
      className={
        className ??
        'mx-[14px] mt-3 rounded-2xl border border-border bg-surface p-4'
      }
      aria-label={t('shell.socialsTitle')}
    >
      <h2 className="t-strong text-[17px] text-cream">{t('shell.socialsTitle')}</h2>
      <p className="t-body mt-1 text-[13px] text-cream-dim">{t('shell.socialsHint')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {links.map((link) => {
          const meta = META[link.kind];
          return (
            <a
              key={link.kind}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 min-w-[46%] flex-1 items-center gap-2.5 rounded-xl border border-border bg-surface-elevated px-3 active:opacity-80"
              data-testid={`social-${link.kind}`}
            >
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                style={{ backgroundColor: meta.tint, color: meta.color }}
              >
                <IonIcon name={meta.icon} size={18} />
              </span>
              <span className="t-strong truncate text-sm text-cream">{meta.label}</span>
            </a>
          );
        })}
      </div>
    </section>
  );
}
