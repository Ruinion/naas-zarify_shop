'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';

// ── Types ─────────────────────────────────────────────────────────────────────

interface DateRangePickerProps {
  from: string;          // YYYY-MM-DD | ''
  to: string;            // YYYY-MM-DD | ''
  onChange: (from: string, to: string) => void;
  placeholder?: string;
  selectEndHint?: string;
}

// ── Pure date helpers (no external lib) ───────────────────────────────────────

function toISO(d: Date): string {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

/** DD.MM.YYYY display */
function fmt(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

/** Monday-first offset for the first day of the month (Mon=0 … Sun=6) */
function monthStartOffset(year: number, month: number): number {
  const dow = new Date(year, month, 1).getDay(); // 0=Sun
  return dow === 0 ? 6 : dow - 1;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

// ── Component ─────────────────────────────────────────────────────────────────

export function DateRangePicker({
  from, to, onChange, placeholder = 'Период', selectEndHint,
}: DateRangePickerProps) {
  const now = new Date();
  const todayISO = toISO(now);

  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());

  const wrapRef = useRef<HTMLDivElement>(null);

  // Close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onMouse = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onMouse);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onMouse);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // ── Selection logic ──────────────────────────────────────────────────────────
  const handleDay = (iso: string) => {
    if (iso > todayISO) return;
    if (!from || (from && to)) {
      onChange(iso, '');
    } else if (iso === from) {
      onChange('', '');
    } else if (iso < from) {
      onChange(iso, '');
    } else {
      onChange(from, iso);
      setOpen(false);
    }
  };

  // ── Range highlight (live preview while hovering) ────────────────────────────
  const effectiveEnd = to || (!to && hovered && hovered > from ? hovered : null);
  const isInRange = (iso: string) =>
    !!from && !!effectiveEnd && iso > from && iso < effectiveEnd;

  // ── Calendar grid ────────────────────────────────────────────────────────────
  const offset = monthStartOffset(viewYear, viewMonth);
  const totalDays = daysInMonth(viewYear, viewMonth);
  const cells: Array<string | null> = [
    ...Array(offset).fill(null),
    ...Array.from({ length: totalDays }, (_, i) =>
      toISO(new Date(viewYear, viewMonth, i + 1))
    ),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  // ── Month navigation ─────────────────────────────────────────────────────────
  const atCurrentMonth =
    viewYear === now.getFullYear() && viewMonth === now.getMonth();

  const prevMonth = () => {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (atCurrentMonth) return;
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0); }
    else setViewMonth(m => m + 1);
  };

  // ── Labels ───────────────────────────────────────────────────────────────────
  const monthLabel = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' })
    .format(new Date(viewYear, viewMonth, 1));

  // Jan 1 2024 = Monday — generate 7 short day names starting from Mon
  const dayHeaders = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat('ru-RU', { weekday: 'short' }).format(new Date(2024, 0, 1 + i))
  );

  const triggerLabel = from
    ? to ? `${fmt(from)} – ${fmt(to)}` : `${fmt(from)} – …`
    : '';

  return (
    <div ref={wrapRef} className="relative">

      {/* ── Trigger ─────────────────────────────────────────────────────────── */}
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="inline-flex h-8 min-w-[188px] items-center gap-2 rounded-lg border border-primary/15 bg-surface-deep px-3 text-xs transition-colors hover:border-primary/30 focus:outline-none"
      >
        <CalendarDays className="h-3.5 w-3.5 shrink-0 text-cream/40" />
        <span className={cn('flex-1 text-left tabular-nums', triggerLabel ? 'text-cream/70' : 'text-cream/25')}>
          {triggerLabel || placeholder}
        </span>
        {(from || to) && (
          <X
            className="h-3 w-3 shrink-0 text-cream/30 transition-colors hover:text-cream/70"
            onClick={e => { e.stopPropagation(); onChange('', ''); }}
          />
        )}
      </button>

      {/* ── Popup calendar ──────────────────────────────────────────────────── */}
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-[272px] rounded-xl border border-primary/15 bg-surface p-4 shadow-xl shadow-black/20">

          {/* Month navigation */}
          <div className="mb-3 flex items-center gap-1">
            <button
              type="button"
              onClick={prevMonth}
              className="flex h-6 w-6 items-center justify-center rounded-md text-cream/40 transition-colors hover:bg-primary/10 hover:text-primary"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="flex-1 text-center text-xs font-medium capitalize text-cream/70">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              disabled={atCurrentMonth}
              className="flex h-6 w-6 items-center justify-center rounded-md text-cream/40 transition-colors hover:bg-primary/10 hover:text-primary disabled:cursor-not-allowed disabled:opacity-20"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Day-of-week headers */}
          <div className="mb-1 grid grid-cols-7">
            {dayHeaders.map(label => (
              <div key={label} className="py-0.5 text-center text-[10px] font-medium uppercase tracking-wide text-cream/25">
                {label}
              </div>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7" onMouseLeave={() => setHovered(null)}>
            {cells.map((iso, i) => {
              if (!iso) return <div key={i} className="h-8" />;

              const future = iso > todayISO;
              const isStart = iso === from;
              const isEnd = iso === to;
              const selected = isStart || isEnd;
              const ranged = isInRange(iso);
              const isToday = iso === todayISO;

              // Column index for week-edge rounding (Mon=0 … Sun=6)
              const dow = new Date(iso).getDay();
              const col = dow === 0 ? 6 : dow - 1;

              return (
                <div
                  key={iso}
                  className={cn(
                    'relative flex h-8 items-stretch',
                    ranged && 'bg-primary/10',
                    isStart && to && 'rounded-l-full',
                    isEnd && 'rounded-r-full',
                    ranged && col === 0 && 'rounded-l-full',
                    ranged && col === 6 && 'rounded-r-full',
                  )}
                >
                  <button
                    type="button"
                    disabled={future}
                    onClick={() => handleDay(iso)}
                    onMouseEnter={() => { if (!to) setHovered(iso); }}
                    className={cn(
                      'flex h-8 w-full items-center justify-center rounded-full text-xs transition-colors',
                      future && 'cursor-not-allowed text-cream/15',
                      !future && !selected && 'text-cream/60 hover:bg-primary/15 hover:text-primary',
                      ranged && !selected && 'text-cream/80',
                      selected && 'bg-primary font-semibold text-ink',
                      isToday && !selected && 'font-medium text-primary',
                    )}
                  >
                    {parseInt(iso.split('-')[2], 10)}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Hint shown while only start date is selected */}
          {from && !to && selectEndHint && (
            <p className="mt-2.5 text-center text-[10px] text-cream/30">{selectEndHint}</p>
          )}
        </div>
      )}
    </div>
  );
}
