import { useEffect, useState } from 'react';
import { AccessibilityInfo, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { contactsApi } from '@/lib/api';
import { requireAuthentication } from '@/lib/authGate';
import { COLORS, FONTS } from '@/lib/config';
import { contactOptions, type ContactOption } from '@/lib/contactOptions';
import { queryKeys } from '@/lib/queryKeys';
import { isRTL, isolateLTR } from '@/lib/rtl';
import { BottomSheet, SheetDivider } from '@/components/BottomSheet';

type IoniconName = keyof typeof Ionicons.glyphMap;

const STALE_MS = 10 * 60 * 1000;
const COPIED_MS = 2000;
const QR_SIZE = 176;

/**
 * The floating «Написать» button of the Home tab (shared-types/contacts.ts):
 * the in-app chat, plus whichever messengers the owner filled in. Telegram and
 * WhatsApp links open their apps; WeChat has no link, so its ID is copied.
 */
export function ContactButton() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { data } = useQuery({ queryKey: queryKeys.contacts(), queryFn: contactsApi.get, staleTime: STALE_MS });
  const options = contactOptions(data, t('home.contactGreeting'));

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const close = () => setOpen(false);
  const openUrl = (url: string) => {
    close();
    Linking.openURL(url).catch(() => undefined);
  };
  // The confirmation is the copy button's own label: the Home toast would
  // render behind the sheet's modal.
  const copy = async (id: string) => {
    await Clipboard.setStringAsync(id);
    setCopied(true);
    AccessibilityInfo.announceForAccessibility(t('home.contactCopied'));
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
        accessibilityRole="button"
        accessibilityLabel={t('home.contactButton')}
        testID="contact-button"
      >
        <Ionicons name="chatbubble-ellipses" size={20} color={COLORS.surfaceDeep} />
        <Text style={styles.fabLabel}>{t('home.contactButton')}</Text>
      </Pressable>

      <BottomSheet visible={open} title={t('home.contactTitle')} onClose={close}>
        {options.map((option) => (
          <OptionView
            key={option.kind}
            option={option}
            onChat={() => {
              close();
              void (async () => {
                if (await requireAuthentication('/(tabs)/chat')) router.push('/(tabs)/chat');
              })();
            }}
            onOpen={openUrl}
            onCopy={copy}
            copied={copied}
          />
        ))}
      </BottomSheet>
    </>
  );
}

interface OptionViewProps {
  option: ContactOption;
  onChat: () => void;
  onOpen: (url: string) => void;
  onCopy: (id: string) => void;
  /** The WeChat ID was just copied. */
  copied: boolean;
}

function OptionView({ option, onChat, onOpen, onCopy, copied }: OptionViewProps) {
  const { t } = useTranslation();
  switch (option.kind) {
    case 'chat':
      return (
        <OptionRow icon="chatbubbles-outline" tint={COLORS.primaryTint} color={COLORS.primaryLight}
          title={t('home.contactChat')} note={t('home.contactChatNote')} onPress={onChat} />
      );
    case 'telegram':
      return (
        <OptionRow icon="paper-plane" tint="rgba(42, 171, 238, 0.15)" color="#2AABEE"
          title="Telegram" note={isolateLTR(option.handle)} onPress={() => onOpen(option.url)} />
      );
    case 'whatsapp':
      // RuStore moderation (and Russian practice) wants Meta's status stated
      // wherever WhatsApp is named.
      return (
        <View>
          <OptionRow icon="logo-whatsapp" tint="rgba(37, 211, 102, 0.15)" color="#25D366"
            title="WhatsApp*" note={isolateLTR(option.phone)} onPress={() => onOpen(option.url)} />
          <Text style={styles.disclaimer} testID="contact-meta-disclaimer">
            {t('home.contactMetaDisclaimer')}
          </Text>
        </View>
      );
    case 'wechat':
      return (
        <View>
          <SheetDivider />
          <View style={styles.wechat}>
            <View style={styles.rowInner}>
              <OptionIcon icon="logo-wechat" tint="rgba(7, 193, 96, 0.15)" color="#07C160" />
              <OptionText title="WeChat" note={t('home.contactWechatNote')} />
            </View>
            {option.id ? (
              <View style={styles.idBox}>
                <Text style={styles.idText} numberOfLines={1} selectable>
                  {isolateLTR(option.id)}
                </Text>
                <Pressable
                  onPress={() => onCopy(option.id as string)}
                  style={({ pressed }) => [styles.copy, pressed && styles.copyPressed]}
                  accessibilityRole="button"
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={16} color={COLORS.primaryLight} />
                  <Text style={styles.copyLabel}>{copied ? t('home.contactCopied') : t('home.contactCopy')}</Text>
                </Pressable>
              </View>
            ) : null}
            {option.qrUrl ? (
              <Image
                source={{ uri: option.qrUrl }}
                style={styles.qr}
                resizeMode="contain"
                accessibilityRole="image"
                accessibilityLabel={t('home.contactQrAlt')}
              />
            ) : null}
          </View>
        </View>
      );
  }
}

interface OptionRowProps {
  icon: IoniconName;
  tint: string;
  color: string;
  title: string;
  note: string;
  onPress: () => void;
}

function OptionRow({ icon, tint, color, title, note, onPress }: OptionRowProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      accessibilityRole="link"
      accessibilityLabel={`${title}, ${note}`}
    >
      <View style={styles.rowInner}>
        <OptionIcon icon={icon} tint={tint} color={color} />
        <OptionText title={title} note={note} />
        <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} style={isRTL() ? styles.chevronRtl : undefined} />
      </View>
    </Pressable>
  );
}

function OptionIcon({ icon, tint, color }: { icon: IoniconName; tint: string; color: string }) {
  return (
    <View style={[styles.icon, { backgroundColor: tint }]}>
      <Ionicons name={icon} size={21} color={color} />
    </View>
  );
}

function OptionText({ title, note }: { title: string; note: string }) {
  return (
    <View style={styles.text}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.note} numberOfLines={2}>
        {note}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Floats over the Home feed, above the tab bar, at the end edge (right in LTR).
  fab: {
    position: 'absolute',
    bottom: 16,
    end: 16,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
    elevation: 6,
    shadowColor: COLORS.black,
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  fabPressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  fabLabel: { fontSize: 15, fontFamily: FONTS.serifSemiBold, color: COLORS.surfaceDeep },

  row: { minHeight: 56, paddingHorizontal: 20, paddingVertical: 10, justifyContent: 'center' },
  rowPressed: { backgroundColor: COLORS.surfaceElevated },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chevronRtl: { transform: [{ scaleX: -1 }] },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  note: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim },
  disclaimer: { paddingHorizontal: 20, paddingBottom: 8, fontSize: 11, lineHeight: 15, fontFamily: FONTS.serif, color: COLORS.creamDim },

  wechat: { paddingHorizontal: 20, paddingVertical: 12 },
  idBox: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingStart: 14,
    paddingEnd: 6,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surfaceElevated,
  },
  idText: { flex: 1, fontSize: 15, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 8 },
  copyPressed: { backgroundColor: COLORS.primaryTint },
  copyLabel: { fontSize: 14, fontFamily: FONTS.serifMedium, color: COLORS.primaryLight },
  qr: {
    width: QR_SIZE,
    height: QR_SIZE,
    alignSelf: 'center',
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: COLORS.white,
  },
});
