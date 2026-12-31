'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import {
  BANNER_AUTOPLAY_MS,
  BANNER_DESKTOP_SIZE,
  BANNER_MOBILE_SIZE,
  bannerLinkHref,
  parseBannerLink,
  type HomeBanner,
} from '@zarify/shared-types';
import { bannersApi } from '@/lib/api';
import { interpolate } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type Variant = 'desktop' | 'phone';

// Whether the last visit had banners: if so, the frame is reserved on first
// paint instead of the catalog jumping down when they arrive.
const HAD_BANNERS_KEY = 'zarify-home-banners';

const ratio = (size: { width: number; height: number }) => `${size.width} / ${size.height}`;

/**
 * The home screen's banner carousel (shared-types/banner.ts): the wide
 * pictures on desktop, the phone pictures in the phone shell. Renders nothing
 * when no banner is live for the storefront language.
 */
export function HomeBanners({ variant }: { variant: Variant }) {
  const { locale } = useI18n();
  const [banners, setBanners] = useState<HomeBanner[] | null>(null);
  const [reserve, setReserve] = useState(false);

  useEffect(() => {
    try {
      setReserve(localStorage.getItem(HAD_BANNERS_KEY) === '1');
    } catch {
      // Storage blocked: no reserved frame, the carousel just appears.
    }
  }, []);

  // Each language has its own banners; the API picks them by Accept-Language.
  useEffect(() => {
    let active = true;
    bannersApi
      .list()
      .then((list) => {
        if (!active) return;
        setBanners(list);
        try {
          localStorage.setItem(HAD_BANNERS_KEY, list.length > 0 ? '1' : '0');
        } catch {
          // See above.
        }
      })
      .catch(() => active && setBanners([]));
    return () => {
      active = false;
    };
  }, [locale]);

  if (banners === null && !reserve) return null;
  if (banners !== null && banners.length === 0) return null;

  return (
    <Frame variant={variant}>
      {banners ? (
        <Carousel key={banners.map((b) => b.id).join()} banners={banners} variant={variant} />
      ) : (
        <div
          className={cn('w-full animate-pulse bg-surface-elevated', variant === 'desktop' ? 'rounded-2xl' : 'rounded-[14px]')}
          style={{ aspectRatio: ratio(variant === 'desktop' ? BANNER_DESKTOP_SIZE : BANNER_MOBILE_SIZE) }}
        />
      )}
    </Frame>
  );
}

/** Lines the carousel up with the catalog below it (desktop) or the search pill (phone). */
function Frame({ variant, children }: { variant: Variant; children: ReactNode }) {
  return variant === 'desktop' ? (
    <div className="mx-auto w-full max-w-[95rem] px-4 pt-6 sm:px-6 lg:px-8">{children}</div>
  ) : (
    <div className="px-3.5 pb-1 pt-1.5">{children}</div>
  );
}

function Carousel({ banners, variant }: { banners: HomeBanner[]; variant: Variant }) {
  const { t } = useI18n();
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touching, setTouching] = useState(false);
  const [visible, setVisible] = useState(true);
  const [stopped, setStopped] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const count = banners.length;

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  // In a right-to-left session the track scrolls into negative offsets, so the
  // index is read from the magnitude and the target negated.
  const syncIndex = useCallback(() => {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    setIndex(Math.min(count - 1, Math.round(Math.abs(el.scrollLeft) / el.clientWidth)));
  }, [count]);

  // Off screen (scrolled away, or hidden while the phone Home searches) the
  // carousel holds still; back on screen it re-reads where the track is, as
  // a hidden track may come back scrolled to the start.
  useEffect(() => {
    const el = track.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (entry.isIntersecting) syncIndex();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [syncIndex]);

  const go = useCallback(
    (to: number) => {
      const el = track.current;
      if (!el || el.clientWidth === 0) return;
      const target = (to + count) % count;
      const sign = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
      el.scrollTo({ left: sign * target * el.clientWidth, behavior: reducedMotion ? 'auto' : 'smooth' });
    },
    [count, reducedMotion],
  );

  // One step every BANNER_AUTOPLAY_MS, restarted by every move (a swipe too),
  // held while the pointer, a finger or keyboard focus is on the carousel, and
  // stopped for good by the pause button (WCAG 2.2.2).
  const autoplay = count > 1 && !reducedMotion;
  const paused = !autoplay || stopped || hovered || focused || touching || !visible;
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => go(index + 1), BANNER_AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [index, paused, go]);

  const isDesktop = variant === 'desktop';
  // Phones show the phone pictures; a banner without one shows its wide
  // picture whole (letterboxed) rather than with its sides cut off. When no
  // banner has a phone picture, the frame itself takes the wide shape.
  const wideFrame = isDesktop || banners.every((b) => !b.mobileImageUrl);
  const label = (i: number) => interpolate(t('shell.bannerOf'), { n: i + 1, total: count });

  const pauseButton = autoplay ? (
    <button
      type="button"
      onClick={() => setStopped((s) => !s)}
      aria-label={stopped ? t('shell.bannerPlay') : t('shell.bannerPause')}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full',
        isDesktop
          ? 'absolute bottom-2 end-3 h-7 w-7 bg-surface-deep/60 text-cream/90 backdrop-blur-sm hover:bg-surface-deep/80'
          : 'h-6 w-6 text-cream-dim',
      )}
    >
      {stopped ? <Play className="h-3.5 w-3.5" aria-hidden /> : <Pause className="h-3.5 w-3.5" aria-hidden />}
    </button>
  ) : null;

  const dots =
    count > 1
      ? banners.map((banner, i) => (
          <button
            key={banner.id}
            type="button"
            onClick={() => go(i)}
            aria-label={label(i)}
            aria-current={i === index ? 'true' : undefined}
            className="flex h-6 items-center px-0.5"
          >
            <span
              className={cn(
                'h-1.5 rounded-full transition-all',
                isDesktop
                  ? cn('shadow-sm', i === index ? 'w-5 bg-white' : 'w-1.5 bg-white/55')
                  : i === index ? 'w-4 bg-primary' : 'w-1.5 bg-border-strong',
              )}
            />
          </button>
        ))
      : null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t('shell.bannersLabel')}
      className="group relative"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      // Keyboard focus only: a clicked arrow keeps focus in Chrome, which
      // would otherwise hold the carousel until the next click elsewhere.
      onFocus={(e) => {
        if ((e.target as HTMLElement).matches(':focus-visible')) setFocused(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
      onTouchStart={() => setTouching(true)}
      onTouchEnd={() => setTouching(false)}
      onTouchCancel={() => setTouching(false)}
    >
      <div
        ref={track}
        onScroll={syncIndex}
        data-testid="home-banners"
        className={cn(
          'no-scrollbar flex w-full snap-x snap-mandatory overflow-x-auto bg-surface-elevated',
          isDesktop ? 'rounded-2xl' : 'rounded-[14px]',
        )}
        style={{ aspectRatio: ratio(wideFrame ? BANNER_DESKTOP_SIZE : BANNER_MOBILE_SIZE) }}
      >
        {banners.map((banner, i) => {
          const phonePicture = !isDesktop && banner.mobileImageUrl;
          return (
            <div
              key={banner.id}
              role="group"
              aria-roledescription="slide"
              aria-label={label(i)}
              className="relative h-full w-full shrink-0 snap-start"
            >
              <BannerLink linkUrl={banner.linkUrl} label={banner.title || label(i)} focusable={i === index}>
                <Image
                  src={phonePicture || banner.imageUrl}
                  alt={banner.title ?? ''}
                  fill
                  sizes={isDesktop ? '(min-width: 1520px) 1456px, 100vw' : '100vw'}
                  priority={i === 0}
                  className={phonePicture || wideFrame ? 'object-cover' : 'object-contain'}
                />
              </BannerLink>
            </div>
          );
        })}
      </div>

      {isDesktop ? (
        <>
          {count > 1 ? (
            <>
              <ArrowButton side="start" label={t('shell.bannerPrev')} onClick={() => go(index - 1)} />
              <ArrowButton side="end" label={t('shell.bannerNext')} onClick={() => go(index + 1)} />
              <div className="absolute inset-x-0 bottom-1.5 flex justify-center gap-1">{dots}</div>
            </>
          ) : null}
          {pauseButton}
        </>
      ) : count > 1 ? (
        <div className="flex items-center justify-center gap-1 pt-1">
          {dots}
          {pauseButton}
        </div>
      ) : null}
    </section>
  );
}

/** A store link opens in the store; an outside address in a new tab; no link, no link. */
function BannerLink({
  linkUrl, label, focusable, children,
}: { linkUrl: string | null; label: string; focusable: boolean; children: ReactNode }) {
  const link = linkUrl ? parseBannerLink(linkUrl) : null;
  const className = 'relative block h-full w-full';
  // Only the banner on screen takes Tab; the dots and arrows reach the others.
  const tabIndex = focusable ? undefined : -1;

  if (!link) return <div className={className}>{children}</div>;
  if (link.kind === 'url') {
    return (
      <a href={link.url} target="_blank" rel="noopener noreferrer" aria-label={label} tabIndex={tabIndex} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={bannerLinkHref(link)} aria-label={label} tabIndex={tabIndex} className={className}>
      {children}
    </Link>
  );
}

function ArrowButton({ side, label, onClick }: { side: 'start' | 'end'; label: string; onClick: () => void }) {
  const Icon = side === 'start' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        'absolute top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full',
        'bg-surface-deep/70 text-cream shadow-md backdrop-blur-sm transition-opacity',
        'opacity-0 hover:bg-surface-deep/85 focus-visible:opacity-100 group-hover:opacity-100',
        side === 'start' ? 'start-3' : 'end-3',
      )}
    >
      <Icon className="h-5 w-5 rtl:-scale-x-100" aria-hidden />
    </button>
  );
}
