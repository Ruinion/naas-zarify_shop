import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  socialNetworkLinks,
  type SocialNetworkKind,
} from '@zarify/shared-types';
import { contactsApi } from '@/lib/api';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { queryKeys } from '@/lib/queryKeys';
import { leading } from '@/lib/rtl';

type IoniconName = keyof typeof Ionicons.glyphMap;

const STALE_MS = 10 * 60 * 1000;

const META: Record<
  SocialNetworkKind,
  { icon: IoniconName; label: string; color: string; tint: string }
> = {
  instagram: {
    icon: 'logo-instagram',
    label: 'Instagram',
    color: '#E1306C',
    tint: 'rgba(225, 48, 108, 0.15)',
  },
  facebook: {
    icon: 'logo-facebook',
    label: 'Facebook',
    color: '#1877F2',
    tint: 'rgba(24, 119, 242, 0.15)',
  },
  telegramChannel: {
    icon: 'paper-plane',
    label: 'Telegram',
    color: '#2AABEE',
    tint: 'rgba(42, 171, 238, 0.15)',
  },
  vkontakte: {
    icon: 'logo-vk',
    label: 'ВКонтакте',
    color: '#0077FF',
    tint: 'rgba(0, 119, 255, 0.15)',
  },
};

/**
 * Public «Наши соцсети» badges from admin Contacts. Empty when the owner
 * has not filled any social fields yet.
 */
export function SocialNetworks() {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: queryKeys.contacts(),
    queryFn: contactsApi.get,
    staleTime: STALE_MS,
  });
  const links = socialNetworkLinks(data);
  if (links.length === 0) return null;

  return (
    <View style={styles.card} accessibilityRole="summary">
      <Text style={styles.title}>{t('socials.title')}</Text>
      <Text style={styles.hint}>{t('socials.hint')}</Text>
      <View style={styles.grid}>
        {links.map((link) => {
          const meta = META[link.kind];
          return (
            <Pressable
              key={link.kind}
              onPress={() => Linking.openURL(link.url).catch(() => undefined)}
              style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
              accessibilityRole="link"
              accessibilityLabel={meta.label}
              testID={`social-${link.kind}`}
            >
              <View style={[styles.iconWrap, { backgroundColor: meta.tint }]}>
                <Ionicons name={meta.icon} size={18} color={meta.color} />
              </View>
              <Text style={styles.label} numberOfLines={1}>
                {meta.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 14,
    marginTop: 12,
    marginBottom: 4,
    padding: 16,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    gap: 8,
  },
  title: {
    fontSize: 17,
    lineHeight: leading(17, 22),
    fontFamily: FONTS.serifSemiBold,
    color: COLORS.cream,
  },
  hint: {
    fontSize: 13,
    lineHeight: leading(13, 18),
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    marginBottom: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  button: {
    flexGrow: 1,
    flexBasis: '46%',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceElevated,
  },
  buttonPressed: { opacity: 0.85, borderColor: COLORS.primary },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    flex: 1,
    fontSize: 14,
    fontFamily: FONTS.serifSemiBold,
    color: COLORS.cream,
  },
});
