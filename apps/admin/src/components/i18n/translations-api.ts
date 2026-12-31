import { apiGet, apiPost, apiPut } from '@/lib/api';

/**
 * Client for `/translations`. Mirrors the API's own contract — see
 * `apps/api/src/modules/translations/` — and is shared by the per-entity
 * drawer, the review console and the inline translate button so there is one
 * place where the write asymmetry below is stated.
 */

/** Content languages. Russian is the source and is never written here. */
export const TARGET_LANGS = ['en', 'tr', 'fa', 'es'] as const;
export type TargetLang = (typeof TARGET_LANGS)[number];

export const TRANSLATABLE_ENTITIES = [
  'category',
  'subcategory',
  'sub_subcategory',
  'product',
] as const;
export type TranslatableEntity = (typeof TRANSLATABLE_ENTITIES)[number];

export type TranslationOrigin = 'MACHINE' | 'HUMAN' | 'IMPORT';

export interface LanguageView {
  name: string | null;
  description?: string | null;
  keywords?: string[];
  origin: TranslationOrigin | null;
  reviewedAt: string | null;
  /** True when the Russian source changed after this translation was written. */
  stale: boolean;
}

export interface TranslationsView {
  entity: TranslatableEntity;
  id: string;
  /** The Russian source. Which keys are present tells the UI which fields this
   *  entity carries, so the drawer never has to hardcode a per-entity shape. */
  source: { name: string; description?: string | null; keywords?: string[] };
  translations: Record<TargetLang, LanguageView>;
}

export interface TranslationFields {
  name?: string;
  description?: string;
  keywords?: string[];
}

/**
 * A write. An absent field is left alone; a field present but blank clears that
 * translation. Callers must therefore omit fields the manager never touched —
 * sending `''` for an untouched field deletes work silently.
 */
export type TranslationsPatch = Partial<Record<TargetLang, TranslationFields>>;

export interface ProviderStatus {
  configured: boolean;
  /** Null when nothing is configured — the state in production today. */
  provider: string | null;
}

export interface CoverageRow {
  entity: TranslatableEntity;
  label: string;
  lang: TargetLang;
  total: number;
  translated: number;
  reviewed: number;
}

export interface CoverageReport {
  provider: ProviderStatus;
  rows: CoverageRow[];
}

export interface QueueItem {
  entity: TranslatableEntity;
  id: string;
  lang: TargetLang;
  origin: TranslationOrigin;
  reviewedAt: string | null;
  stale: boolean;
  source: string;
  translated: string | null;
}

export interface BatchResult {
  entity: TranslatableEntity;
  lang: TargetLang;
  candidates: number;
  translated: number;
  dryRun: boolean;
  /** Last row of this page: pass it as `afterId` to get the next one. */
  lastId: string | null;
}

export interface ExportResult {
  entity: TranslatableEntity;
  lang: TargetLang;
  /** Translatable fields of this entity, e.g. `['name', 'description', 'keywords']`. */
  fields: string[];
  /** Per row: `id`, `source_<field>` and `<field>` for each field, and `origin`. */
  rows: Record<string, string>[];
}

/** One row on its way back from a translator; a blank value clears that field. */
export interface ImportRow {
  id: string;
  name?: string;
  description?: string;
  keywords?: string[];
}

export interface ImportResult {
  applied: number;
  /** Ids the catalogue no longer has — a stale export, not a silent success. */
  skipped: string[];
}

export function fetchTranslations(entity: TranslatableEntity, id: string) {
  return apiGet<TranslationsView>(`/translations/${entity}/${id}`);
}

export function saveTranslations(
  entity: TranslatableEntity,
  id: string,
  patch: TranslationsPatch,
) {
  return apiPut<TranslationsView>(`/translations/${entity}/${id}`, patch);
}

export function approveTranslation(
  entity: TranslatableEntity,
  id: string,
  lang: TargetLang,
) {
  return apiPut<TranslationsView>(`/translations/${entity}/${id}/approve/${lang}`);
}

export function machineTranslate(text: string, targetLang: TargetLang) {
  return apiPost<{ text: string }>('/translations/machine', { text, targetLang });
}

export function batchTranslate(
  entity: TranslatableEntity,
  targetLang: TargetLang,
  options: { limit?: number; dryRun?: boolean; afterId?: string } = {},
) {
  return apiPost<BatchResult>('/translations/batch', { entity, targetLang, ...options });
}

/**
 * Every page of one entity type and language, summed. Rows the provider could
 * not translate stay untranslated, so each page continues after the previous
 * one instead of starting over — otherwise those rows would fill every page.
 */
export async function batchTranslateAll(
  entity: TranslatableEntity,
  targetLang: TargetLang,
  options: { limit: number; dryRun?: boolean },
): Promise<{ candidates: number; translated: number }> {
  let candidates = 0;
  let translated = 0;
  let afterId: string | undefined;
  for (;;) {
    const page = await batchTranslate(entity, targetLang, { ...options, afterId });
    candidates += page.candidates;
    translated += page.translated;
    if (page.lastId === null || page.candidates < options.limit) return { candidates, translated };
    afterId = page.lastId;
  }
}

export function fetchExport(
  entity: TranslatableEntity,
  lang: TargetLang,
  limit?: number,
) {
  return apiGet<ExportResult>('/translations/export', { entity, lang, limit });
}

export function importTranslations(
  entity: TranslatableEntity,
  lang: TargetLang,
  rows: ImportRow[],
) {
  return apiPost<ImportResult>('/translations/import', { entity, lang, rows });
}

export function fetchReport() {
  return apiGet<CoverageReport>('/translations/report');
}

export function fetchQueue(params: {
  entity?: TranslatableEntity;
  lang?: TargetLang;
  limit?: number;
}) {
  return apiGet<{ items: QueueItem[]; total: number }>('/translations/queue', params);
}

/**
 * No provider is configured in production today, so every machine-translate
 * path has to say so and fall back to manual entry rather than look broken.
 */
export function isProviderUnavailable(error: unknown): boolean {
  return (error as { response?: { status?: number } })?.response?.status === 503;
}

/**
 * Keywords travel as a comma-separated string in the UI, as on the product
 * form. The Persian comma «،» (what a Persian keyboard types) separates too.
 */
export function splitKeywords(value: string): string[] {
  return value.split(/[,،]/).map((k) => k.trim()).filter(Boolean);
}

export function joinKeywords(values: string[] | undefined): string {
  return (values ?? []).join(', ');
}
