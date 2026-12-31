import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { formatExactRub } from '@/lib/formatters';
import { isPayable, payCtaKey } from '@/lib/payments';
import { isolateLTR } from '@/lib/rtl';
import type { OrderPaymentSummary } from '@/types';
import { StageChip } from './StageChip';

interface Props {
  payment: OrderPaymentSummary;
  /** Checkout estimate, shown until a manager fixes the final price. */
  estimatedTotal: number;
  onPay: () => void;
}

/** Order money is charged in roubles, so this card shows exact RUB amounts. */
// Money owed or paid is exact: kopecks appear only when the amount has them.
const rub = (amount: number) => isolateLTR(formatExactRub(amount));

/**
 * The order's money at a glance: estimate or final price, the deposit, what
 * arrived and what is due — with the one action the buyer can take.
 */
export function PaymentSummaryCard({ payment, estimatedTotal, onPay }: Props) {
  const { t } = useTranslation();
  const confirmed = payment.finalTotal !== null;
  const payable = isPayable(payment.stage, payment.amountDue);
  const ctaKey = payCtaKey(payment.stage);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{t('payments.title')}</Text>
        <StageChip stage={payment.stage} />
      </View>

      {confirmed ? (
        <>
          <Row label={t('payments.finalDelivery')} value={rub(payment.finalDeliveryCost ?? 0)} />
          {payment.priceAdjustment ? (
            <Row
              label={t('payments.adjustment')}
              value={rub(payment.priceAdjustment)}
              note={payment.adjustmentNote}
            />
          ) : null}
          <Row label={t('payments.finalTotal')} value={rub(payment.finalTotal ?? 0)} strong />
        </>
      ) : (
        <Row label={t('payments.estimatedTotal')} value={rub(estimatedTotal)} />
      )}

      {payment.depositAmount > 0 ? (
        <Row
          label={t('payments.deposit', { percent: payment.depositPercent })}
          value={rub(payment.depositAmount)}
          done={payment.paidAmount >= payment.depositAmount}
        />
      ) : null}
      <Row label={t('payments.paid')} value={rub(payment.paidAmount)} />
      {payable ? <Row label={t('payments.due')} value={rub(payment.amountDue)} highlight /> : null}

      {payment.stage === 'AWAITING_CONFIRMATION' ? (
        <Text style={styles.hint}>{t('payments.awaitingConfirmation')}</Text>
      ) : null}

      {payable && ctaKey ? (
        <TouchableOpacity
          style={styles.cta}
          onPress={onPay}
          accessibilityRole="button"
          accessibilityLabel={`${t(ctaKey)} ${formatExactRub(payment.amountDue)}`}
        >
          <Text style={styles.ctaText} numberOfLines={1}>
            {`${t(ctaKey)} · ${rub(payment.amountDue)}`}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

interface RowProps {
  label: string;
  value: string;
  note?: string | null;
  strong?: boolean;
  highlight?: boolean;
  done?: boolean;
}

function Row({ label, value, note, strong, highlight, done }: RowProps) {
  return (
    <View style={styles.rowWrap}>
      <View style={styles.row}>
        <View style={styles.labelRow}>
          <Text style={[styles.label, strong && styles.labelStrong]} numberOfLines={2}>
            {label}
          </Text>
          {done ? <Ionicons name="checkmark-circle" size={15} color={COLORS.success} /> : null}
        </View>
        <Text
          style={[styles.value, strong && styles.valueStrong, highlight && styles.valueHighlight]}
          numberOfLines={1}
        >
          {value}
        </Text>
      </View>
      {note ? <Text style={styles.note}>{note}</Text> : null}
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
    gap: 6,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  title: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream },
  rowWrap: { paddingVertical: 3 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  label: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim, flexShrink: 1 },
  labelStrong: { fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  value: {
    flexShrink: 0,
    fontSize: 14,
    fontFamily: FONTS.price,
    fontVariant: ['tabular-nums'],
    color: COLORS.cream,
  },
  valueStrong: { fontFamily: FONTS.serifBold },
  valueHighlight: { color: COLORS.primaryLight, fontFamily: FONTS.serifBold },
  note: { marginTop: 2, fontSize: 12, fontFamily: FONTS.serif, color: COLORS.creamDim },
  hint: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
  },
  cta: {
    marginTop: 8,
    minHeight: 48,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  ctaText: { fontSize: 15, fontFamily: FONTS.serifBold, color: COLORS.ink },
});
