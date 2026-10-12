import type { DeliveryRateDto, DeliveryType, DeliveryZoneDto, WarehouseDto } from '@zarify/shared-types';

export const DELIVERY_TYPES: { value: DeliveryType; labelKey: string; icon: string }[] = [
  { value: 'AIR' as DeliveryType, labelKey: 'delivery.air', icon: '✈️' },
  { value: 'TRUCK' as DeliveryType, labelKey: 'delivery.truck', icon: '🚛' },
  { value: 'RAILWAY' as DeliveryType, labelKey: 'delivery.railway', icon: '🚂' },
];

export const DESTINATIONS = [
  { value: 'RU', label: '🇷🇺 Россия' },
  { value: 'BY', label: '🇧🇾 Беларусь' },
  { value: 'TR', label: '🇹🇷 Türkiye' },
] as const;

export const countryLabel = (code: string): string =>
  DESTINATIONS.find((d) => d.value === code)?.label ?? code;

export interface DeliveryData {
  warehouses: WarehouseDto[];
  zones: DeliveryZoneDto[];
  rates: DeliveryRateDto[];
}

/** `{n}`-style placeholders; the admin i18n has no interpolation of its own. */
export const fill = (template: string, values: Record<string, string | number>): string =>
  Object.entries(values).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), template);

// ─── CSV (one row per rate; names, not ids, so it can be edited in Excel) ───

const CSV_HEADER = [
  'warehouse', 'zone', 'country', 'transport',
  'rate_per_kg', 'rate_per_m3', 'fixed_fee', 'min_charge', 'days_min', 'days_max',
];

const csvCell = (v: string | number | null): string => {
  const s = v === null ? '' : String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function ratesToCsv({ warehouses, zones, rates }: DeliveryData): string {
  const rows = rates.map((r) => {
    const w = warehouses.find((x) => x.id === r.warehouseId);
    const z = zones.find((x) => x.id === r.zoneId);
    return [w?.name ?? r.warehouseId, z?.name ?? r.zoneId, z?.country ?? '', r.deliveryType,
      r.ratePerKg, r.ratePerM3, r.fixedFee, r.minCharge, r.transitDaysMin, r.transitDaysMax];
  });
  // BOM + ";" so Excel with a Russian locale opens it in columns.
  return '﻿' + [CSV_HEADER, ...rows].map((row) => row.map(csvCell).join(';')).join('\n');
}

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const TRANSPORT_ALIASES: Record<string, DeliveryType> = {
  air: 'AIR' as DeliveryType, 'авиа': 'AIR' as DeliveryType, hava: 'AIR' as DeliveryType,
  truck: 'TRUCK' as DeliveryType, 'фура': 'TRUCK' as DeliveryType, 'авто': 'TRUCK' as DeliveryType, 'tır': 'TRUCK' as DeliveryType,
  railway: 'RAILWAY' as DeliveryType, rail: 'RAILWAY' as DeliveryType, 'ж/д': 'RAILWAY' as DeliveryType, 'жд': 'RAILWAY' as DeliveryType,
};

const num = (s: string | undefined): number | null => {
  if (s === undefined || s === '') return null;
  const n = Number(s.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};

export type RateRow = Omit<DeliveryRateDto, 'id'>;

/** Parses an exported (or hand-made) CSV; throws `{ row }` on the first bad line. */
export function csvToRates(text: string, data: DeliveryData): RateRow[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : ',';
  const key = (s: string) => s.trim().toLowerCase();
  return lines.slice(1).map((line, i) => {
    const [wName, zName, country, transport, kg, m3, fee, min, dMin, dMax] = splitCsvLine(line, sep);
    const warehouse = data.warehouses.find((w) => key(w.name) === key(wName ?? ''));
    const zone = data.zones.find(
      (z) => key(z.name) === key(zName ?? '') && (!country || z.country === country.trim().toUpperCase()),
    );
    const deliveryType = TRANSPORT_ALIASES[key(transport ?? '')] ?? (transport?.trim().toUpperCase() as DeliveryType);
    const ratePerKg = num(kg);
    const ratePerM3 = num(m3);
    const values = [ratePerKg, ratePerM3, num(fee), num(min), num(dMin), num(dMax)];
    if (
      !warehouse || !zone || !DELIVERY_TYPES.some((t) => t.value === deliveryType) ||
      ratePerKg === null || ratePerM3 === null || values.some((v) => Number.isNaN(v))
    ) {
      throw { row: i + 2 };
    }
    return {
      warehouseId: warehouse.id,
      zoneId: zone.id,
      deliveryType,
      ratePerKg: ratePerKg as number,
      ratePerM3: ratePerM3 as number,
      fixedFee: num(fee) ?? 0,
      minCharge: num(min) ?? 0,
      transitDaysMin: num(dMin) === null ? null : Math.round(num(dMin) as number),
      transitDaysMax: num(dMax) === null ? null : Math.round(num(dMax) as number),
    };
  });
}

export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
