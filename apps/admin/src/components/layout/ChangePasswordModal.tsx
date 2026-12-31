'use client';

import { useState } from 'react';
import { App, Form, Input, Modal } from 'antd';
import {
  changePasswordProblem,
  newPasswordProblem,
  type ChangePasswordDto,
  type PasswordChangeProblem,
} from '@zarify/shared-types';
import { apiPost } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAdminI18n } from '@/lib/i18n';

type PasswordForm = ChangePasswordDto;

/** The panel's message for each reason the shared rules (and the API) give. */
const PROBLEM_KEY: Record<PasswordChangeProblem, string> = {
  currentWrong: 'password.wrongCurrent',
  mismatch: 'password.mismatch',
  tooShort: 'password.rule',
  weak: 'password.rule',
  unknown: 'users.actionError',
};

/**
 * Lets staff replace the one-time password the owner gave them. The API ends
 * every session on success, so the panel signs out right after.
 */
export default function ChangePasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useAdminI18n();
  const { message } = App.useApp();
  const logout = useAuth((s) => s.logout);
  const [form] = Form.useForm<PasswordForm>();
  const [saving, setSaving] = useState(false);

  const submit = async (values: PasswordForm) => {
    setSaving(true);
    try {
      await apiPost('/auth/change-password', values);
      message.success(t('password.changed'));
      onClose();
      setTimeout(logout, 1200);
    } catch (err) {
      const response = (err as { response?: { status?: number; data?: unknown } })?.response;
      message.error(t(PROBLEM_KEY[changePasswordProblem(response?.status, response?.data)]));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={t('password.title')}
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText={t('common.save')}
      cancelText={t('common.cancel')}
      confirmLoading={saving}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" onFinish={submit} preserve={false}>
        <Form.Item
          name="currentPassword"
          label={t('password.current')}
          rules={[{ required: true, message: t('common.required') }]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          name="newPassword"
          label={t('password.new')}
          extra={t('password.rule')}
          rules={[
            { required: true, message: t('common.required') },
            {
              // The API's own rule (shared-types/password.ts); the match is checked below.
              validator: (_, value: string | undefined) =>
                !value || newPasswordProblem(value, value) === null
                  ? Promise.resolve()
                  : Promise.reject(new Error(t('password.rule'))),
            },
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label={t('password.confirm')}
          dependencies={['newPassword']}
          rules={[
            { required: true, message: t('common.required') },
            ({ getFieldValue }) => ({
              validator: (_, value) =>
                !value || value === getFieldValue('newPassword')
                  ? Promise.resolve()
                  : Promise.reject(new Error(t('password.mismatch'))),
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
