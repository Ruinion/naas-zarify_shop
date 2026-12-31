'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import { Play } from 'lucide-react';
import type { ProductMediaItem } from '@zarify/shared-types';

/** The gallery in its sortOrder — photos and videos mixed, as the admin arranged them. */
export function sortedMedia(media: ProductMediaItem[] | undefined): ProductMediaItem[] {
  return [...(media ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
}

interface SlideProps {
  item: ProductMediaItem;
  alt: string;
  sizes: string;
  priority?: boolean;
  /** False while the slide is scrolled or switched away: a playing video pauses. */
  active: boolean;
}

/**
 * One gallery slide filling its (relatively positioned) box: a photo, or a
 * video that plays only when the buyer taps play — nothing is downloaded
 * beyond the first frame until then.
 */
export function MediaSlide({ item, alt, sizes, priority, active }: SlideProps) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!active) video.current?.pause();
  }, [active]);

  if (item.type === 'video') {
    return (
      <video
        ref={video}
        // `#t=0.1`: Safari shows no first frame for preload="metadata" at time 0.
        src={`${item.url}#t=0.1`}
        controls
        playsInline
        // Sound on: no muted attribute; playback starts only after the buyer taps play.
        preload="metadata"
        aria-label={alt}
        className="absolute inset-0 h-full w-full bg-black object-contain"
      />
    );
  }
  return <Image src={item.url} alt={alt} fill priority={priority} sizes={sizes} className="object-cover" />;
}

/** A thumbnail: the photo, or the video's first frame under a play badge. */
export function MediaThumb({ item, sizes }: { item: ProductMediaItem; sizes: string }) {
  if (item.type === 'video') {
    return (
      <>
        <video
          src={`${item.url}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          tabIndex={-1}
          aria-hidden
          className="absolute inset-0 h-full w-full bg-black object-cover"
        />
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white">
            <Play className="h-3.5 w-3.5 translate-x-px fill-current" />
          </span>
        </span>
      </>
    );
  }
  return <Image src={item.url} alt="" fill sizes={sizes} className="object-cover" />;
}
