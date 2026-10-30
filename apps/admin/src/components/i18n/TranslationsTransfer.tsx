'use client';

import { useState } from 'react';
import { App, Button, Space, Tooltip, Upload } from 'antd';
import { DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import { labelledApiError } from '@/lib/api';
import { useAdminI18n, flowArrow } from '@/lib/i18n';
import { parseCsv, toCsv, type ParsedCsv } from './csv';
import {
  TARGET_LANGS,
  fetchExport,
  importTranslations,
  type ImportRow,
  type TargetLang,
  type TranslatableEntity,
} from './translations-api';

/** `translations_<entity>_<lang>_…` — the name `exportFilename` gives a download. */
const FILENAME_MARKER = new RegExp(`translations_([a-z_]+)_(${TARGET_LANGS.join('|')})[_.]`);

/** The API rejects a larger payload, so catch it here with a readable message. */
const MAX_IMPORT_ROWS = 5000;

/** A catalogue export is tens of kilobytes; anything this big is the wrong file. */
const MAX_FILE_BYTES = 8 * 1024 * 1024;

const IMPORT_FIELDS = ['name', 'description', 'keywords'] as const;
type ImportField = (typeof IMPORT_FIELDS)[number];

/** Keyword arrays travel as one cell, joined the way the export writes them. */
const KEYWORD_SEPARATOR = ';';

/**
 * `source_<field>` sits immediately before the field it translates, so a
 * translator reads each pair side by side; `entity` and `lang` ride along so a
 * file cannot be applied to the wrong column set.
 */
function buildColumns(fields: string[]): string[] {
  return [
    'id',
    ...fields.flatMap((field) => [`source_${field}`, field]),
    'origin',
    'entity',
    'lang',
  ];
}

function exportFilename(entity: TranslatableEntity, lang: TargetLang): string {
  return `translations_${entity}_${lang}_${new Date().toISOString().slice(0, 10)}.csv`;
}

function downloadCsv(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

interface Marker {
  entity?: string;
  lang?: string;
}

/**
 * What the file says it is. The marker columns are authoritative; the filename
 * is the fallback for a sheet a translator rebuilt by hand and stripped them
 * from. Neither present means we cannot tell, and the preview says so.
 */
function markerOf(parsed: ParsedCsv, filename: string): Marker {
  const first = parsed.rows[0];
  if (first && parsed.columns.includes('entity') && parsed.columns.includes('lang')) {
    return { entity: first.entity.trim(), lang: first.lang.trim() };
  }

  const match = FILENAME_MARKER.exec(filename);
  return match ? { entity: match[1], lang: match[2] } : {};
}

function toImportRow(cells: Record<string, string>, fields: ImportField[]): ImportRow {
  const row: ImportRow = { id: cells.id.trim() };

  for (const field of fields) {
    if (field === 'keywords') {
      row.keywords = cells.keywords
        .split(KEYWORD_SEPARATOR)
        .map((keyword) => keyword.trim())
        .filter(Boolean);
    } else {
      row[field] = cells[field];
    }
  }
  return row;
}

/** True when the row carries no text at all, i.e. it will clear the translation. */
function clearsTranslation(row: ImportRow): boolean {
  return !row.name?.trim() && !row.description?.trim() && !row.keywords?.length;
}

interface TranslationsTransferProps {
  entity?: TranslatableEntity;
  lang?: TargetLang;
  /** An import lands unreviewed, so the caller reloads the queue and the report. */
  onImported: () => void;
}

export function TranslationsTransfer({ entity, lang, onImported }: TranslationsTransferProps) {
  const { message, modal } = App.useApp();
  const { t, dir } = useAdminI18n();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);

  const ready = !!entity && !!lang;
  const pickFirst = t('translations.batchPickFilters');

  const handleExport = async () => {
    if (!entity || !lang) return;

    setExporting(true);
    try {
      const data = await fetchExport(entity, lang);
      const rows = data.rows.map((row) => ({ ...row, entity: data.entity, lang: data.lang }));
      downloadCsv(
        exportFilename(data.entity, data.lang),
        toCsv(buildColumns(data.fields), rows),
      );
      message.success(`${t('translations.exportDone')} ${data.rows.length}`);
    } catch (err) {
      message.error(labelledApiError(err, t('translations.loadError')));
    } finally {
      setExporting(false);
    }
  };

  const applyImport = async (
    target: TranslatableEntity,
    targetLang: TargetLang,
    rows: ImportRow[],
  ) => {
    setImporting(true);
    try {
      const result = await importTranslations(target, targetLang, rows);

      if (result.skipped.length > 0) {
        modal.info({
          title: t('translations.importSkippedTitle'),
          width: 520,
          content: (
            <>
              <p>{t('translations.importDone')} {result.applied}</p>
              <p>{t('translations.importSkipped')} {result.skipped.length}</p>
              <div style={{
                maxHeight: 200, overflow: 'auto', marginTop: 8, padding: 8,
                borderRadius: 6, background: 'var(--bg-elevated)',
                fontFamily: 'monospace', fontSize: 12, wordBreak: 'break-all',
              }}>
                {result.skipped.join('\n')}
              </div>
            </>
          ),
        });
      } else {
        message.success(`${t('translations.importDone')} ${result.applied}`);
      }
      onImported();
    } catch (err) {
      message.error(labelledApiError(err, t('translations.importError')));
    } finally {
      setImporting(false);
    }
  };

  const handleFile = async (file: File) => {
    if (!entity || !lang) return;

    if (file.size > MAX_FILE_BYTES) {
      message.error(t('translations.importTooBig'));
      return;
    }

    let parsed: ParsedCsv;
    try {
      parsed = parseCsv(await file.text());
    } catch {
      message.error(t('translations.importParseError'));
      return;
    }

    if (!parsed.columns.includes('id')) {
      message.error(t('translations.importNoId'));
      return;
    }

    // A file for the wrong entity or language would write plausible text into
    // the wrong column set, so it is refused rather than warned about.
    const marker = markerOf(parsed, file.name);
    if ((marker.entity && marker.entity !== entity) || (marker.lang && marker.lang !== lang)) {
      modal.error({
        title: t('translations.importMismatchTitle'),
        content: `${t('translations.importMismatch')} ${marker.entity ?? '?'} / ${marker.lang ?? '?'} ${flowArrow(dir)} ${entity} / ${lang}`,
      });
      return;
    }

    const fields = IMPORT_FIELDS.filter((field) => parsed.columns.includes(field));
    if (fields.length === 0) {
      message.error(t('translations.importNoFields'));
      return;
    }

    const rows = parsed.rows
      .filter((cells) => (cells.id ?? '').trim() !== '')
      .map((cells) => toImportRow(cells, fields));

    if (rows.length === 0) {
      message.warning(t('translations.importEmpty'));
      return;
    }
    if (rows.length > MAX_IMPORT_ROWS) {
      message.error(`${t('translations.importTooMany')} ${MAX_IMPORT_ROWS}`);
      return;
    }

    const clearing = rows.filter(clearsTranslation).length;

    modal.confirm({
      title: t('translations.importTitle'),
      width: 520,
      okText: t('translations.importApply'),
      cancelText: t('common.cancel'),
      content: (
        <>
          <p>{t('translations.importRowsLabel')} {rows.length} — {entity} / {lang}</p>
          <p>{t('translations.importColumns')} {fields.join(', ')}</p>
          {clearing > 0 && (
            <p style={{ color: 'var(--text-secondary)' }}>
              {t('translations.importClearing')} {clearing}
            </p>
          )}
          {!marker.entity && (
            <p style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>
              {t('translations.importNoMarker')}
            </p>
          )}
        </>
      ),
      onOk: () => applyImport(entity, lang, rows),
    });
  };

  return (
    <Space size={8}>
      <Tooltip title={ready ? t('translations.exportHint') : pickFirst}>
        <Button
          icon={<DownloadOutlined />}
          loading={exporting}
          disabled={!ready}
          onClick={handleExport}
        >
          {t('translations.export')}
        </Button>
      </Tooltip>

      <Upload
        accept=".csv,text/csv"
        showUploadList={false}
        maxCount={1}
        disabled={!ready || importing}
        // Returning false keeps antd from posting the file itself: the CSV is
        // parsed in the browser and sent as JSON.
        beforeUpload={(file) => { void handleFile(file); return false; }}
      >
        <Tooltip title={ready ? t('translations.importHint') : pickFirst}>
          <Button icon={<UploadOutlined />} loading={importing} disabled={!ready}>
            {t('translations.import')}
          </Button>
        </Tooltip>
      </Upload>
    </Space>
  );
}
