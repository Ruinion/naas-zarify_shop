'use client';

import { useEffect, useState } from 'react';
import { App, Form, Input, Modal } from 'antd';
import type { OrderDetail, PaymentView } from '@zarify/shared-types';
import { apiErrorMessage } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import {
  dateToIso,
  formatRubExact,
  paymentsAdminApi,
  todayIsoDate,
} from '@/lib/payments';

interface Props {
  payment: PaymentView | null;
  onClose: () => void;
  onDone: (order: OrderDetail) => void;
}

/** Confirms a pending bank-transfer invoice was paid, with the bank's reference. */
export function MarkReceivedModal({ payment, onClose, onDone }: Props) {
  const { t } = useAdminI18n();
  const { message } = App.useApp();
  const [form] = Form.useForm<{ reference: string; receivedOn?: string }>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (payment) form.setFieldsValue({ reference: '', receivedOn: todayIsoDate() });
  }, [payment, form]);

  const submit = async () => {
    if (!payment) return;
    const v = await form.validateFields();
    setSaving(true);
    try {
      const updated = await paymentsAdminApi.markReceived(payment.id, {
        reference: v.reference.trim(),
        receivedAt: dateToIso(v.receivedOn),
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
      open={payment !== null}
      title={
        payment
          ? `${t('payments.markModal.title')} · ${formatRubExact(payment.amount)}`
          : t('payments.markModal.title')
      }
      okText={t('payments.markModal.submit')}
      cancelText={t('common.cancel')}
      onOk={submit}
      onCancel={onClose}
      confirmLoading={saving}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" requiredMark={false}>
        <Form.Item
          name="reference"
          label={t('payments.recordModal.reference')}
          rules={[{ required: true, whitespace: true, message: t('payments.recordModal.referenceRequired') }]}
        >
          <Input maxLength={200} />
        </Form.Item>
        <Form.Item name="receivedOn" label={t('payments.recordModal.receivedAt')}>
          <Input type="date" max={todayIsoDate()} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
