'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  App, Button, Card, Descriptions, Empty, Image, Input, Modal, Spin, Table, Tabs, Tag, Tooltip,
} from 'antd';
import {
  ArrowLeftOutlined, ArrowRightOutlined, CheckOutlined, CloseOutlined, EnvironmentOutlined,
  KeyOutlined, LockOutlined, MessageOutlined, ReloadOutlined, StarFilled, UnlockOutlined,
} from '@ant-design/icons';
import {
  REGISTRATION_COUNTRIES,
  type AddressResolveResponse, type AdminUserDetail, type AdminUserCartItem, type Country,
  type OrderListItem, type RegistrationReviewAction, type RegistrationStatus,
} from '@zarify/shared-types';
import { apiGet, apiPatch, apiPost, labelledApiError } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import { formatPhone } from '@/lib/formatPhone';
import { CountryTag, scopeCovers, useMyScope } from '@/lib/regions';
import { RegistrationStatusTag } from '@/components/users/RegistrationStatusTag';

const STATUS_COLOR: Record<string, string> = {
  NEW: 'blue', CONFIRMED: 'geekblue', PAID: 'green', PROCESSING: 'orange',
  SHIPPED: 'cyan', DELIVERED: 'green', CANCELLED: 'red',
};
const PAYMENT_COLOR: Record<string, string> = {
  UNPAID: 'default', PARTIAL: 'orange', PAID: 'green',
};

function openMap(a: AdminUserDetail['addresses'][number]) {
  if (a.latitude != null && a.longitude != null) {
    window.open(`https://yandex.ru/maps/?ll=${a.longitude},${a.latitude}&z=17&pt=${a.longitude},${a.latitude},pm2rdm`, '_blank');
  } else {
    const parts = [a.street, a.building, a.city, a.country].filter(Boolean);
    const query = encodeURIComponent(parts.join(', '));
    window.open(`https://yandex.ru/maps/?text=${query}`, '_blank');
  }
}

export default function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { t, locale } = useAdminI18n();
  const { message, modal } = App.useApp();

  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [cart, setCart] = useState<AdminUserCartItem[]>([]);
  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [coordEdits, setCoordEdits] = useState<Record<string, { lat: string; lng: string; saving: boolean }>>({});
  const [reviewNote, setReviewNote] = useState('');
  const [reviewOpen, setReviewOpen] = useState<RegistrationReviewAction | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const scope = useMyScope();

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setUnavailable(false);
    Promise.all([
      apiGet<AdminUserDetail>(`/users/${id}/detail`),
      apiGet<AdminUserCartItem[]>(`/users/${id}/cart`),
      apiGet<OrderListItem[]>(`/users/${id}/orders`),
    ]).then(([d, c, o]) => {
      setDetail(d);
      setCart(c);
      setOrders(o);
    }).catch(() => {
      // Unknown, or (for a manager) a buyer outside their countries.
      setUnavailable(true);
    }).finally(() => setLoading(false));
  }, [id]);

  // A conversation follows the buyer's region (sign-up country, else primary address).
  const region = detail
    ? (detail.country ?? detail.addresses.find((a) => a.isPrimary)?.country ?? null) as Country | null
    : null;
  // The buyer deleted the account: only a business's requisites are left, nothing to act on.
  const isDeleted = !!detail?.deletedAt;
  const inMyRegion = detail?.role === 'BUYER' && scopeCovers(scope, region);
  const canChat = inMyRegion && !isDeleted;
  // Changing the account (block, password, pins) takes the buyer's region; a
  // manager may see a buyer of another country only through an order to theirs.
  const canChange = (scope.isOwner || inMyRegion) && !isDeleted;
  const regStatus = detail?.registrationStatus as RegistrationStatus | undefined;
  const needsReview = !!regStatus && regStatus !== 'APPROVED';
  const canReview = canChange && detail?.role === 'BUYER' && needsReview;

  const displayName = detail
    ? (detail.accountType === 'COMPANY'
        ? (detail.companyName || detail.fullName || detail.email)
        : (detail.fullName || detail.email)) || t('regions.deletedAccount')
    : '';

  const handleBlock = () => {
    if (!detail) return;
    const isBlocked = detail.isBlocked;
    modal.confirm({
      title: isBlocked ? t('users.unblockConfirm') : t('users.blockConfirm'),
      okButtonProps: { danger: !isBlocked },
      onOk: async () => {
        setActionLoading(true);
        try {
          await apiPatch(`/users/${id}/block`, { isBlocked: !isBlocked });
          setDetail((prev) => prev ? { ...prev, isBlocked: !isBlocked } : prev);
          message.success(t('users.actionSuccess'));
        } catch (err) {
          message.error(labelledApiError(err, t('users.actionError')));
        } finally {
          setActionLoading(false);
        }
      },
    });
  };

  const handleResetPassword = () => {
    modal.confirm({
      title: t('users.resetConfirm'),
      onOk: async () => {
        setActionLoading(true);
        try {
          const result = await apiPost<{ message: string }>(`/users/${id}/reset-password`, {});
          Modal.success({ title: t('users.tempPasswordMsg'), content: result.message });
        } catch (err) {
          message.error(labelledApiError(err, t('users.actionError')));
        } finally {
          setActionLoading(false);
        }
      },
    });
  };

  const openReview = (action: RegistrationReviewAction) => {
    setReviewNote(detail?.registrationNote ?? '');
    setReviewOpen(action);
  };

  const submitReview = async () => {
    if (!reviewOpen) return;
    setReviewLoading(true);
    try {
      const result = await apiPatch<{
        id: string;
        registrationStatus: RegistrationStatus;
        registrationNote: string | null;
        registrationReviewedAt: string | null;
      }>(`/users/${id}/registration`, {
        action: reviewOpen,
        note: reviewNote.trim() || undefined,
      });
      setDetail((prev) => prev
        ? {
            ...prev,
            registrationStatus: result.registrationStatus,
            registrationNote: result.registrationNote,
            registrationReviewedAt: result.registrationReviewedAt,
          }
        : prev);
      setReviewOpen(null);
      setReviewNote('');
      message.success(t('users.registration.actionSuccess'));
    } catch (err) {
      message.error(labelledApiError(err, t('users.registration.actionError')));
    } finally {
      setReviewLoading(false);
    }
  };

  const initCoordEdit = (a: AdminUserDetail['addresses'][number]) => {
    setCoordEdits((prev) => ({
      ...prev,
      [a.id]: {
        lat: a.latitude != null ? String(a.latitude) : '',
        lng: a.longitude != null ? String(a.longitude) : '',
        saving: false,
      },
    }));
  };

  // Through the API's DaData lookup — the address processor the privacy
  // policy names; buyers' addresses never go to a geocoder abroad.
  const geocodeAddress = async (a: AdminUserDetail['addresses'][number]) => {
    const q = [a.city, a.street, a.building].filter(Boolean).join(', ');
    try {
      const { status, address } = await apiGet<AddressResolveResponse>('/addresses/resolve', { country: a.country, q });
      if (status === 'UNAVAILABLE') { message.warning(t('users.geocodeUnavailable')); return; }
      if (address?.latitude === undefined || address.longitude === undefined) { message.warning(t('users.geocodeNotFound')); return; }
      const { latitude, longitude } = address;
      setCoordEdits((prev) => ({
        ...prev,
        [a.id]: { lat: latitude.toFixed(6), lng: longitude.toFixed(6), saving: false },
      }));
    } catch (err) {
      message.error(labelledApiError(err, t('users.geocodeError')));
    }
  };

  const saveCoords = async (a: AdminUserDetail['addresses'][number]) => {
    const edit = coordEdits[a.id];
    if (!edit) return;
    const lat = edit.lat.trim() === '' ? null : parseFloat(edit.lat);
    const lng = edit.lng.trim() === '' ? null : parseFloat(edit.lng);
    if ((lat != null && isNaN(lat)) || (lng != null && isNaN(lng))) {
      message.error(t('users.invalidCoords'));
      return;
    }
    setCoordEdits((prev) => ({ ...prev, [a.id]: { ...prev[a.id], saving: true } }));
    try {
      await apiPatch(`/users/addresses/${a.id}/coordinates`, { latitude: lat, longitude: lng });
      setDetail((prev) => prev
        ? { ...prev, addresses: prev.addresses.map((x) => x.id === a.id ? { ...x, latitude: lat, longitude: lng } : x) }
        : prev);
      setCoordEdits((prev) => { const next = { ...prev }; delete next[a.id]; return next; });
      message.success(t('users.coordsSaved'));
    } catch (err) {
      message.error(labelledApiError(err, t('users.coordsSaveError')));
    } finally {
      setCoordEdits((prev) => prev[a.id] ? { ...prev, [a.id]: { ...prev[a.id], saving: false } } : prev);
    }
  };

  // ── Profile ──────────────────────────────────────────────────────────────────
  const profileTab = !detail ? null : (
    <Descriptions
      bordered
      size="small"
      column={1}
      labelStyle={{ width: 180, fontSize: 12, color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}
      contentStyle={{ fontSize: 13 }}
    >
      <Descriptions.Item label={t('users.colType')}>
        <Tag color={detail.accountType === 'COMPANY' ? 'blue' : 'gold'}>
          {detail.accountType === 'COMPANY' ? t('users.company') : t('users.individual')}
        </Tag>
      </Descriptions.Item>
      {detail.fullName && (
        <Descriptions.Item label={t('users.colName')}>{detail.fullName}</Descriptions.Item>
      )}
      {detail.companyName && (
        <Descriptions.Item label={t('users.company')}>{detail.companyName}</Descriptions.Item>
      )}
      {detail.legalName && (
        <Descriptions.Item label={t('users.drawer.legalName')}>{detail.legalName}</Descriptions.Item>
      )}
      {detail.inn && (
        <Descriptions.Item label={t('users.colInn')}>
          <span style={{ fontFamily: 'monospace' }}>{detail.inn}</span>
        </Descriptions.Item>
      )}
      {detail.kpp && (
        <Descriptions.Item label={t('users.drawer.kpp')}>
          <span style={{ fontFamily: 'monospace' }}>{detail.kpp}</span>
        </Descriptions.Item>
      )}
      {detail.ogrn && (
        <Descriptions.Item label={t('users.drawer.ogrn')}>
          <span style={{ fontFamily: 'monospace' }}>{detail.ogrn}</span>
        </Descriptions.Item>
      )}
      {detail.legalAddress && (
        <Descriptions.Item label={t('users.drawer.legalAddress')}>{detail.legalAddress}</Descriptions.Item>
      )}
      {detail.accountType === 'COMPANY' && (
        <Descriptions.Item label={t('users.drawer.companyCheck')}>
          {detail.companyVerifiedAt ? (
            <Tooltip title={`${detail.companySource ?? ''} · ${new Date(detail.companyVerifiedAt).toLocaleString('ru-RU')}`}>
              <Tag color="green">{t('users.drawer.verified')}</Tag>
            </Tooltip>
          ) : (
            <Tag color="orange">{t('users.drawer.unverified')}</Tag>
          )}
          {detail.companyStatus && detail.companyStatus !== 'ACTIVE' && (
            <Tag color="red">{detail.companyStatus}</Tag>
          )}
        </Descriptions.Item>
      )}
      {detail.country && (
        <Descriptions.Item label={t('users.drawer.country')}>
          {/* Name, not the flag emoji: Windows would render the emoji as "RU". */}
          {REGISTRATION_COUNTRIES.find((c) => c.code === detail.country)?.names[locale] ?? detail.country} ({detail.country})
        </Descriptions.Item>
      )}
      <Descriptions.Item label={t('users.colEmail')}>{detail.email}</Descriptions.Item>
      {detail.phone && (
        <Descriptions.Item label={t('users.colPhone')}>{formatPhone(detail.phone)}</Descriptions.Item>
      )}
      <Descriptions.Item label={t('users.drawer.registered')}>
        {new Date(detail.createdAt).toLocaleDateString('ru-RU', {
          day: '2-digit', month: '2-digit', year: 'numeric',
        })}
      </Descriptions.Item>
      <Descriptions.Item label={t('users.drawer.language')}>{detail.language}</Descriptions.Item>
      <Descriptions.Item label={t('users.drawer.currency')}>{detail.currency}</Descriptions.Item>
      <Descriptions.Item label={t('users.colStatus')}>
        {detail.isBlocked
          ? <Tag color="red">{t('users.statusBlocked')}</Tag>
          : <Tag color="green">{t('users.statusActive')}</Tag>}
      </Descriptions.Item>
      {detail.role === 'BUYER' && (
        <Descriptions.Item label={t('users.registration.colRegStatus')}>
          <RegistrationStatusTag status={detail.registrationStatus} />
        </Descriptions.Item>
      )}
      {detail.registrationNote && (
        <Descriptions.Item label={t('users.registration.note')}>
          {detail.registrationNote}
        </Descriptions.Item>
      )}
      {detail.registrationReviewedAt && (
        <Descriptions.Item label={t('users.registration.reviewedAt')}>
          {new Date(detail.registrationReviewedAt).toLocaleString(undefined, {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit',
          })}
        </Descriptions.Item>
      )}
    </Descriptions>
  );

  const shopPhotos = detail?.shopPhotos ?? [];
  const shopPhotosTab = !detail ? null : shopPhotos.length === 0
    ? <Empty description={t('users.registration.noPhotos')} style={{ padding: '40px 0' }} />
    : (
      <Image.PreviewGroup>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, paddingTop: 4 }}>
          {shopPhotos.map((p) => (
            <Image
              key={p.id}
              src={p.url}
              alt={`Shop photo ${p.sortOrder + 1}`}
              width={160}
              height={160}
              style={{ objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border-light)' }}
            />
          ))}
        </div>
      </Image.PreviewGroup>
    );

  // ── Addresses ─────────────────────────────────────────────────────────────────
  const addressesTab = !detail ? null : detail.addresses.length === 0
    ? <Empty description={t('users.drawer.noAddresses')} style={{ padding: '40px 0' }} />
    : (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {detail.addresses.map((a) => {
          const lines = [
            a.street
              ? `${a.street}${a.building ? `, ${a.building}` : ''}${a.apartment ? `, кв. ${a.apartment}` : ''}`
              : null,
            `${a.zipCode ? `${a.zipCode}, ` : ''}${a.city}`,
            a.country,
          ].filter(Boolean) as string[];

          const addressText = lines.join(', ');

          return (
            <div
              key={a.id}
              style={{
                border: '1px solid var(--border-light)',
                borderRadius: 8,
                padding: '10px 14px',
                background: a.isPrimary ? 'var(--bg-subtle, #fafafa)' : '#fff',
              }}
            >
              {/* Main row — everything on one line */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {/* Left: icon + label */}
                <EnvironmentOutlined style={{ color: 'var(--text-tertiary)', fontSize: 13, flexShrink: 0 }} />
                <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                  {a.label || a.city}{a.country ? `, ${a.country}` : ''}
                </span>
                {a.isPrimary && (
                  <Tag
                    icon={<StarFilled style={{ fontSize: 10 }} />}
                    color="gold"
                    style={{ fontSize: 11, lineHeight: '18px', padding: '0 6px', marginInlineEnd: 0, flexShrink: 0 }}
                  >
                    {t('users.drawer.primaryBadge')}
                  </Tag>
                )}

                {/* Address text */}
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{addressText}</span>

                {/* Right side: coordinates + actions */}
                <div style={{ marginInlineStart: 'auto', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  {coordEdits[a.id] ? (
                    <>
                      <Input
                        size="small"
                        placeholder={t('users.lat')}
                        value={coordEdits[a.id].lat}
                        onChange={(e) => setCoordEdits((prev) => ({ ...prev, [a.id]: { ...prev[a.id], lat: e.target.value } }))}
                        style={{ width: 110, fontFamily: 'monospace', fontSize: 11 }}
                      />
                      <Input
                        size="small"
                        placeholder={t('users.lng')}
                        value={coordEdits[a.id].lng}
                        onChange={(e) => setCoordEdits((prev) => ({ ...prev, [a.id]: { ...prev[a.id], lng: e.target.value } }))}
                        style={{ width: 110, fontFamily: 'monospace', fontSize: 11 }}
                      />
                      <Button size="small" onClick={() => geocodeAddress(a)}>
                        {t('users.geocode')}
                      </Button>
                      <Button size="small" type="primary" loading={coordEdits[a.id].saving} onClick={() => saveCoords(a)}>
                        {t('common.save')}
                      </Button>
                      <Button size="small" onClick={() => setCoordEdits((prev) => { const next = { ...prev }; delete next[a.id]; return next; })}>
                        ✕
                      </Button>
                    </>
                  ) : (
                    <>
                      {a.latitude != null && a.longitude != null ? (
                        <span style={{ fontSize: 11, color: 'var(--text-tertiary)', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                          {a.latitude.toFixed(5)}, {a.longitude.toFixed(5)}
                        </span>
                      ) : (
                        <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{t('users.noCoords')}</span>
                      )}
                      {canChange && (
                        <Button type="link" size="small" style={{ padding: 0, fontSize: 11 }} onClick={() => initCoordEdit(a)}>
                          {t('users.editCoords')}
                        </Button>
                      )}
                      <a
                        href="#"
                        onClick={(e) => { e.preventDefault(); openMap(a); }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#1677ff', textDecoration: 'none' }}
                      >
                        <EnvironmentOutlined />
                        {t('users.openOnMap')}
                      </a>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );

  // ── Cart ──────────────────────────────────────────────────────────────────────
  const cartTotal = cart.reduce((s, i) => s + i.total, 0);

  const cartColumns = [
    {
      title: t('users.drawer.colProduct'),
      key: 'product',
      render: (_: unknown, item: AdminUserCartItem) => (
        <div>
          <div style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
            {item.productName}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
            {item.productSku}
          </div>
        </div>
      ),
    },
    {
      title: t('users.drawer.colQty'),
      dataIndex: 'quantity',
      key: 'quantity',
      width: 70,
      align: 'end' as const,
      render: (q: number) => <span style={{ fontSize: 13 }}>{q}</span>,
    },
    {
      title: t('users.drawer.colPrice'),
      dataIndex: 'unitPrice',
      key: 'unitPrice',
      width: 130,
      align: 'end' as const,
      // Cart lines are catalog prices: yuan until an order converts them.
      render: (p: number) => (
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          {p.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ¥
        </span>
      ),
    },
    {
      title: t('users.drawer.colSubtotal'),
      dataIndex: 'total',
      key: 'total',
      width: 130,
      align: 'end' as const,
      render: (v: number) => (
        <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>
          {v.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ¥
        </span>
      ),
    },
  ];

  const cartTab = cart.length === 0
    ? <Empty description={t('users.drawer.emptyCart')} style={{ padding: '40px 0' }} />
    : (
      <>
        <Table
          dataSource={cart}
          columns={cartColumns}
          rowKey="id"
          size="small"
          pagination={false}
        />
        <div style={{
          display: 'flex', justifyContent: 'flex-end', alignItems: 'center',
          gap: 8, marginTop: 12, paddingTop: 12,
          borderTop: '1px solid var(--border-light)',
        }}>
          <span style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>
            {t('users.drawer.cartTotal')}:
          </span>
          <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
            {cartTotal.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ¥
          </span>
        </div>
      </>
    );

  // ── Orders ────────────────────────────────────────────────────────────────────
  const orderColumns = [
    {
      title: 'Заказ',
      dataIndex: 'orderNumber',
      key: 'orderNumber',
      render: (n: string) => (
        <span style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{n}</span>
      ),
    },
    {
      title: 'Дата заказа',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 140,
      render: (d: string) => (
        <span style={{ fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
          {new Date(d).toLocaleString('ru-RU', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit',
          })}
        </span>
      ),
    },
    {
      title: 'Статус заказа',
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (s: string) => (
        <Tag color={STATUS_COLOR[s] ?? 'default'}>
          {t(`orders.statusLabels.${s}` as Parameters<typeof t>[0]) || s}
        </Tag>
      ),
    },
    {
      title: 'Статус оплаты',
      dataIndex: 'paymentStatus',
      key: 'paymentStatus',
      width: 130,
      render: (s: string) => (
        <Tag color={PAYMENT_COLOR[s] ?? 'default'}>
          {t(`orders.paymentStatus.${s}` as Parameters<typeof t>[0]) || s}
        </Tag>
      ),
    },
    {
      title: 'Сумма заказа',
      dataIndex: 'total',
      key: 'total',
      width: 140,
      align: 'end' as const,
      render: (v: number) => (
        <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>
          {v.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽
        </span>
      ),
    },
    {
      key: 'open',
      width: 48,
      render: (_: unknown, o: OrderListItem) => (
        <Tooltip title={t('users.drawer.openOrder')}>
          <Button
            type="text"
            size="small"
            icon={<ArrowRightOutlined className="rtl-mirror" />}
            onClick={(e) => { e.stopPropagation(); window.open(`/orders/${o.id}`, '_blank'); }}
          />
        </Tooltip>
      ),
    },
  ];

  const ordersTab = orders.length === 0
    ? <Empty description={t('users.drawer.noOrders')} style={{ padding: '40px 0' }} />
    : (
      <Table
        dataSource={orders}
        columns={orderColumns}
        rowKey="id"
        size="small"
        pagination={{ pageSize: 20, showSizeChanger: false }}
        onRow={(o) => ({ onClick: () => window.open(`/orders/${o.id}`, '_blank'), style: { cursor: 'pointer' } })}
      />
    );

  // ── Tabs ──────────────────────────────────────────────────────────────────────
  const tabItems = [
    {
      key: 'profile',
      label: t('users.drawer.profile'),
      children: <div style={{ paddingTop: 16 }}>{profileTab}</div>,
    },
    ...(detail?.role === 'BUYER'
      ? [{
          key: 'shopPhotos',
          label: shopPhotos.length
            ? `${t('users.registration.shopPhotos')} (${shopPhotos.length})`
            : t('users.registration.shopPhotos'),
          children: <div style={{ paddingTop: 16 }}>{shopPhotosTab}</div>,
        }]
      : []),
    {
      key: 'addresses',
      label: detail ? `${t('users.drawer.addresses')} (${detail.addresses.length})` : t('users.drawer.addresses'),
      children: <div style={{ paddingTop: 16 }}>{addressesTab}</div>,
    },
    {
      key: 'cart',
      label: cart.length ? `${t('users.drawer.cart')} (${cart.length})` : t('users.drawer.cart'),
      children: <div style={{ paddingTop: 16 }}>{cartTab}</div>,
    },
    {
      key: 'orders',
      label: orders.length ? `${t('users.drawer.orders')} (${orders.length})` : t('users.drawer.orders'),
      children: <div style={{ paddingTop: 16 }}>{ordersTab}</div>,
    },
  ];

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <Button
          type="text"
          icon={<ArrowLeftOutlined className="rtl-mirror" />}
          onClick={() => router.push('/users')}
          style={{ color: 'var(--text-tertiary)', padding: '4px 8px', flexShrink: 0 }}
        />
        {loading || !detail ? (
          <span style={{ fontSize: 20, fontWeight: 600, color: 'var(--text-primary)' }}>
            {t('users.title')}
          </span>
        ) : (
          <>
            <span style={{ fontSize: 20, fontWeight: 600, color: 'var(--text-primary)' }}>
              {displayName}
            </span>
            <Tag color={detail.accountType === 'COMPANY' ? 'blue' : 'gold'} style={{ marginInlineEnd: 0 }}>
              {detail.accountType === 'COMPANY' ? t('users.company') : t('users.individual')}
            </Tag>
            {isDeleted
              ? (
                <Tooltip title={t('regions.deletedAccountHint')}>
                  <Tag color="default" style={{ marginInlineEnd: 0 }}>{t('regions.deletedAccount')}</Tag>
                </Tooltip>
              )
              : detail.isBlocked
                ? <Tag color="red" style={{ marginInlineEnd: 0 }}>{t('users.statusBlocked')}</Tag>
                : <Tag color="green" style={{ marginInlineEnd: 0 }}>{t('users.statusActive')}</Tag>}
            {detail.role === 'BUYER' && (
              <RegistrationStatusTag status={detail.registrationStatus} />
            )}
            {detail.email && detail.email !== displayName && (
              <span style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>{detail.email}</span>
            )}

            <CountryTag country={region} />

            {/* Action buttons — pushed to the right */}
            <div style={{ marginInlineStart: 'auto', display: 'flex', gap: 8, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {canReview && (
                <>
                  <Button
                    icon={<CheckOutlined />}
                    size="small"
                    type="primary"
                    onClick={() => openReview('APPROVE')}
                  >
                    {t('users.registration.approve')}
                  </Button>
                  <Button
                    icon={<ReloadOutlined />}
                    size="small"
                    onClick={() => openReview('REQUEST_RESUBMIT')}
                  >
                    {t('users.registration.requestResubmit')}
                  </Button>
                  <Button
                    icon={<CloseOutlined />}
                    size="small"
                    danger
                    onClick={() => openReview('REJECT')}
                  >
                    {t('users.registration.reject')}
                  </Button>
                </>
              )}
              {canChat && (
                <Button
                  icon={<MessageOutlined />}
                  size="small"
                  type={canReview ? 'default' : 'primary'}
                  onClick={() => router.push(`/chat?buyer=${encodeURIComponent(detail.id)}`)}
                >
                  {t('chat.write')}
                </Button>
              )}
              {canChange ? (
                <>
                  <Tooltip title={t('users.resetPassword')}>
                    <Button
                      icon={<KeyOutlined />}
                      size="small"
                      loading={actionLoading}
                      onClick={handleResetPassword}
                    >
                      {t('users.resetPassword')}
                    </Button>
                  </Tooltip>
                  <Button
                    icon={detail.isBlocked ? <UnlockOutlined /> : <LockOutlined />}
                    size="small"
                    danger={!detail.isBlocked}
                    loading={actionLoading}
                    onClick={handleBlock}
                  >
                    {detail.isBlocked ? t('users.unblock') : t('users.block')}
                  </Button>
                </>
              ) : isDeleted ? null : (
                <span style={{ fontSize: 12, alignSelf: 'center', color: 'var(--text-tertiary)' }}>
                  {t('regions.otherRegionBuyer')}
                </span>
              )}
            </div>
          </>
        )}
      </div>

      {/* Content */}
      {loading
        ? (
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 80 }}>
            <Spin size="large" />
          </div>
        )
        : unavailable || !detail
        ? (
          <Card size="small" style={{ border: '1px solid var(--border-light)' }}>
            <Empty description={t('regions.userUnavailable')} style={{ padding: '40px 0' }} />
          </Card>
        )
        : (
          <Card
            size="small"
            style={{ border: '1px solid var(--border-light)' }}
            styles={{ body: { padding: '0 16px 20px' } }}
          >
            <Tabs items={tabItems} />
          </Card>
        )}

      <Modal
        open={!!reviewOpen}
        title={
          reviewOpen === 'APPROVE'
            ? t('users.registration.approveConfirm')
            : reviewOpen === 'REJECT'
              ? t('users.registration.rejectConfirm')
              : t('users.registration.resubmitConfirm')
        }
        okText={
          reviewOpen === 'APPROVE'
            ? t('users.registration.approve')
            : reviewOpen === 'REJECT'
              ? t('users.registration.reject')
              : t('users.registration.requestResubmit')
        }
        okButtonProps={{
          danger: reviewOpen === 'REJECT',
          type: reviewOpen === 'APPROVE' ? 'primary' : reviewOpen === 'REJECT' ? 'primary' : 'default',
        }}
        confirmLoading={reviewLoading}
        onOk={submitReview}
        onCancel={() => { setReviewOpen(null); setReviewNote(''); }}
        destroyOnClose
      >
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
          {t('users.registration.noteHint')}
        </p>
        <Input.TextArea
          rows={4}
          maxLength={1000}
          showCount
          value={reviewNote}
          onChange={(e) => setReviewNote(e.target.value)}
          placeholder={t('users.registration.notePlaceholder')}
        />
      </Modal>
    </div>
  );
}
