import type { ReactNode } from 'react';
import { cn } from '@zarify/ui';
import { IonIcon, type IonIconName } from './IonIcon';

interface EmptyStateProps {
  icon: IonIconName;
  title: string;
  hint?: string;
  /** A gold CTA or a link under the hint. */
  action?: ReactNode;
  className?: string;
}

/** Tab empty state: a 60 px outline glyph over the title and hint. */
export function EmptyState({ icon, title, hint, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-1 flex-col items-center justify-center gap-1.5 px-6 py-10 text-center',
        className,
      )}
    >
      <IonIcon name={icon} size={60} className="text-muted" />
      <p className="t-title mt-1.5 text-base text-cream-dim">{title}</p>
      {hint ? <p className="t-body max-w-xs text-[13px] text-cream-dim">{hint}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
