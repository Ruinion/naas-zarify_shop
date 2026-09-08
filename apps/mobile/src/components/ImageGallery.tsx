import { useRef, useState } from 'react';
import { FlatList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { COLORS } from '@/lib/config';
import { PlaceholderImage } from '@/components/PlaceholderImage';

/**
 * Portrait hero aspect (width / height), as in the prototype. Exported so
 * the product-detail skeleton reserves exactly the same height.
 */
export const GALLERY_ASPECT = 0.78;
const DOT_SIZE = 7;

interface ImageGalleryProps {
  images: string[];
}

export function ImageGallery({ images }: ImageGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList<string>>(null);
  // Live window width so paging math survives rotation / foldable resizes;
  // the hero height follows it to keep the portrait aspect.
  const { width } = useWindowDimensions();
  const imageStyle = { width, height: Math.round(width / GALLERY_ASPECT) };

  if (!images || images.length === 0) {
    return <PlaceholderImage style={imageStyle} />;
  }

  if (images.length === 1) {
    return (
      <PlaceholderImage
        uri={images[0]}
        style={imageStyle}
        resizeMode="cover"
      />
    );
  }

  return (
    <View>
      <FlatList
        ref={flatListRef}
        data={images}
        keyExtractor={(_, i) => String(i)}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => {
          const index = Math.round(e.nativeEvent.contentOffset.x / width);
          setActiveIndex(Math.min(Math.max(index, 0), images.length - 1));
        }}
        renderItem={({ item }) => (
          <PlaceholderImage
            uri={item}
            style={imageStyle}
            resizeMode="cover"
          />
        )}
      />
      {/* Page dots overlay the image bottom-left; pointerEvents none so they
          never swallow a swipe. */}
      <View style={styles.dots} pointerEvents="none">
        {images.map((_, i) => (
          <View
            key={i}
            style={[styles.dot, i === activeIndex && styles.dotActive]}
          />
        ))}
      </View>
    </View>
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
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: COLORS.creamDim,
    opacity: 0.7,
  },
  dotActive: {
    backgroundColor: COLORS.white,
    opacity: 1,
  },
});
