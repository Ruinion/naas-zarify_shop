import React, { useState } from 'react';
import {
  View,
  Image,
  Text,
  StyleSheet,
  StyleProp,
  ViewStyle,
  ImageResizeMode,
} from 'react-native';
import { COLORS, FONTS } from '@/lib/config';

interface PlaceholderImageProps {
  /** Remote image URI. Shows placeholder when undefined, null, or on load error. */
  uri?: string | null;
  style?: StyleProp<ViewStyle>;
  resizeMode?: ImageResizeMode;
  /** Single character or short emoji shown in the center. Default: ◈ */
  icon?: string;
}

/**
 * Smart image wrapper that renders a branded placeholder when no URI is
 * provided or when the remote image fails to load.
 *
 * Usage:
 *   <PlaceholderImage uri={product.images?.[0]} style={styles.cardImage} />
 */
export function PlaceholderImage({
  uri,
  style,
  resizeMode = 'cover',
  icon = '◈',
}: PlaceholderImageProps) {
  const [hasError, setHasError] = useState(false);

  if (uri && !hasError) {
    return (
      <Image
        source={{ uri }}
        style={style as any}
        resizeMode={resizeMode}
        onError={() => setHasError(true)}
      />
    );
  }

  return (
    <View style={[styles.placeholder, style]}>
      {/* Corner bracket ornaments */}
      <View style={[styles.corner, styles.cornerTL]} />
      <View style={[styles.corner, styles.cornerTR]} />
      <View style={[styles.corner, styles.cornerBL]} />
      <View style={[styles.corner, styles.cornerBR]} />
      {/* Center icon */}
      <Text style={styles.icon}>{icon}</Text>
      {/* Brand mark */}
      <Text style={styles.brand} numberOfLines={1} adjustsFontSizeToFit>NAAS-ZARIFY</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: COLORS.surfaceElevated,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  corner: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderColor: COLORS.primary,
    borderWidth: 1.5,
  },
  cornerTL: { top: 8, left: 8, borderRightWidth: 0, borderBottomWidth: 0 },
  cornerTR: { top: 8, right: 8, borderLeftWidth: 0, borderBottomWidth: 0 },
  cornerBL: { bottom: 8, left: 8, borderRightWidth: 0, borderTopWidth: 0 },
  cornerBR: { bottom: 8, right: 8, borderLeftWidth: 0, borderTopWidth: 0 },
  icon: {
    fontSize: 26,
    color: COLORS.primary,
    opacity: 0.8,
  },
  brand: {
    fontSize: 7,
    fontFamily: FONTS.serifMedium,
    color: COLORS.primary,
    letterSpacing: 3,
    marginTop: 8,
    maxWidth: '86%',
    opacity: 0.5,
  },
});
