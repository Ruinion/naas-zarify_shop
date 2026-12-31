import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { formatExactRub } from '@/lib/formatters';
import { bankTransferRows } from '@/lib/payments';
import { isolateLTR } from '@/lib/rtl';
import type { BankTransferInstructions } from '@/types';

interface Props {
  instructions: BankTransferInstructions;
  onCopied: () => void;
  /** The clipboard refused; the values stay selectable by hand. */
  onCopyFailed: () => void;
}

/**
 * The invoice the buyer pays from their bank. Every requisite is copyable —
 * one mistyped account digit sends the money elsewhere.
 */
export function BankTransferDetails({ instructions, onCopied, onCopyFailed }: Props) {
  const { t } = useTranslation();

  const copy = async (value: string) => {
    try {
      await Clipboard.setStringAsync(value);
      onCopied();
    } catch {
      onCopyFailed();
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{t('payments.bankTitle')}</Text>
      <Text style={styles.hint}>{t('payments.bankHint')}</Text>

      <CopyRow
        label={t('payments.bankAmount')}
        display={isolateLTR(formatExactRub(instructions.amount))}
        onCopy={() => copy(instructions.amount.toFixed(2))}
        copyLabel={t('payments.copy')}
        emphasis
      />
      {bankTransferRows(instructions).map((row) => (
        <CopyRow
          key={row.labelKey}
          label={t(row.labelKey)}
          display={row.value}
          onCopy={() => copy(row.value)}
          copyLabel={t('payments.copy')}
        />
      ))}
    </View>
  );
}

interface CopyRowProps {
  label: string;
  display: string;
  onCopy: () => void;
  copyLabel: string;
  emphasis?: boolean;
}

function CopyRow({ label, display, onCopy, copyLabel, emphasis }: CopyRowProps) {
  return (
    <View style={styles.row}>
      <View style={styles.texts}>
        <Text style={styles.label}>{label}</Text>
        <Text style={[styles.value, emphasis && styles.valueEmphasis]} selectable>
          {display}
        </Text>
      </View>
      <TouchableOpacity
        onPress={onCopy}
        style={styles.copyBtn}
        accessibilityRole="button"
        accessibilityLabel={`${copyLabel}: ${label}`}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Ionicons name="copy-outline" size={18} color={COLORS.primaryLight} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 4,
  },
  title: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream },
  hint: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  texts: { flex: 1, gap: 2 },
  label: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.creamDim },
  value: { fontSize: 14, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  valueEmphasis: { fontSize: 18, fontFamily: FONTS.serifBold, color: COLORS.primaryLight },
  copyBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.input,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryTint,
  },
});
