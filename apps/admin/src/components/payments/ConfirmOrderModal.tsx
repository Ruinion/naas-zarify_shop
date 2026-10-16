'use client';

import { useEffect, useState } from 'react';
import { App, Form, Input, InputNumber, Modal } from 'antd';
import type { OrderDetail } from '@zarify/shared-types';
import { apiErrorMessage } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import {
  formatRubExact,
  paymentsAdminApi,
  previewFinalTotal,
} from '@/lib/payments';

interface FormValues {
  finalDeliveryCost: number;
  priceAdjustment: number;
  adjustmentNote?: string;
}

interface Props {
  order: OrderDetail;
  open: boolean;
  onClose: () => void;
  onDone: (order: OrderDetail) => void;
}

/**
 * Fixes the final price: final delivery cost plus a signed adjustment with a
 * reason the buyer sees. The preview uses the same formula as the API.
 */
export function ConfirmOrderModal({ order, open, onClose, onDone }: Props) {
  const { t } = useAdminI18n();
  const { message } = App.useApp();
  const [form] = Form.useForm<FormValues>();
  const [saving, setSaving] = useState(false);
  const values = Form.useWatch([], form);

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({
      finalDeliveryCost: order.payment.finalDeliveryCost ?? order.deliveryCost,
      priceAdjustment: order.payment.priceAdjustment ?? 0,
      adjustmentNote: order.payment.adjustmentNote ?? '',
    });
  }, [open, order, form]);

  const finalTotal = previewFinalTotal(
    order.subtotal,
    values?.finalDeliveryCost ?? 0,
    values?.priceAdjustment ?? 0,
  );
  const balance = Math.max(finalTotal - order.payment.paidAmount, 0);

  const submit = async () => {
    const v = await form.validateFields();
    if (finalTotal <= 0) {
      message.error(t('payments.confirmModal.mustBePositive'));
      return;
    }
    setSaving(true);
    try {
      const updated = await paymentsAdminApi.confirmOrder(order.id, {
        finalDeliveryCost: v.finalDeliveryCost,
        priceAdjustment: v.priceAdjustment,
        adjustmentNote: v.priceAdjustment ? v.adjustmentNote?.trim() : undefined,
      });
      message.success(t('payments.saved'));
      onDone(updated);
    } catch (error) {
      message.error(apiErrorMessage(error, t('payments.actionError')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t('payments.confirmModal.title')}
      okText={t('payments.confirmModal.submit')}
      cancelText={t('common.cancel')}
      onOk={submit}
      onCancel={onClose}
      confirmLoading={saving}
      okButtonProps={{ disabled: finalTotal <= 0 }}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" requiredMark={false}>
        <Form.Item
          name="finalDeliveryCost"
          label={t('payments.confirmModal.finalDelivery')}
          rules={[{ required: true }]}
        >
          <InputNumber min={0} step={100} precision={2} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="priceAdjustment" label={t('payments.confirmModal.adjustment')}>
          <InputNumber step={100} precision={2} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          name="adjustmentNote"
          label={t('payments.confirmModal.note')}
          dependencies={['priceAdjustment']}
          rules={[
            ({ getFieldValue }) => ({
              validator: (_, note?: string) =>
                !getFieldValue('priceAdjustment') || (note && note.trim() !== '')
                  ? Promise.resolve()
                  : Promise.reject(new Error(t('payments.confirmModal.noteRequired'))),
            }),
          ]}
        >
          <Input.TextArea rows={2} maxLength={500} showCount />
        </Form.Item>
      </Form>

      <div
        style={{
          display: 'grid', gridTemplateColumns: '1fr auto', rowGap: 6,
          padding: '12px 14px', borderRadius: 8, background: 'var(--bg-subtle, rgba(0,0,0,0.03))',
        }}
      >
        <span style={{ color: 'var(--text-secondary)' }}>{t('payments.confirmModal.finalTotal')}</span>
        <strong style={{ fontVariantNumeric: 'tabular-nums', color: finalTotal <= 0 ? '#cf1322' : undefined }}>
          {formatRubExact(finalTotal)}
        </strong>
        <span style={{ color: 'var(--text-secondary)' }}>{t('payments.paid')}</span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatRubExact(order.payment.paidAmount)}</span>
        <span style={{ color: 'var(--text-secondary)' }}>{t('payments.confirmModal.balance')}</span>
        <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{formatRubExact(balance)}</strong>
      </div>
    </Modal>
  );
}
