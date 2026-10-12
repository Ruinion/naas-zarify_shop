import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi } from '@/lib/api';
import { performLogout } from '@/lib/session';
import { COLORS, CONFIG, FONTS, RADIUS } from '@/lib/config';
import { directional, leading, mirrored, tracking } from '@/lib/rtl';
import { CURRENCY_FLAGS, currencySymbol, useCurrencyStore } from '@/store/currency';
import { useFavoritesStore } from '@/store/favorites';
import { resolveAppLanguage } from '@/lib/language';
import { queryKeys } from '@/lib/queryKeys';
import { CurrencySheet, LANGUAGE_META, LanguageSheet } from '@/components/SelectorSheets';

type IoniconName = keyof typeof Ionicons.glyphMap;
type SheetKind = 'language' | 'currency' | null;

// Big title sits this far below the status bar, like every other tab root.
const TITLE_TOP_GAP = 10;
// 24pt gear glyph inside a 44pt box; the slop covers the card padding too.
const GEAR_HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState<SheetKind>(null);
  const currencyCode = useCurrencyStore((s) => s.code);
  const favoritesCount = useFavoritesStore((s) => s.items.length);

  const { data: user, isLoading } = useQuery({
    queryKey: queryKeys.me(),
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
  // Phone under the name like the prototype; fall back to the email unless
  // it is already what the name line shows.
  const contact = user?.phone ?? user?.email ?? null;
  const subline = contact && contact !== displayName ? contact : null;

  const language = LANGUAGE_META[resolveAppLanguage(i18n.language)];
  const languageValue = `${language.flag} ${language.name}`;
  const currencyFlag = CURRENCY_FLAGS[currencyCode];
  const currencyValue = `${currencyFlag ? `${currencyFlag} ` : ''}${currencyCode} · ${currencySymbol(currencyCode)}`;
  const appVersion = Constants.expoConfig?.version;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + TITLE_TOP_GAP }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>{t('profile.title')}</Text>

        <View style={styles.userCard}>
          <View style={styles.avatar}>
            {isLoading ? (
              <ActivityIndicator color={COLORS.ink} />
            ) : (
              <Text style={styles.avatarText}>{initial}</Text>
            )}
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.userName} numberOfLines={1}>
              {displayName}
            </Text>
            {subline ? (
              <Text style={styles.userContact} numberOfLines={1}>
                {subline}
              </Text>
            ) : null}
          </View>
          <Pressable
            onPress={() => router.push('/settings')}
            hitSlop={GEAR_HIT_SLOP}
            style={({ pressed }) => [styles.gear, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={t('profile.settings')}
          >
            <Ionicons name="settings-outline" size={24} color={COLORS.cream} />
          </Pressable>
        </View>

        <View style={styles.group}>
          <MenuRow
            icon="globe-outline"
            label={t('profileMenu.language')}
            value={languageValue}
            onPress={() => setSheet('language')}
          />
          <MenuRow
            icon="cash-outline"
            label={t('profileMenu.currency')}
            value={currencyValue}
            onPress={() => setSheet('currency')}
            isLast
          />
        </View>

        <View style={styles.group}>
          <MenuRow
            icon="notifications-outline"
            label={t('profileMenu.notifications')}
            onPress={() => router.push('/orders')}
          />
          <MenuRow
            icon="heart-outline"
            label={t('profileMenu.favorites')}
            value={String(favoritesCount)}
            onPress={() => router.push('/(tabs)/favorites')}
          />
          <MenuRow
            icon="chatbubbles-outline"
            label={t('profileMenu.chats')}
            onPress={() => router.push('/(tabs)/chat')}
          />
          <MenuRow
            icon="cube-outline"
            label={t('profileMenu.orders')}
            onPress={() => router.push('/orders')}
          />
          <MenuRow
            icon="location-outline"
            label={t('profile.addresses')}
            onPress={() => router.push('/profile/addresses')}
          />
          <MenuRow
            icon="create-outline"
            label={t('profile.editProfile')}
            onPress={() => router.push('/profile/edit')}
            isLast
          />
        </View>

        <View style={styles.group}>
          <MenuRow
            icon="chatbox-ellipses-outline"
            label={t('profileMenu.support')}
            onPress={() => router.push('/(tabs)/chat')}
          />
          {/* Store listings point at the same page; opened in the system browser sheet. */}
          <MenuRow
            icon="shield-checkmark-outline"
            label={t('profileMenu.privacy')}
            onPress={() => {
              WebBrowser.openBrowserAsync(CONFIG.PRIVACY_POLICY_URL).catch(() => {
                Alert.alert(t('common.errorTitle'), CONFIG.PRIVACY_POLICY_URL);
              });
            }}
          />
          <MenuRow
            icon="information-circle-outline"
            label={t('profileMenu.version')}
            value={appVersion}
            muted
          />
          {/* The door-and-arrow glyph has no back/forward pair in Ionicons, so
              it is flipped by hand in right-to-left sessions. */}
          <MenuRow
            icon="log-out-outline"
            mirrorIcon
            label={t('auth.logout')}
            onPress={handleLogout}
            danger
            isLast
          />
        </View>
      </ScrollView>

      <LanguageSheet visible={sheet === 'language'} onClose={() => setSheet(null)} />
      <CurrencySheet visible={sheet === 'currency'} onClose={() => setSheet(null)} />
    </View>
  );
}

interface MenuRowProps {
  icon: IoniconName;
  /** Flip an asymmetric directional glyph (log-out) in RTL sessions. */
  mirrorIcon?: boolean;
  label: string;
  /** Right-aligned secondary text (current language, favorites count, version). */
  value?: string;
  /** Omit for an informational row: no press state, no chevron. */
  onPress?: () => void;
  danger?: boolean;
  muted?: boolean;
  /** The card clips its own bottom edge — skip the hairline on the last row. */
  isLast?: boolean;
}

function MenuRow({ icon, mirrorIcon, label, value, onPress, danger, muted, isLast }: MenuRowProps) {
  const { t } = useTranslation();
  const tint = danger ? COLORS.error : muted ? COLORS.textMuted : COLORS.cream;
  // Logout is an action, not a navigation — no chevron.
  const showChevron = Boolean(onPress) && !danger;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, !isLast && styles.rowDivider, pressed && styles.pressed]}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={value ? t('a11y.labelPair', { label, value }) : label}
    >
      <Ionicons name={icon} size={22} color={tint} style={mirrorIcon ? mirrored : undefined} />
      <Text
        style={[styles.rowLabel, danger && styles.rowLabelDanger, muted && styles.rowLabelMuted]}
        numberOfLines={1}
      >
        {label}
      </Text>
      {value ? (
        <Text style={styles.rowValue} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {showChevron ? (
        <Ionicons name={directional('chevron-forward', 'chevron-back')} size={18} color={COLORS.textMuted} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  // Tab screens already sit above the tab bar — no safe-area bottom here.
  scroll: { paddingBottom: 24 },
  title: {
    fontSize: 28,
    lineHeight: leading(28, 34),
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
    letterSpacing: tracking(-0.5),
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  userCard: {
    marginHorizontal: 14,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 20, fontFamily: FONTS.serifBold, color: COLORS.ink },
  userInfo: { flex: 1 },
  userName: { fontSize: 17, fontFamily: FONTS.serifBold, color: COLORS.cream },
  userContact: { fontSize: 15, fontFamily: FONTS.serif, color: COLORS.creamDim, marginTop: 2 },
  // 44pt box around the 24pt glyph; the negative margin keeps the glyph on
  // the card's 16pt padding line instead of pushing it inward.
  gear: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  group: {
    marginHorizontal: 14,
    marginTop: 14,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
    minHeight: 44,
  },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  pressed: { backgroundColor: COLORS.surfaceElevated },
  rowLabel: { flex: 1, fontSize: 16, fontFamily: FONTS.serifMedium, color: COLORS.cream },
  rowLabelDanger: { color: COLORS.error },
  rowLabelMuted: { color: COLORS.textMuted },
  rowValue: { fontSize: 15, fontFamily: FONTS.serif, color: COLORS.creamDim, maxWidth: '50%' },
});
