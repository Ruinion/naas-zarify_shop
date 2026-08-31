import { View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { authApi } from '@/lib/api';
import { performLogout } from '@/lib/session';
import { COLORS, FONTS } from '@/lib/config';

type IoniconName = keyof typeof Ionicons.glyphMap;

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { data: user, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: authApi.me,
    retry: false,
  });

  const handleLogout = () => {
    Alert.alert(t('auth.logout'), t('profile.logoutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('auth.logout'),
        style: 'destructive',
        onPress: () => {
          // performLogout revokes the refresh token, clears tokens/stores/cache
          // and routes to the login screen.
          performLogout().catch(() => {
            Alert.alert(t('common.errorTitle'), t('profile.logoutError'));
          });
        },
      },
    ]);
  };

  const displayName = user?.fullName ?? user?.companyName ?? user?.email ?? t('profile.guest');
  const initial = displayName.charAt(0).toUpperCase() || '?';

  return (
    <View style={styles.container}>
      <View style={styles.avatarWrap}>
        {isLoading ? (
          <ActivityIndicator color={COLORS.white} />
        ) : (
          <Text style={styles.avatarText}>{initial}</Text>
        )}
      </View>
      <Text style={styles.name}>{displayName}</Text>
      <Text style={styles.email}>{user?.email ?? ''}</Text>

      <View style={styles.menu}>
        <MenuItem label={t('profile.editProfile')} icon="create-outline" onPress={() => router.push('/profile/edit')} />
        <MenuItem label={t('profile.addresses')} icon="location-outline" onPress={() => router.push('/profile/addresses')} />
        <MenuItem label={t('profile.orders')} icon="cube-outline" onPress={() => router.push('/(tabs)/orders')} />
        <MenuItem label={t('profile.settings')} icon="settings-outline" onPress={() => router.push('/settings')} />
        <MenuItem label={t('auth.logout')} icon="log-out-outline" onPress={handleLogout} danger />
      </View>
    </View>
  );
}

interface MenuItemProps {
  label: string;
  icon: IoniconName;
  onPress: () => void;
  danger?: boolean;
}

function MenuItem({ label, icon, onPress, danger }: MenuItemProps) {
  const color = danger ? COLORS.error : COLORS.gray600;
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress} activeOpacity={0.7}>
      <Ionicons name={icon} size={22} color={color} />
      <Text style={[styles.menuLabel, danger && styles.menuLabelDanger]}>
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={18} color={COLORS.gray400} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.gray100,
    alignItems: 'center',
    paddingTop: 32,
  },
  avatarWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarText: { fontSize: 32, fontFamily: FONTS.serifBold, color: COLORS.white },
  name: { fontSize: 20, fontFamily: FONTS.serifBold, color: COLORS.gray800 },
  email: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.gray600, marginTop: 4, marginBottom: 32 },
  menu: {
    width: '100%',
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.gray200,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
    gap: 12,
  },
  menuLabel: { flex: 1, fontSize: 16, fontFamily: FONTS.serifMedium, color: COLORS.gray800 },
  menuLabelDanger: { color: COLORS.error },
});
