import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  FlatList,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type ViewToken,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  BANNER_AUTOPLAY_MS,
  BANNER_DESKTOP_SIZE,
  BANNER_MOBILE_SIZE,
  type HomeBanner,
} from '@zarify/shared-types';
import { bannersApi } from '@/lib/api';
import { bannerTarget, openBannerTarget } from '@/lib/bannerLink';
import { COLORS } from '@/lib/config';
import type { AppLanguage } from '@/lib/language';
import { queryKeys } from '@/lib/queryKeys';
import { PlaceholderImage } from '@/components/PlaceholderImage';

// Lines up with the search pill above it.
const SIDE_PADDING = 14;
const FRAME_RADIUS = 14;
const DOT_SIZE = 6;
const VIEWABILITY = { itemVisiblePercentThreshold: 60 };
const STALE_MS = 5 * 60 * 1000;

/**
 * The Home tab's banner carousel (shared-types/banner.ts). Renders nothing
 * when no banner is live for the app language.
 */
export function HomeBanners({ language }: { language: AppLanguage }) {
  const { data } = useQuery({
    queryKey: queryKeys.catalog.banners(language),
    queryFn: bannersApi.list,
    staleTime: STALE_MS,
  });
  if (!data || data.length === 0) return null;
  // A new set starts again from the first banner.
  return <BannerCarousel key={data.map((b) => b.id).join()} banners={data} />;
}

function BannerCarousel({ banners }: { banners: HomeBanner[] }) {
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  const list = useRef<FlatList<HomeBanner>>(null);
  const [index, setIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [focused, setFocused] = useState(true);
  // Reduce Motion or a screen reader: nothing moves on its own.
  const [still, setStill] = useState(false);
  const count = banners.length;

  // The phone pictures fill a 2:1 frame; a banner without one shows its wide
  // picture whole (letterboxed). When none has one, the frame is wide itself.
  const wideFrame = banners.every((b) => !b.mobileImageUrl);
  const shape = wideFrame ? BANNER_DESKTOP_SIZE : BANNER_MOBILE_SIZE;
  const width = windowWidth - SIDE_PADDING * 2;
  const height = Math.round((width * shape.height) / shape.width);

  // The page from what is on screen, not from contentOffset (see ImageGallery).
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const i = viewableItems[0]?.index;
    if (typeof i === 'number') setIndex(i);
  }).current;

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  useEffect(() => {
    let active = true;
    const check = async () => {
      const [reduceMotion, screenReader] = await Promise.all([
        AccessibilityInfo.isReduceMotionEnabled(),
        AccessibilityInfo.isScreenReaderEnabled(),
      ]);
      if (active) setStill(reduceMotion || screenReader);
    };
    void check();
    const subscriptions = [
      AccessibilityInfo.addEventListener('reduceMotionChanged', () => void check()),
      AccessibilityInfo.addEventListener('screenReaderChanged', () => void check()),
    ];
    return () => {
      active = false;
      subscriptions.forEach((s) => s.remove());
    };
  }, []);

  // One step every BANNER_AUTOPLAY_MS, restarted by every move (a swipe too);
  // held while a finger is on it and while another screen covers Home.
  useEffect(() => {
    if (count < 2 || dragging || !focused || still) return;
    const timer = setTimeout(() => {
      list.current?.scrollToIndex({ index: (index + 1) % count, animated: true });
    }, BANNER_AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [count, index, dragging, focused, still]);

  const label = (i: number) => t('home.bannerOf', { n: i + 1, total: count });

  return (
    <View style={styles.wrap} accessibilityLabel={t('home.bannersLabel')}>
      <View style={[styles.frame, { width, height }]}>
        <FlatList
          ref={list}
          data={banners}
          extraData={index}
          keyExtractor={(b) => b.id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          viewabilityConfig={VIEWABILITY}
          onViewableItemsChanged={onViewableItemsChanged}
          onScrollBeginDrag={() => setDragging(true)}
          // Either may be the last event of a swipe, depending on the platform.
          onScrollEndDrag={() => setDragging(false)}
          onMomentumScrollEnd={() => setDragging(false)}
          renderItem={({ item, index: i }) => (
            <BannerSlide
              banner={item}
              width={width}
              height={height}
              cover={wideFrame || Boolean(item.mobileImageUrl)}
              label={item.title || label(i)}
            />
          )}
        />
      </View>
      {count > 1 ? (
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {banners.map((b, i) => (
            <View key={b.id} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

interface SlideProps {
  banner: HomeBanner;
  width: number;
  height: number;
  /** Fill the frame; otherwise the whole picture is shown. */
  cover: boolean;
  label: string;
}

function BannerSlide({ banner, width, height, cover, label }: SlideProps) {
  const target = bannerTarget(banner.linkUrl);
  const picture = (
    <PlaceholderImage
      uri={banner.mobileImageUrl ?? banner.imageUrl}
      style={{ width, height }}
      resizeMode={cover ? 'cover' : 'contain'}
    />
  );
  if (!target) {
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={label}>
        {picture}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => openBannerTarget(target)}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {picture}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: SIDE_PADDING, paddingTop: 6, paddingBottom: 4 },
  frame: {
    borderRadius: FRAME_RADIUS,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceElevated,
  },
  pressed: { opacity: 0.85 },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingTop: 8,
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: COLORS.borderStrong,
  },
  dotActive: {
    width: DOT_SIZE * 2.5,
    backgroundColor: COLORS.primary,
  },
});
