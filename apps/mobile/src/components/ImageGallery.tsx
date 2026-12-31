import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  FlatList,
  StyleSheet,
  View,
  useWindowDimensions,
  type ViewToken,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { COLORS } from '@/lib/config';
import { PlaceholderImage } from '@/components/PlaceholderImage';
import type { ProductMedia } from '@/types';

/**
 * Portrait hero aspect (width / height), as in the prototype. Exported so
 * the product-detail skeleton reserves exactly the same height.
 */
export const GALLERY_ASPECT = 0.78;
const DOT_SIZE = 7;
const DOT_ACTIVE_WIDTH = 16;
const VIEWABILITY = { itemVisiblePercentThreshold: 60 };

interface ImageGalleryProps {
  /** Photos and videos in gallery order (lib/gallery.ts `galleryMedia`). */
  media: ProductMedia[];
}

export function ImageGallery({ media }: ImageGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  // Live window width so paging math survives rotation / foldable resizes;
  // the hero height follows it to keep the portrait aspect.
  const { width } = useWindowDimensions();
  const slideStyle = { width, height: Math.round(width / GALLERY_ASPECT) };

  // The page from what is on screen rather than from contentOffset, which a
  // right-to-left FlatList reports from the other end on some platforms.
  // FlatList wants this callback to keep one identity.
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const index = viewableItems[0]?.index;
    if (typeof index === 'number') setActiveIndex(index);
  }).current;

  if (!media || media.length === 0) {
    return <PlaceholderImage style={slideStyle} />;
  }

  if (media.length === 1) {
    return <GallerySlide item={media[0]} style={slideStyle} active />;
  }

  return (
    <View>
      <FlatList
        data={media}
        extraData={activeIndex}
        keyExtractor={(item, i) => `${i}-${item.url}`}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        viewabilityConfig={VIEWABILITY}
        onViewableItemsChanged={onViewableItemsChanged}
        renderItem={({ item, index }) => (
          <GallerySlide item={item} style={slideStyle} active={index === activeIndex} />
        )}
      />
      {/* Page dots overlay the image bottom-left; pointerEvents none so they
          never swallow a swipe. Over a video they sit above its controls. */}
      <View
        style={[styles.dots, media[activeIndex]?.type === 'video' && styles.dotsOverVideo]}
        pointerEvents="none"
      >
        {media.map((_, i) => (
          <GalleryDot key={i} active={i === activeIndex} />
        ))}
      </View>
    </View>
  );
}

/** Page indicator that widens onto the active slide; skips motion when reduced. */
function GalleryDot({ active }: { active: boolean }) {
  const width = useRef(new Animated.Value(active ? DOT_ACTIVE_WIDTH : DOT_SIZE)).current;

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        width.setValue(active ? DOT_ACTIVE_WIDTH : DOT_SIZE);
        return;
      }
      Animated.timing(width, {
        toValue: active ? DOT_ACTIVE_WIDTH : DOT_SIZE,
        duration: 180,
        useNativeDriver: false,
      }).start();
    });
    return () => {
      cancelled = true;
    };
  }, [active, width]);

  return (
    <Animated.View
      style={[styles.dot, { width }, active ? styles.dotActive : null]}
    />
  );
}

interface SlideProps {
  item: ProductMedia;
  style: { width: number; height: number };
  /** Only the slide on screen gets a video player; swiping away releases it. */
  active: boolean;
}

function GallerySlide({ item, style, active }: SlideProps) {
  if (item.type === 'photo') return <PlaceholderImage uri={item.url} style={style} resizeMode="cover" />;
  if (!active) {
    return (
      <View style={[style, styles.videoIdle]}>
        <Ionicons name="play-circle" size={56} color={COLORS.cream} />
      </View>
    );
  }
  return <GalleryVideo uri={item.url} style={style} />;
}

/**
 * A product video with the platform's own controls. Nothing plays until the
 * buyer taps play; it pauses when another screen covers this one.
 */
function GalleryVideo({ uri, style }: { uri: string; style: SlideProps['style'] }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    // Buyer-tapped play must have sound (iOS silent switch still applies).
    p.muted = false;
    p.volume = 1;
    p.audioMixingMode = 'doNotMix';
  });

  // On blur. Unmounting (swiping away, leaving) releases the player itself, so
  // this cleanup can meet an already released one — hence the try.
  useFocusEffect(
    useCallback(() => () => {
      try {
        player.pause();
      } catch {
        // released: nothing is playing
      }
    }, [player]),
  );

  return (
    <VideoView
      player={player}
      style={[style, styles.video]}
      contentFit="contain"
      nativeControls
      fullscreenOptions={{ enable: true }}
      allowsPictureInPicture={false}
    />
  );
}

const styles = StyleSheet.create({
  dots: {
    position: 'absolute',
    bottom: 12,
    left: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  // Native controls take the bottom ~56pt of a video.
  dotsOverVideo: {
    bottom: undefined,
    top: 12,
  },
  dot: {
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: COLORS.creamDim,
    opacity: 0.7,
  },
  dotActive: {
    backgroundColor: COLORS.white,
    opacity: 1,
  },
  video: {
    backgroundColor: COLORS.surfaceDeep,
  },
  videoIdle: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceDeep,
  },
});
