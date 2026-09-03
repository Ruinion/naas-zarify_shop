import { View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { authApi } from '@/lib/api';
import { performLogout } from '@/lib/session';
import { COLORS, FONTS, RADIUS } from '@/lib/config';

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
          <ActivityIndicator color={COLORS.ink} />
        ) : (
          <Text style={styles.avatarText}>{initial}</Text>
        )}
      </View>
      {/* Side padding + line caps keep a long company name / unbreakable email
          from running edge-to-edge or clipping at the screen border. */}
      <Text style={styles.name} numberOfLines={2}>
        {displayName}
      </Text>
      <Text style={styles.email} numberOfLines={1}>
        {user?.email ?? ''}
      </Text>

      <View style={styles.menu}>
        <MenuItem label={t('profile.editProfile')} icon="create-outline" onPress={() => router.push('/profile/edit')} />
        <MenuItem label={t('profile.addresses')} icon="location-outline" onPress={() => router.push('/profile/addresses')} />
        <MenuItem label={t('profile.orders')} icon="cube-outline" onPress={() => router.push('/(tabs)/orders')} />
        <MenuItem label={t('profile.settings')} icon="settings-outline" onPress={() => router.push('/settings')} />
        <MenuItem label={t('auth.logout')} icon="log-out-outline" onPress={handleLogout} danger isLast />
      </View>
    </View>
  );
}

interface MenuItemProps {
  label: string;
  icon: IoniconName;
  onPress: () => void;
  danger?: boolean;
  /** The group already draws a bottom hairline — skip the row divider so the
      last row does not render a doubled 2px line. */
  isLast?: boolean;
}

function MenuItem({ label, icon, onPress, danger, isLast }: MenuItemProps) {
  const color = danger ? COLORS.error : COLORS.creamDim;
  return (
    <TouchableOpacity
      style={[styles.menuItem, isLast && styles.menuItemLast]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={22} color={color} />
      <Text style={[styles.menuLabel, danger && styles.menuLabelDanger]} numberOfLines={1}>
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.surfaceDeep,
    alignItems: 'center',
    paddingTop: 32,
  },
  avatarWrap: {
    width: 80,
    height: 80,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarText: { fontSize: 32, fontFamily: FONTS.serifBold, color: COLORS.ink },
  name: {
    fontSize: 20,
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  email: {
    fontSize: 14,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    textAlign: 'center',
    paddingHorizontal: 24,
    marginTop: 4,
    marginBottom: 32,
  },
  menu: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  menuItemLast: { borderBottomWidth: 0 },
  menuLabel: { flex: 1, fontSize: 16, fontFamily: FONTS.serifMedium, color: COLORS.cream },
  menuLabelDanger: { color: COLORS.error },
});
