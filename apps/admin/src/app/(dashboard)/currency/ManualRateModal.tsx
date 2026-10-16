'use client';

import { useEffect, useState } from 'react';
import { App, Button, InputNumber, Modal, Space, Typography } from 'antd';
import { apiDelete, apiPut } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import { apiErrorMessage } from '@/lib/payments';

const { Text, Paragraph } = Typography;

// The API stores Decimal(12,6): at most 999 999 roubles per unit, 6 decimals.
const MAX_RATE = 999_999;
const RATE_DECIMALS = 6;

export interface EditableRate {
  code: string;
  name: string;
  rateToRub: number;
  cbrRateToRub?: number;
  manual?: boolean;
}

interface Props<T> {
  /** The currency being edited; null = closed. */
  rate: EditableRate | null;
  onClose: () => void;
  /** The API answers with the whole updated list. */
  onSaved: (data: T) => void;
  formatRate: (v: number) => string;
}

/**
 * The owner's own rate for one currency (roubles per one unit). It applies to
 * every price shown in that currency at once and stays until the owner updates
 * all rates from the Central Bank (the daily sync keeps it).
 */
export default function ManualRateModal<T>({ rate, onClose, onSaved, formatRate }: Props<T>) {
  const { t } = useAdminI18n();
  const { message } = App.useApp();
  const [value, setValue] = useState<number | null>(null);
  const [saving, setSaving] = useState<'save' | 'reset' | null>(null);

  useEffect(() => {
    setValue(rate ? rate.rateToRub : null);
  }, [rate]);

  if (!rate) return null;
  const path = `/currency/cbr/${encodeURIComponent(rate.code)}/manual`;
  const valid = value !== null && value > 0 && value <= MAX_RATE;

  const save = async () => {
    if (value === null || !valid) return;
    setSaving('save');
    try {
      onSaved(await apiPut<T>(path, { rateToRub: +value.toFixed(RATE_DECIMALS) }));
      message.success(t('currency.manualSaved'));
      onClose();
    } catch (err) {
      message.error(apiErrorMessage(err, t('currency.manualError')));
    } finally {
      setSaving(null);
    }
  };

  const resetToCbr = async () => {
    setSaving('reset');
    try {
      onSaved(await apiDelete<T>(path));
      message.success(t('currency.manualCleared'));
      onClose();
    } catch (err) {
      message.error(apiErrorMessage(err, t('currency.manualError')));
    } finally {
      setSaving(null);
    }
  };

  return (
    <Modal
      open
      title={`${t('currency.editTitle')} ${rate.code} · ${rate.name}`}
      onCancel={onClose}
      footer={(
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          {rate.manual ? (
            <Button danger type="link" onClick={resetToCbr} loading={saving === 'reset'} style={{ paddingInline: 0 }}>
              {t('currency.resetToCbr')}
            </Button>
          ) : <span />}
          <Space>
            <Button onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="primary" onClick={save} disabled={!valid} loading={saving === 'save'}>
              {t('common.save')}
            </Button>
          </Space>
        </Space>
      )}
    >
      <Paragraph type="secondary" style={{ fontSize: 13 }}>{t('currency.rateHint')}</Paragraph>
      <label htmlFor="manual-rate" style={{ display: 'block', marginBottom: 6, fontWeight: 500 }}>
        {t('currency.rateLabel')} {rate.code}
      </label>
      <InputNumber
        id="manual-rate"
        autoFocus
        value={value}
        onChange={(v) => setValue(typeof v === 'number' ? v : null)}
        onPressEnter={save}
        min={0.000001}
        max={MAX_RATE}
        step={0.01}
        style={{ width: '100%' }}
        suffix="₽"
        status={value !== null && !valid ? 'error' : undefined}
        // Accept "81,25" as typed on a Russian keyboard.
        parser={(raw) => {
          const n = Number((raw ?? '').replace(/\s/g, '').replace(',', '.'));
          return Number.isFinite(n) ? n : 0;
        }}
      />
      {value !== null && !valid && (
        <Text type="danger" style={{ display: 'block', marginTop: 4, fontSize: 12 }}>
          {t('currency.rateInvalid')}
        </Text>
      )}
      {rate.cbrRateToRub !== undefined && (
        <Text type="secondary" style={{ display: 'block', marginTop: 10, fontSize: 13 }}>
          {t('currency.cbrRate')}: {formatRate(rate.cbrRateToRub)} ₽
        </Text>
      )}
    </Modal>
  );
}
