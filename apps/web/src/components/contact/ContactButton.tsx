'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@zarify/ui';
import { telegramUrl, whatsappUrl, type ContactChannels } from '@zarify/shared-types';
import { contactsApi } from '@/lib/api';
import { interpolate, isolateLTR } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { BottomSheet, SheetDivider } from '@/components/shell/BottomSheet';
import { IonIcon, type IonIconName } from '@/components/shell/IonIcon';
import { useShell } from '@/components/shell/ShellProvider';

// Screens where the button would get in the way: the chat itself, and the
// checkout and payment steps with their own bottom actions.
const HIDDEN = [/^\/chat(\/|$)/, /^\/checkout(\/|$)/, /^\/orders\/[^/]+\/pay(\/|$)/];
const COPIED_MS = 2000;

/** Whether the floating button is on this screen; AppShell leaves room under the page for it. */
export function isContactButtonShown(pathname: string): boolean {
  return !HIDDEN.some((route) => route.test(pathname));
}

// One request shared by every mount; a failure is retried when the sheet opens.
let channelsRequest: Promise<ContactChannels | null> | null = null;
function loadChannels(): Promise<ContactChannels | null> {
  channelsRequest ??= contactsApi.get().catch(() => {
    channelsRequest = null;
    return null;
  });
  return channelsRequest;
}

/** A text field has focus — on a phone the keyboard is up, and the button would sit on what is typed. */
function useTyping(enabled: boolean): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!enabled) {
      setTyping(false);
      return;
    }
    const update = () => {
      const el = document.activeElement;
      setTyping(el instanceof HTMLElement && (el.isContentEditable || el.matches('input:not([type=checkbox]):not([type=radio]), textarea')));
    };
    // focusout fires before the next element takes focus: read it a tick later.
    const later = () => window.setTimeout(update, 0);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', later);
    return () => {
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', later);
    };
  }, [enabled]);
  return typing;
}

/**
 * The floating «Написать» button on every storefront screen (shared-types/
 * contacts.ts): the in-app chat, plus whichever messengers the owner filled in.
 * On phones it rides above the tab bar and any sticky footer, and steps aside
 * while the buyer types.
 */
export function ContactButton() {
  const pathname = usePathname() ?? '/';
  const { t } = useI18n();
  const { isMobile } = useShell();
  const typing = useTyping(isMobile);
  const [open, setOpen] = useState(false);
  const [channels, setChannels] = useState<ContactChannels | null>(null);

  useEffect(() => {
    let active = true;
    loadChannels().then((c) => active && setChannels(c));
    return () => {
      active = false;
    };
  }, []);

  if (!isContactButtonShown(pathname)) return null;

  const openSheet = () => {
    setOpen(true);
    // A failed first load (a bad connection) gets another try.
    if (!channels) loadChannels().then((c) => c && setChannels(c));
  };

  return (
    <>
      {typing ? null : (
        <button
          type="button"
          onClick={openSheet}
          aria-haspopup="dialog"
          data-testid="contact-button"
          className={cn(
            'fixed end-4 z-30 flex h-12 items-center gap-2 rounded-full bg-primary px-5 text-ink',
            'bottom-[calc(var(--shell-bottom-inset)+16px)] md:bottom-6 md:end-6',
            'shadow-lg shadow-black/40 transition-transform hover:brightness-110 active:scale-95',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-light focus-visible:ring-offset-2 focus-visible:ring-offset-surface-deep',
          )}
        >
          <IonIcon name="chatbubble-ellipses" size={20} />
          <span className="t-strong text-[15px]">{t('shell.contactButton')}</span>
        </button>
      )}

      <BottomSheet open={open} onOpenChange={setOpen} title={t('shell.contactTitle')}>
        <ContactOptions channels={channels} pathname={pathname} onDone={() => setOpen(false)} />
      </BottomSheet>
    </>
  );
}

function ContactOptions({
  channels, pathname, onDone,
}: { channels: ContactChannels | null; pathname: string; onDone: () => void }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  // WhatsApp can carry the first message: on a product page, that product.
  const firstMessage = pathname.startsWith('/product/')
    ? interpolate(t('shell.contactAboutProduct'), { url: window.location.href })
    : t('shell.contactGreeting');

  // The confirmation is the button's own label: a toast would sit behind the
  // open sheet, and the dialog hides it from screen readers.
  const copyWechat = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
    } catch {
      // Clipboard refused (an old browser, no permission): the ID stays on screen to copy by hand.
    }
  };

  const wechat = channels?.wechatId || channels?.wechatQrUrl;

  return (
    <div className="pb-2" data-testid="contact-sheet">
      <OptionLink href="/chat" onClick={onDone} icon="chatbubbles-outline" iconClass="bg-primary/15 text-primary-light">
        <OptionText title={t('shell.contactChat')} note={t('shell.contactChatNote')} />
      </OptionLink>

      {channels?.telegram ? (
        <OptionLink href={telegramUrl(channels.telegram)} external onClick={onDone} icon="paper-plane" iconClass="bg-[#229ED9]/15 text-[#2AABEE]">
          <OptionText title="Telegram" note={isolateLTR(displayHandle(channels.telegram))} />
        </OptionLink>
      ) : null}

      {/* Meta's status must be stated wherever WhatsApp is named (RuStore moderation, Russian practice). */}
      {channels?.whatsapp ? (
        <>
          <OptionLink href={whatsappUrl(channels.whatsapp, firstMessage)} external onClick={onDone} icon="logo-whatsapp" iconClass="bg-[#25D366]/15 text-[#25D366]">
            <OptionText title="WhatsApp*" note={isolateLTR(channels.whatsapp)} />
          </OptionLink>
          <p className="t-body px-5 pb-2 text-[12px] leading-snug text-cream-dim" data-testid="contact-meta-disclaimer">
            {t('shell.contactMetaDisclaimer')}
          </p>
        </>
      ) : null}

      {wechat ? (
        <>
          <SheetDivider />
          <div className="px-5 py-3" data-testid="contact-wechat">
            <div className="flex items-center gap-3">
              <OptionIcon icon="logo-wechat" iconClass="bg-[#07C160]/15 text-[#07C160]" />
              <OptionText title="WeChat" note={t('shell.contactWechatNote')} />
            </div>
            {channels?.wechatId ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-border-strong bg-surface-elevated py-1.5 pe-1.5 ps-3.5">
                <span className="t-title min-w-0 flex-1 select-all truncate text-[15px] text-cream" dir="ltr">
                  {channels.wechatId}
                </span>
                <button
                  type="button"
                  onClick={() => copyWechat(channels.wechatId as string)}
                  className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm text-primary-light hover:bg-cream/5"
                >
                  <IonIcon name={copied ? 'checkmark' : 'copy-outline'} size={16} />
                  <span aria-live="polite">{copied ? t('shell.contactCopied') : t('shell.contactCopy')}</span>
                </button>
              </div>
            ) : null}
            {channels?.wechatQrUrl ? (
              // A plain <img>: the QR is stored lossless, and resizing must not blur it.
              <img
                src={channels.wechatQrUrl}
                alt={t('shell.contactQrAlt')}
                width={176}
                height={176}
                className="mx-auto mt-3 block h-44 w-44 rounded-xl bg-white object-contain p-2"
              />
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

/** A username reads as @name; a phone as itself. */
function displayHandle(telegram: string): string {
  return telegram.startsWith('+') ? telegram : `@${telegram}`;
}

function OptionLink({
  href, external, onClick, icon, iconClass, children,
}: {
  href: string;
  external?: boolean;
  onClick: () => void;
  icon: IonIconName;
  iconClass: string;
  children: ReactNode;
}) {
  const className =
    'flex min-h-14 w-full items-center gap-3 px-5 py-2.5 text-start transition-colors hover:bg-cream/5 active:bg-surface-elevated focus-visible:bg-cream/5 focus-visible:outline-none';
  const body = (
    <>
      <OptionIcon icon={icon} iconClass={iconClass} />
      {children}
      <IonIcon name="chevron-forward" size={18} className="text-muted rtl:-scale-x-100" />
    </>
  );
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={className}>
      {body}
    </a>
  ) : (
    <Link href={href} onClick={onClick} className={className}>
      {body}
    </Link>
  );
}

function OptionIcon({ icon, iconClass }: { icon: IonIconName; iconClass: string }) {
  return (
    <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', iconClass)}>
      <IonIcon name={icon} size={21} />
    </span>
  );
}

function OptionText({ title, note }: { title: string; note: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="t-title block text-[15px] text-cream">{title}</span>
      <span className="t-body block truncate text-[13px] text-cream-dim">{note}</span>
    </span>
  );
}
