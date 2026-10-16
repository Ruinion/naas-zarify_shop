'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, App, Spin, Tabs } from 'antd';
import type { DeliveryRateDto, DeliveryZoneDto, WarehouseDto } from '@zarify/shared-types';
import { apiGet, labelledApiError } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import RatesTab from '@/components/delivery/RatesTab';
import ZonesTab from '@/components/delivery/ZonesTab';
import WarehousesTab from '@/components/delivery/WarehousesTab';
import type { DeliveryData } from '@/components/delivery/shared';

/**
 * Delivery prices: warehouses (where goods leave from) × zones (where they
 * go) × transport. The three tabs share one load so an edit on one tab is
 * reflected on the others.
 */
export default function DeliveryPage() {
  const { t } = useAdminI18n();
  const { message } = App.useApp();
  const [data, setData] = useState<DeliveryData | null>(null);
  const [tab, setTab] = useState('rates');

  const load = useCallback(async () => {
    try {
      const [warehouses, zones, rates] = await Promise.all([
        apiGet<WarehouseDto[]>('/warehouses'),
        apiGet<DeliveryZoneDto[]>('/delivery/zones'),
        apiGet<DeliveryRateDto[]>('/delivery/rates'),
      ]);
      setData({ warehouses, zones, rates });
    } catch (err) {
      message.error(labelledApiError(err, t('delivery.loadFailed')));
    }
  }, [message, t]);

  useEffect(() => {
    void load();
  }, [load]);

  // A brand-new shop has nothing yet: walk the owner through it in order.
  useEffect(() => {
    if (!data) return;
    if (data.warehouses.length === 0) setTab('warehouses');
    else if (data.zones.length === 0) setTab('zones');
  }, [data]);

  return (
    <>
      <div className="page-header">
        <h1>{t('delivery.title')}</h1>
      </div>
      <Alert type="info" showIcon message={t('delivery.intro')} style={{ marginBottom: 16 }} />
      {!data ? (
        <Spin />
      ) : (
        <Tabs
          activeKey={tab}
          onChange={setTab}
          items={[
            { key: 'rates', label: t('delivery.tabRates'), children: <RatesTab data={data} onChanged={load} /> },
            { key: 'zones', label: t('delivery.tabZones'), children: <ZonesTab data={data} onChanged={load} /> },
            { key: 'warehouses', label: t('delivery.tabWarehouses'), children: <WarehousesTab data={data} onChanged={load} /> },
          ]}
        />
      )}
    </>
  );
}
