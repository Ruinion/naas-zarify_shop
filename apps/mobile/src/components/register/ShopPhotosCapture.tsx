import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { SHOP_PHOTOS_MAX, SHOP_PHOTOS_MIN } from '@zarify/shared-types';
import { COLORS, FONTS, RADIUS } from '@/lib/config';

interface ShopPhotosCaptureProps {
  uris: string[];
  onChange: (uris: string[]) => void;
  error?: string;
}

/**
 * Camera-only shop photos for sign-up / resubmit (gallery is intentionally
 * blocked — product policy requires a live capture of the shop).
 */
export function ShopPhotosCapture({ uris, onChange, error }: ShopPhotosCaptureProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  const takePhoto = async () => {
    if (uris.length >= SHOP_PHOTOS_MAX || busy) return;
    setBusy(true);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(t('common.errorTitle'), t('auth.shopPhotosCameraPermission'));
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
        allowsEditing: false,
        cameraType: ImagePicker.CameraType.back,
      });
      if (result.canceled || !result.assets[0]?.uri) return;
      onChange([...uris, result.assets[0].uri]);
    } finally {
      setBusy(false);
    }
  };

  const removeAt = (index: number) => {
    onChange(uris.filter((_, i) => i !== index));
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{t('auth.shopPhotosTitle')}</Text>
      <Text style={styles.hint}>
        {t('auth.shopPhotosHint', { min: SHOP_PHOTOS_MIN, max: SHOP_PHOTOS_MAX })}
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.grid}>
        {uris.map((uri, index) => (
          <View key={`${uri}-${index}`} style={styles.thumbWrap}>
            <Image source={{ uri }} style={styles.thumb} accessibilityIgnoresInvertColors />
            <TouchableOpacity
              style={styles.remove}
              onPress={() => removeAt(index)}
              accessibilityRole="button"
              accessibilityLabel={t('auth.shopPhotosRemove')}
            >
              <Ionicons name="close" size={16} color={COLORS.ink} />
            </TouchableOpacity>
          </View>
        ))}

        {uris.length < SHOP_PHOTOS_MAX ? (
          <TouchableOpacity
            style={[styles.add, busy && styles.addDisabled]}
            onPress={() => void takePhoto()}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={t('auth.shopPhotosAdd')}
          >
            {busy ? (
              <ActivityIndicator color={COLORS.primary} />
            ) : (
              <>
                <Ionicons name="camera-outline" size={28} color={COLORS.primary} />
                <Text style={styles.addText} numberOfLines={2}>
                  {t('auth.shopPhotosAdd')}
                </Text>
              </>
            )}
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const THUMB = 96;

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  title: {
    fontSize: 11,
    fontFamily: FONTS.serif,
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  hint: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
  },
  error: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.error },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  thumbWrap: {
    width: THUMB,
    height: THUMB,
    borderRadius: RADIUS.input,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  thumb: { width: '100%', height: '100%' },
  remove: {
    position: 'absolute',
    top: 4,
    end: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: {
    width: THUMB,
    height: THUMB,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderStyle: 'dashed',
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: 8,
  },
  addDisabled: { opacity: 0.6 },
  addText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: FONTS.serifBold,
    color: COLORS.primaryLight,
    textAlign: 'center',
    alignSelf: 'stretch',
  },
});
