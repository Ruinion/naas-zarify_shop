'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';
import { IonIcon } from './IonIcon';

interface StackHeaderProps {
  title?: ReactNode;
  /** Where the chevron goes when there is no history to go back to. */
  backHref?: string;
  /** Right-hand actions: 44 px round buttons (share, heart, gear). */
  right?: ReactNode;
  className?: string;
}

/**
 * The app's native stack header for screens outside the tab bar: a chevron-
 * only back button, a centred 18 px title and an actions slot, on the deep
 * surface with no shadow. Phones only — desktop pages carry their own
 * headings.
 */
export function StackHeader({ title, backHref = '/', right, className }: StackHeaderProps) {
  const router = useRouter();
  const { t } = useI18n();

  const goBack = () => {
    if (window.history.length > 1) {
      router.back();
      return;
    }
    router.push(backHref);
  };

  return (
    <header
      data-testid="stack-header"
      className={cn(
        'sticky top-0 z-30 bg-surface-deep pt-[env(safe-area-inset-top)] md:hidden',
        className,
      )}
    >
      <div className="flex h-11 items-center">
        <button
          type="button"
          onClick={goBack}
          aria-label={t('shell.back')}
          className="flex h-11 w-11 shrink-0 items-center justify-center text-primary active:opacity-70"
        >
          <IonIcon name="chevron-back" size={26} className="rtl:-scale-x-100" />
        </button>
        <h1 className="t-title min-w-0 flex-1 truncate text-center text-[18px] text-cream">
          {title}
        </h1>
        <div className="flex h-11 min-w-11 shrink-0 items-center justify-end">{right}</div>
      </div>
    </header>
  );
}

interface HeaderActionProps {
  icon: Parameters<typeof IonIcon>[0]['name'];
  label: string;
  onClick: () => void;
  active?: boolean;
}

/** 44 px round header button with a 24 px glyph. */
export function HeaderAction({ icon, label, onClick, active }: HeaderActionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        'flex h-11 w-11 items-center justify-center rounded-full active:opacity-70',
        active ? 'text-primary' : 'text-cream',
      )}
    >
      <IonIcon name={icon} size={24} />
    </button>
  );
}
