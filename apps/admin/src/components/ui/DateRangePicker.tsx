'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarOutlined, CloseOutlined, LeftOutlined, RightOutlined } from '@ant-design/icons';
import { intlLocale, useAdminI18n } from '@/lib/i18n';

// ── Types ──────────────────────────────────────────────────────────────────────

interface DateRangePickerProps {
  from: string;           // YYYY-MM-DD | ''
  to: string;             // YYYY-MM-DD | ''
  onChange: (from: string, to: string) => void;
  placeholder?: string;
  size?: 'small' | 'middle';
}

// ── Pure date helpers ──────────────────────────────────────────────────────────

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

/** Monday-first offset for the first day of the month */
function monthStartOffset(year: number, month: number): number {
  const dow = new Date(year, month, 1).getDay();
  return dow === 0 ? 6 : dow - 1;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

// ── Shared styles ──────────────────────────────────────────────────────────────

const NAV_BTN: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  width: 24, height: 24, borderRadius: 6,
  border: 'none', background: 'transparent',
  cursor: 'pointer', color: 'var(--text-tertiary)',
};

// ── Component ──────────────────────────────────────────────────────────────────

export function DateRangePicker({
  from, to, onChange, placeholder, size = 'small',
}: DateRangePickerProps) {
  const { t, locale } = useAdminI18n();
  const resolvedPlaceholder = placeholder ?? t('common.datePeriod');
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

  // ── Range highlight (live hover preview) ────────────────────────────────────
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
  const dateLocale = intlLocale(locale);
  const monthLabel = new Intl.DateTimeFormat(dateLocale, { month: 'long', year: 'numeric' })
    .format(new Date(viewYear, viewMonth, 1));

  const dayHeaders = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(dateLocale, { weekday: 'short' }).format(new Date(2024, 0, 1 + i))
  );

  const triggerLabel = from
    ? to ? `${fmt(from)} – ${fmt(to)}` : `${fmt(from)} – …`
    : '';

  const triggerH = size === 'small' ? 24 : 32;

  return (
    <div ref={wrapRef} style={{ position: 'relative', display: 'inline-block' }}>

      {/* ── Trigger button ──────────────────────────────────────────────────── */}
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          height: triggerH, minWidth: 196, padding: '0 10px',
          borderRadius: 6, border: '1px solid var(--border-light)',
          background: 'transparent', cursor: 'pointer',
          fontSize: 12, fontFamily: 'inherit',
          color: triggerLabel ? 'var(--text-primary)' : 'var(--text-tertiary)',
          transition: 'border-color 0.2s',
          outline: 'none',
        }}
        onMouseEnter={e => (e.currentTarget.style.borderColor = '#1677ff')}
        onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border-light)')}
      >
        <CalendarOutlined style={{ fontSize: 12, color: 'var(--text-tertiary)', flexShrink: 0 }} />
        <span style={{ flex: 1, textAlign: 'start', fontVariantNumeric: 'tabular-nums' }}>
          {triggerLabel || resolvedPlaceholder}
        </span>
        {(from || to) && (
          <CloseOutlined
            style={{ fontSize: 9, color: 'var(--text-tertiary)', flexShrink: 0 }}
            onClick={e => { e.stopPropagation(); onChange('', ''); }}
          />
        )}
      </button>

      {/* ── Popup calendar ──────────────────────────────────────────────────── */}
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', insetInlineStart: 0, zIndex: 1050,
          width: 272, borderRadius: 12,
          border: '1px solid var(--border-light)',
          background: 'var(--bg-card)',
          padding: 16,
          boxShadow: '0 8px 32px rgba(0,0,0,0.22)',
        }}>

          {/* Month navigation */}
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
            <button type="button" onClick={prevMonth} style={NAV_BTN}>
              <LeftOutlined className="rtl-mirror" style={{ fontSize: 11 }} />
            </button>
            <span style={{
              flex: 1, textAlign: 'center', fontSize: 12, fontWeight: 500,
              color: 'var(--text-secondary)', textTransform: 'capitalize',
            }}>
              {monthLabel}
            </span>
            <button
              type="button" onClick={nextMonth} disabled={atCurrentMonth}
              style={{ ...NAV_BTN, opacity: atCurrentMonth ? 0.2 : 1, cursor: atCurrentMonth ? 'not-allowed' : 'pointer' }}
            >
              <RightOutlined className="rtl-mirror" style={{ fontSize: 11 }} />
            </button>
          </div>

          {/* Day-of-week headers */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', marginBottom: 4 }}>
            {dayHeaders.map(d => (
              <div key={d} style={{
                textAlign: 'center', fontSize: 10, fontWeight: 500,
                textTransform: 'uppercase', letterSpacing: '0.05em',
                color: 'var(--text-tertiary)', padding: '2px 0',
              }}>
                {d}
              </div>
            ))}
          </div>

          {/* Day grid */}
          <div
            style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}
            onMouseLeave={() => setHovered(null)}
          >
            {cells.map((iso, i) => {
              if (!iso) return <div key={i} style={{ height: 32 }} />;

              const future = iso > todayISO;
              const isStart = iso === from;
              const isEnd = iso === to;
              const selected = isStart || isEnd;
              const ranged = isInRange(iso);
              const isToday = iso === todayISO;

              const dow = new Date(iso).getDay();
              const col = dow === 0 ? 6 : dow - 1;

              const rangeEdge =
                (isStart && to) ? 'left' :
                isEnd ? 'right' :
                (ranged && col === 0) ? 'left' :
                (ranged && col === 6) ? 'right' : null;

              return (
                <div
                  key={iso}
                  style={{
                    position: 'relative', display: 'flex', alignItems: 'stretch', height: 32,
                    background: ranged ? 'rgba(22,119,255,0.08)' : undefined,
                    borderRadius:
                      rangeEdge === 'left' ? '50% 0 0 50%' :
                      rangeEdge === 'right' ? '0 50% 50% 0' :
                      undefined,
                  }}
                >
                  <button
                    type="button"
                    disabled={future}
                    onClick={() => handleDay(iso)}
                    onMouseEnter={() => { if (!to) setHovered(iso); }}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      width: '100%', height: 32, borderRadius: '50%',
                      border: 'none', fontFamily: 'inherit',
                      cursor: future ? 'not-allowed' : 'pointer',
                      fontSize: 12,
                      fontWeight: selected ? 600 : isToday ? 500 : 400,
                      background: selected ? '#1677ff' : 'transparent',
                      color: selected
                        ? '#fff'
                        : future
                        ? 'var(--text-tertiary)'
                        : isToday
                        ? '#1677ff'
                        : ranged
                        ? 'var(--text-primary)'
                        : 'var(--text-secondary)',
                      opacity: future ? 0.3 : 1,
                      transition: 'background 0.15s, color 0.15s',
                    }}
                  >
                    {parseInt(iso.split('-')[2], 10)}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Hint: waiting for end date */}
          {from && !to && (
            <p style={{
              marginTop: 10, textAlign: 'center',
              fontSize: 10, color: 'var(--text-tertiary)',
            }}>
              {t('common.pickEndDate')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
