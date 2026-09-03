import { useRef, useState } from 'react';
import { FlatList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { COLORS } from '@/lib/config';
import { PlaceholderImage } from '@/components/PlaceholderImage';

const IMAGE_HEIGHT = 300;

interface ImageGalleryProps {
  images: string[];
}

export function ImageGallery({ images }: ImageGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList<string>>(null);
  // Live window width so paging math survives rotation / foldable resizes.
  const { width } = useWindowDimensions();
  const imageStyle = { width, height: IMAGE_HEIGHT };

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
      <View style={styles.dots}>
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
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.textMuted,
  },
  dotActive: {
    width: 18,
    backgroundColor: COLORS.primary,
  },
});
