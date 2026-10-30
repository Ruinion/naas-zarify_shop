'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  App, Button, Card, Col, Dropdown,
  Row, Space, Spin, Table, Tag, Tooltip,
} from 'antd';
import type { MenuProps } from 'antd';
import type React from 'react';
import {
  ArrowLeftOutlined, ArrowRightOutlined,
  DownOutlined, MoreOutlined, StopOutlined,
} from '@ant-design/icons';
import { MapPin, Truck } from 'lucide-react';
import type { OrderDetail, OrderItemView } from '@zarify/shared-types';
import { apiGet, apiPatch, apiErrorMessage, labelledApiError } from '@/lib/api';
import { intlLocale, useAdminI18n } from '@/lib/i18n';
import { STAGE_COLORS } from '@/lib/payments';
import { PaymentsPanel } from '@/components/payments/PaymentsPanel';

function openOrderMap(addr: NonNullable<OrderDetail['addressFull']>, addressText: string) {
  if (addr.latitude != null && addr.longitude != null) {
    window.open(
      `https://yandex.ru/maps/?ll=${addr.longitude},${addr.latitude}&z=17&pt=${addr.longitude},${addr.latitude},pm2rdm`,
      '_blank',
    );
  } else {
    window.open(`https://yandex.ru/maps/?text=${encodeURIComponent(addressText)}`, '_blank');
  }
}

const STATUS_COLORS: Record<string, string> = {
  NEW: 'gold', CONFIRMED: 'geekblue', PAID: 'blue', PROCESSING: 'orange',
  SHIPPED: 'cyan', DELIVERED: 'green', CANCELLED: 'red',
};

// Next fulfilment step. NEW → CONFIRMED happens in the payments panel (it
// needs a final price) and CONFIRMED → PAID follows from the money arriving.
const ORDER_WORKFLOW_NEXT: Record<string, string | null> = {
  NEW: null, CONFIRMED: 'PROCESSING', PAID: 'PROCESSING',
  PROCESSING: 'SHIPPED', SHIPPED: 'DELIVERED', DELIVERED: null, CANCELLED: null,
};

// Statuses a manager may set by hand (the API refuses NEW, CONFIRMED and PAID,
// moves a NEW order only to CANCELLED, and never reopens a cancelled one).
const MANUAL_STATUSES = ['PROCESSING', 'SHIPPED', 'DELIVERED'];

// CSS styles matching Ant Design preset tag colours
const ANT_BTN_STYLE: Record<string, React.CSSProperties> = {
  gold:   { color: '#d48806', borderColor: '#faad14', background: '#fffbe6' },
  blue:   { color: '#1677ff', borderColor: '#91caff', background: '#e6f4ff' },
  orange: { color: '#d46b08', borderColor: '#ffd591', background: '#fff7e6' },
  cyan:   { color: '#08979c', borderColor: '#87e8de', background: '#e6fffb' },
  green:  { color: '#389e0d', borderColor: '#b7eb8f', background: '#f6ffed' },
  red:    { color: '#cf1322', borderColor: '#ffccc7', background: '#fff2f0' },
};

function formatRub(v: number): string {
  const int = Math.floor(v);
  const dec = Math.round((v - int) * 100);
  const intStr = int.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return dec > 0 ? `${intStr}.${String(dec).padStart(2, '0')} ₽` : `${intStr} ₽`;
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { message } = App.useApp();
  const { t, locale } = useAdminI18n();

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const statusLabels: Record<string, string> = {
    NEW: t('orders.statusLabels.NEW'),
    CONFIRMED: t('orders.statusLabels.CONFIRMED'),
    PAID: t('orders.statusLabels.PAID'),
    PROCESSING: t('orders.statusLabels.PROCESSING'),
    SHIPPED: t('orders.statusLabels.SHIPPED'),
    DELIVERED: t('orders.statusLabels.DELIVERED'),
    CANCELLED: t('orders.statusLabels.CANCELLED'),
  };

  const deliveryLabels: Record<string, string> = {
    TRUCK: t('orders.deliveryLabels.TRUCK'),
    RAILWAY: t('orders.deliveryLabels.RAILWAY'),
    AIR: t('orders.deliveryLabels.AIR'),
  };

  const countryLabels: Record<string, string> = {
    RU: t('orders.countryLabels.RU'),
    BY: t('orders.countryLabels.BY'),
    TR: t('orders.countryLabels.TR'),
  };

  useEffect(() => {
    apiGet<OrderDetail>(`/orders/${id}`)
      .then(setOrder)
      .catch((err) => message.error(labelledApiError(err, t('orders.loadError'))))
      .finally(() => setLoading(false));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeStatus = async (status: string) => {
    if (!order) return;
    try {
      await apiPatch(`/orders/${order.id}/status`, { status });
      const updated = await apiGet<OrderDetail>(`/orders/${order.id}`);
      setOrder(updated);
      message.success(`${t('orders.statusChanged')} ${statusLabels[status]}`);
    } catch (err: unknown) {
      message.error(apiErrorMessage(err, t('orders.statusChangeError')));
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!order) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
        {t('orders.loadError')}
      </div>
    );
  }

  const addr = order.addressFull;

  const addrLines: string[] = [];
  if (addr?.zipCode) addrLines.push(addr.zipCode);
  if (addr?.city) addrLines.push(addr.city);
  if (addr?.street) addrLines.push(addr.street);
  if (addr?.building) addrLines.push(`${t('orders.addressBuilding')} ${addr.building}`);
  if (addr?.apartment) addrLines.push(`${t('orders.addressApartment')} ${addr.apartment}`);

  return (
    <div style={{ padding: '24px 0' }}>

      {/* ── Page header ── */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexWrap: 'wrap', gap: 12, marginBottom: 24,
      }}>
        <Space size={12} align="center">
          <Button
            icon={<ArrowLeftOutlined className="rtl-mirror" />}
            type="text"
            onClick={() => router.back()}
          />
          <span style={{ fontWeight: 700, fontSize: 20 }}>
            {t('orders.order')} {order.orderNumber}
          </span>
          <Tag color={STATUS_COLORS[order.status]}>{statusLabels[order.status]}</Tag>
          <Tag color={STAGE_COLORS[order.payment.stage]}>
            {t(`payments.stage.${order.payment.stage}`)}
          </Tag>
          <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
            {new Date(order.createdAt).toLocaleString(intlLocale(locale))}
          </span>
        </Space>

        {/* ── Fulfilment actions (money lives in the payments panel) ── */}
        {(() => {
          const nextOrder = ORDER_WORKFLOW_NEXT[order.status] ?? null;
          // A NEW order has no final price yet: fulfilment starts after the
          // confirmation in the payments panel (the API refuses it too).
          const canMoveByHand = !['NEW', 'DELIVERED', 'CANCELLED'].includes(order.status);

          const orderDropdownItems: MenuProps['items'] = MANUAL_STATUSES.map((s) => ({
            key: s,
            disabled: s === order.status,
            label: (
              <span style={s !== order.status ? { color: ANT_BTN_STYLE[STATUS_COLORS[s]]?.color } : {}}>
                {statusLabels[s]}
              </span>
            ),
            onClick: () => s !== order.status && changeStatus(s),
          }));

          const moreItems: MenuProps['items'] = order.status !== 'CANCELLED' ? [{
            key: 'cancel',
            label: statusLabels['CANCELLED'],
            icon: <StopOutlined />,
            danger: true,
            onClick: () => changeStatus('CANCELLED'),
          }] : [];

          const orderBtnStyle = nextOrder ? ANT_BTN_STYLE[STATUS_COLORS[nextOrder]] : {};

          return (
            <Space size={8}>
              {/* Order status split button */}
              <Space.Compact size="small">
                <Button
                  icon={<ArrowRightOutlined className="rtl-mirror" />}
                  disabled={!nextOrder}
                  style={orderBtnStyle}
                  onClick={() => nextOrder && changeStatus(nextOrder)}
                >
                  {nextOrder ? statusLabels[nextOrder] : statusLabels[order.status]}
                </Button>
                <Dropdown menu={{ items: orderDropdownItems }} trigger={['click']}>
                  <Button icon={<DownOutlined />} disabled={!canMoveByHand} style={orderBtnStyle} />
                </Dropdown>
              </Space.Compact>

              {/* More — always visible */}
              <Dropdown menu={{ items: moreItems }} trigger={['click']}>
                <Button size="small" icon={<MoreOutlined />} />
              </Dropdown>
            </Space>
          );
        })()}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* ── Buyer + Financial summary ── */}
        <Row gutter={16}>
          <Col xs={24} lg={12}>
            {(() => {
              const b = order.buyer;
              const isCompany = !!(b?.companyName || b?.legalName || b?.inn);
              const labelSt: React.CSSProperties = {
                fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 2, display: 'block',
              };
              const valueSt: React.CSSProperties = {
                fontSize: 13, color: 'var(--text-secondary)', minHeight: 20, display: 'block',
              };
              const fieldSt: React.CSSProperties = {
                padding: '10px 16px', borderBottom: '1px solid var(--border-light)',
              };
              const rowSt: React.CSSProperties = { display: 'grid', gridTemplateColumns: '1fr 1fr' };
              const empty = (label: string) => (
                <span style={{ color: 'var(--text-tertiary)' }}>—</span>
              );
              return (
                <Card
                  size="small"
                  title={
                    <span>
                      {t('orders.customer')}
                      <span style={{
                        marginInlineStart: 8, fontSize: 11, fontWeight: 400,
                        color: 'var(--text-tertiary)',
                        background: 'rgba(0,0,0,0.04)',
                        borderRadius: 4, padding: '1px 6px',
                      }}>
                        {isCompany ? t('orders.buyerCompany') : t('orders.buyerIndividual')}
                      </span>
                    </span>
                  }
                  style={{ border: '1px solid var(--border-light)', height: '100%' }}
                  styles={{ body: { padding: 0 } }}
                >
                  {b?.deleted ? (
                    <div style={{ ...fieldSt, background: 'rgba(255, 77, 79, 0.06)' }}>
                      <span style={{ ...valueSt, color: 'var(--text-primary)', fontWeight: 500 }}>
                        {t('regions.deletedAccount')}
                      </span>
                      <span style={{ ...labelSt, marginTop: 2, marginBottom: 0 }}>{t('regions.deletedAccountHint')}</span>
                    </div>
                  ) : null}

                  {/* Email — always, full width */}
                  <div style={fieldSt}>
                    <span style={labelSt}>{t('orders.buyerEmail')}</span>
                    <span style={valueSt}>
                      {b?.email
                        ? <a href={`mailto:${b.email}`} style={{ color: 'var(--text-secondary)' }}>{b.email}</a>
                        : empty('email')}
                    </span>
                  </div>

                  {isCompany ? (
                    <>
                      {/* Company: Company name + Legal name */}
                      <div style={rowSt}>
                        <div style={{ ...fieldSt, borderInlineEnd: '1px solid var(--border-light)' }}>
                          <span style={labelSt}>{t('orders.buyerCompanyName')}</span>
                          <span style={valueSt}>{b?.companyName || empty('companyName')}</span>
                        </div>
                        <div style={fieldSt}>
                          <span style={labelSt}>{t('orders.buyerLegalName')}</span>
                          <span style={valueSt}>{b?.legalName || empty('legalName')}</span>
                        </div>
                      </div>
                      {/* Company: INN + KPP */}
                      <div style={rowSt}>
                        <div style={{ ...fieldSt, borderInlineEnd: '1px solid var(--border-light)' }}>
                          <span style={labelSt}>{t('orders.buyerInn')}</span>
                          <span style={valueSt}>{b?.inn || empty('inn')}</span>
                        </div>
                        <div style={fieldSt}>
                          <span style={labelSt}>{t('orders.buyerKpp')}</span>
                          <span style={valueSt}>{b?.kpp || empty('kpp')}</span>
                        </div>
                      </div>
                      {/* Company: Contact name + Phone */}
                      <div style={rowSt}>
                        <div style={{ padding: '10px 16px', borderInlineEnd: '1px solid var(--border-light)' }}>
                          <span style={labelSt}>{t('orders.buyerFullName')}</span>
                          <span style={valueSt}>{b?.fullName || empty('fullName')}</span>
                        </div>
                        <div style={{ padding: '10px 16px' }}>
                          <span style={labelSt}>{t('orders.buyerPhone')}</span>
                          <span style={valueSt}>{b?.phone || empty('phone')}</span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Individual: Full name + Phone */}
                      <div style={rowSt}>
                        <div style={{ padding: '10px 16px', borderInlineEnd: '1px solid var(--border-light)' }}>
                          <span style={labelSt}>{t('orders.buyerFullName')}</span>
                          <span style={valueSt}>{b?.fullName || empty('fullName')}</span>
                        </div>
                        <div style={{ padding: '10px 16px' }}>
                          <span style={labelSt}>{t('orders.buyerPhone')}</span>
                          <span style={valueSt}>{b?.phone || empty('phone')}</span>
                        </div>
                      </div>
                    </>
                  )}
                </Card>
              );
            })()}
          </Col>

          <Col xs={24} lg={12}>
            <Card
              size="small"
              title={t('orders.orderCostTitle')}
              style={{ border: '1px solid var(--border-light)' }}
              styles={{ body: { padding: 0 } }}
            >
              {/* Products cost + Delivery cost */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderTop: '1px solid var(--border-light)' }}>
                <div style={{ padding: '10px 16px', borderInlineEnd: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 2 }}>
                    {t('orders.productsCost')}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {formatRub(order.subtotal)}
                  </div>
                  {order.catalogRate ? (
                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>
                      {t('orders.catalogRate').replace('{rate}', String(order.catalogRate))}
                    </div>
                  ) : null}
                </div>
                <div style={{ padding: '10px 16px' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 2 }}>
                    {t('orders.deliveryCost')}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {formatRub(order.deliveryCost)}
                  </div>
                </div>
              </div>

              {/* How the delivery was priced: zone + one shipment per warehouse */}
              {order.deliveryBreakdown && (
                <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 4 }}>
                    {t('delivery.shipments')} · {order.deliveryBreakdown.zoneName}
                  </div>
                  {order.deliveryBreakdown.shipments.map((s) => (
                    <div key={s.warehouseId} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                      <span>
                        {s.warehouseName} ({s.warehouseCountry}) · {s.weightKg} кг · {s.volumeM3} м³
                        {s.transitDaysMin !== null || s.transitDaysMax !== null
                          ? ` · ${s.transitDaysMin ?? '?'}–${s.transitDaysMax ?? '?'} ${t('delivery.days')}`
                          : ''}
                      </span>
                      <span style={{ whiteSpace: 'nowrap' }}>{formatRub(s.cost)}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Paid at (optional) */}
              {order.paidAt && (
                <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border-light)', fontSize: 12, color: 'var(--text-tertiary)' }}>
                  {t('orders.paidAt')}: {new Date(order.paidAt).toLocaleString(intlLocale(locale))}
                </div>
              )}

              {/* Total: the checkout estimate until a manager fixes the final price */}
              <div style={{
                padding: '12px 16px',
                borderTop: '1px solid var(--border-light)',
                display: 'flex', alignItems: 'baseline', justifyContent: 'space-between',
              }}>
                <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  {order.payment.finalTotal !== null
                    ? t('payments.finalTotal')
                    : t('payments.estimatedTotal')}
                </span>
                <span style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)' }}>
                  {formatRub(order.payment.finalTotal ?? order.total)}
                </span>
              </div>
            </Card>
          </Col>
        </Row>

        {/* ── Payments: stage, deposit, final price, attempts and actions ── */}
        <PaymentsPanel order={order} onChange={setOrder} />

        {/* ── Delivery + Address ── */}
        {(order.deliveryType || order.addressFull) && (() => {
          const totalWeight = (order.items ?? []).reduce((sum, item) =>
            item.weightKg != null ? sum + item.weightKg * item.quantity : sum, 0);
          const totalVolume = (order.items ?? []).reduce((sum, item) =>
            item.volumeM3 != null ? sum + item.volumeM3 * item.quantity : sum, 0);
          const countryName = countryLabels[order.country] ?? null;
          const fullAddrLine = [countryName, ...addrLines].filter(Boolean).join(', ');

          const colStyle: React.CSSProperties = {
            display: 'flex', alignItems: 'flex-start', gap: 10, padding: '14px 16px',
          };
          const labelStyle: React.CSSProperties = {
            fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 3,
          };
          const valueStyle: React.CSSProperties = {
            fontSize: 13, color: 'var(--text-secondary)',
          };

          return (
            <Card
              size="small"
              title={t('orders.delivery')}
              style={{ border: '1px solid var(--border-light)' }}
              styles={{ body: { padding: 0 } }}
            >
            <div style={{
              display: 'grid', gridTemplateColumns: '2fr 1.2fr 1fr',
              borderTop: '1px solid var(--border-light)',
            }}>
              {/* Col 1 — Address */}
              <div style={colStyle}>
                <MapPin size={14} style={{ color: 'var(--text-tertiary)', marginTop: 2, flexShrink: 0 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={labelStyle}>{t('orders.address')}</div>
                  {addr?.label && (
                    <Tag color="default" style={{ marginBottom: 2, fontSize: 11 }}>{addr.label}</Tag>
                  )}
                  <div style={valueStyle}>
                    {fullAddrLine || <span style={{ color: 'var(--text-tertiary)' }}>—</span>}
                  </div>
                  {addr && (
                    <a
                      href="#"
                      onClick={(e) => { e.preventDefault(); openOrderMap(addr, fullAddrLine); }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4, fontSize: 11, color: '#1677ff', textDecoration: 'none' }}
                    >
                      <MapPin size={12} />
                      Открыть на карте
                    </a>
                  )}
                </div>
              </div>

              {/* Col 2 — Composition */}
              <div style={{ ...colStyle, borderInlineStart: '1px solid var(--border-light)', flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{t('orders.orderParams')}</div>
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'baseline' }}>
                  <span style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>
                    {t('orders.productsQty')}{' '}
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{(order.items ?? []).length}</span>{' '}
                    {t('orders.pcs')}
                  </span>
                  {totalWeight > 0 && (
                    <span style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>
                      {t('orders.weightLabel')}{' '}
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{totalWeight.toFixed(2)}</span>{' '}
                      {t('orders.kg')}
                    </span>
                  )}
                  {totalVolume > 0 && (
                    <span style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>
                      {t('orders.volumeLabel')}{' '}
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{totalVolume.toFixed(3)}</span>{' '}
                      {t('orders.m3')}
                    </span>
                  )}
                </div>
              </div>

              {/* Col 3 — Delivery type */}
              <div style={{ ...colStyle, borderInlineStart: '1px solid var(--border-light)' }}>
                <Truck size={14} style={{ color: 'var(--text-tertiary)', marginTop: 2, flexShrink: 0 }} />
                <div>
                  <div style={labelStyle}>{t('orders.deliveryType')}</div>
                  <div style={valueStyle}>{deliveryLabels[order.deliveryType]}</div>
                  {order.trackingNumber && (
                    <div style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>
                      {order.trackingNumber}
                    </div>
                  )}
                </div>
              </div>
            </div>
            </Card>
          );
        })()}

        {/* ── Products table ── */}
        <Card
          size="small"
          title={t('orders.items')}
          style={{ border: '1px solid var(--border-light)' }}
        >
          <Table
            dataSource={order.items}
            rowKey="id"
            size="small"
            pagination={false}
            columns={[
              {
                title: t('orders.product'),
                dataIndex: 'name',
                render: (name: string, item: OrderItemView) => (
                  <div>
                    <div style={{ fontWeight: 500 }}>{name}</div>
                    {item.variantLabel && (
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        {item.variantLabel}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                title: t('orders.sku'),
                dataIndex: 'sku',
                width: 160,
                render: (sku: string) => (
                  <span style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--text-secondary)' }}>
                    {sku}
                  </span>
                ),
              },
              {
                title: t('orders.pricePerUnit'),
                dataIndex: 'unitPrice',
                width: 140,
                align: 'end' as const,
                render: (v: number) => formatRub(v),
              },
              {
                title: t('orders.qty'),
                dataIndex: 'quantity',
                width: 60,
                align: 'center' as const,
              },
              {
                title: t('orders.total'),
                dataIndex: 'total',
                width: 140,
                align: 'end' as const,
                render: (v: number) => (
                  <span style={{ fontWeight: 600 }}>{formatRub(v)}</span>
                ),
              },
            ]}
            summary={() => (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0} colSpan={3} />
                <Table.Summary.Cell index={3} align="right" colSpan={2}>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>
                    {t('orders.total')}: {formatRub(order.total)}
                  </span>
                </Table.Summary.Cell>
              </Table.Summary.Row>
            )}
          />
        </Card>

      </div>
    </div>
  );
}
