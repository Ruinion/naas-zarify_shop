import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { authApi } from '@/lib/api';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { getUserErrorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/queryKeys';

interface AvatarEditorProps {
  avatarUrl: string | null | undefined;
  /** Letter shown when there is no photo. */
  initial: string;
  size?: number;
  /** When false the disc is display-only (Profile tab). */
  editable?: boolean;
}

/**
 * Gold disc with the profile picture or a letter. On the Edit Profile screen
 * a tap opens Change / Remove; the Profile tab only shows the result.
 */
export function AvatarEditor({
  avatarUrl,
  initial,
  size = 80,
  editable = false,
}: AvatarEditorProps) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [busyLocal, setBusyLocal] = useState(false);

  const invalidate = () => qc.invalidateQueries({ queryKey: queryKeys.me() });

  const upload = useMutation({
    mutationFn: (uri: string) => authApi.setAvatar(uri),
    onSuccess: () => {
      invalidate();
      Alert.alert(t('profile.savedTitle'), t('profile.avatarUpdated'));
    },
    onError: (error) =>
      Alert.alert(t('common.errorTitle'), getUserErrorMessage(error, t('profile.avatarError'))),
  });

  const remove = useMutation({
    mutationFn: () => authApi.removeAvatar(),
    onSuccess: () => {
      invalidate();
      Alert.alert(t('profile.savedTitle'), t('profile.avatarRemoved'));
    },
    onError: (error) =>
      Alert.alert(t('common.errorTitle'), getUserErrorMessage(error, t('profile.avatarError'))),
  });

  const busy = busyLocal || upload.isPending || remove.isPending;

  const pickFromLibrary = async () => {
    setBusyLocal(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(t('common.errorTitle'), t('profile.photoPermission'));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled || !result.assets[0]?.uri) return;
      await upload.mutateAsync(result.assets[0].uri);
    } finally {
      setBusyLocal(false);
    }
  };

  const openMenu = () => {
    if (!editable || busy) return;
    const buttons: Array<{
      text: string;
      style?: 'cancel' | 'destructive' | 'default';
      onPress?: () => void;
    }> = [
      { text: t('profile.changePhoto'), onPress: () => void pickFromLibrary() },
    ];
    if (avatarUrl) {
      buttons.push({
        text: t('profile.removePhoto'),
        style: 'destructive',
        onPress: () => remove.mutate(),
      });
    }
    buttons.push({ text: t('common.cancel'), style: 'cancel' });
    Alert.alert(t('profile.changePhoto'), undefined, buttons);
  };

  const radius = size / 2;
  const fontSize = Math.round(size * 0.4);

  return (
    <Pressable
      onPress={openMenu}
      disabled={!editable || busy}
      accessibilityRole={editable ? 'button' : 'image'}
      accessibilityLabel={editable ? t('profile.changePhoto') : t('profile.title')}
      style={({ pressed }) => [styles.hit, editable && pressed && styles.pressed]}
    >
      <View style={[styles.disc, { width: size, height: size, borderRadius: radius }]}>
        {avatarUrl ? (
          <Image
            source={{ uri: avatarUrl }}
            style={{ width: size, height: size, borderRadius: radius }}
            accessibilityIgnoresInvertColors
          />
        ) : (
          <Text style={[styles.letterText, { fontSize }]}>{initial}</Text>
        )}
      </View>
      {editable ? (
        <View style={styles.badge} pointerEvents="none">
          {busy ? (
            <ActivityIndicator color={COLORS.ink} size="small" />
          ) : (
            <Ionicons name="camera" size={14} color={COLORS.ink} />
          )}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { alignItems: 'center', justifyContent: 'center' },
  disc: {
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  letterText: { fontFamily: FONTS.serifBold, color: COLORS.ink },
  badge: {
    position: 'absolute',
    end: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary,
    borderWidth: 2,
    borderColor: COLORS.surfaceDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
});
