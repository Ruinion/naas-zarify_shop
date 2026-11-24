'use client';

import { Tag } from 'antd';
import type { RegistrationStatus } from '@zarify/shared-types';
import { useAdminI18n } from '@/lib/i18n';

const STATUS_COLOR: Record<RegistrationStatus, string> = {
  PENDING: 'orange',
  APPROVED: 'green',
  REJECTED: 'red',
  RESUBMIT_REQUIRED: 'gold',
};

export function RegistrationStatusTag({ status }: { status?: RegistrationStatus | null }) {
  const { t } = useAdminI18n();
  if (!status) return <span style={{ color: 'var(--text-tertiary)' }}>—</span>;
  return (
    <Tag color={STATUS_COLOR[status] ?? 'default'} style={{ marginInlineEnd: 0 }}>
      {t(`users.registration.status.${status}`)}
    </Tag>
  );
}
