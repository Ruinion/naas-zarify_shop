import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, FONTS, RADIUS } from '@/lib/config';

interface PendingApprovalViewProps {
  onGoLogin: () => void;
}

/** Shown after register / resubmit — no session until APPROVED. */
export function PendingApprovalView({ onGoLogin }: PendingApprovalViewProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.wrap}>
      <View style={styles.iconWrap}>
        <Ionicons name="time-outline" size={40} color={COLORS.primary} />
      </View>
      <Text style={styles.title} numberOfLines={3}>
        {t('auth.pendingTitle')}
      </Text>
      <Text style={styles.desc}>{t('auth.pendingDesc')}</Text>
      <TouchableOpacity style={styles.button} onPress={onGoLogin} accessibilityRole="button">
        <Text style={styles.buttonText} numberOfLines={2}>
          {t('auth.goToLogin')}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16, alignItems: 'center', paddingVertical: 24 },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
    textAlign: 'center',
  },
  desc: {
    fontSize: 14,
    lineHeight: 22,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    textAlign: 'center',
  },
  button: {
    marginTop: 8,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.button,
    paddingVertical: 16,
    paddingHorizontal: 24,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  buttonText: { color: COLORS.ink, fontSize: 16, fontFamily: FONTS.serifBold },
});
