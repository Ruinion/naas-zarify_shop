'use client';

import { useState } from 'react';
import { App, Avatar, Button, Modal, Space, Upload } from 'antd';
import { DeleteOutlined, UploadOutlined, UserOutlined } from '@ant-design/icons';
import type { UserProfile } from '@zarify/shared-types';
import { apiDelete, apiUpload } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAdminI18n } from '@/lib/i18n';

/**
 * Lets staff upload or remove their profile picture. Same /profile/avatar
 * endpoints the buyer apps use.
 */
export default function ChangeAvatarModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useAdminI18n();
  const { message } = App.useApp();
  const user = useAuth((s) => s.user);
  const fetchProfile = useAuth((s) => s.fetchProfile);
  const [busy, setBusy] = useState(false);

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const body = new FormData();
      body.append('image', file);
      await apiUpload<UserProfile>('/profile/avatar', body);
      await fetchProfile();
      message.success(t('header.photoUpdated'));
      onClose();
    } catch {
      message.error(t('header.photoError'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await apiDelete<UserProfile>('/profile/avatar');
      await fetchProfile();
      message.success(t('header.photoRemoved'));
      onClose();
    } catch {
      message.error(t('header.photoError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={t('header.changePhoto')}
      open={open}
      onCancel={onClose}
      footer={null}
      destroyOnHidden
    >
      <Space direction="vertical" size="large" style={{ width: '100%', alignItems: 'center' }}>
        <Avatar
          size={96}
          src={user?.avatarUrl || undefined}
          icon={!user?.avatarUrl ? <UserOutlined /> : undefined}
        />
        <Space wrap>
          <Upload
            accept="image/jpeg,image/png,image/webp"
            showUploadList={false}
            beforeUpload={(file) => {
              void upload(file);
              return false;
            }}
            disabled={busy}
          >
            <Button type="primary" icon={<UploadOutlined />} loading={busy}>
              {t('header.changePhoto')}
            </Button>
          </Upload>
          {user?.avatarUrl ? (
            <Button danger icon={<DeleteOutlined />} onClick={() => void remove()} disabled={busy}>
              {t('header.removePhoto')}
            </Button>
          ) : null}
        </Space>
      </Space>
    </Modal>
  );
}
