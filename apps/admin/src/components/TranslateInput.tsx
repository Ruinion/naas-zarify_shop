'use client';

import { useState } from 'react';
import { App, Button, Input } from 'antd';
import type { FormInstance } from 'antd';
import { useAdminI18n } from '@/lib/i18n';
import { isProviderUnavailable, machineTranslate, type TargetLang } from '@/components/i18n/translations-api';

interface TranslateInputProps {
  value?: string;
  onChange?: (val: string) => void;
  targetLang: TargetLang;
  sourceForm: FormInstance;
  sourceField: string;
}

/**
 * Text input with a one-click machine translation of a Russian sibling field.
 *
 * Used by the characteristics tables, which keep their translations inline on
 * the entity form instead of in the translations drawer.
 */
export function TranslateInput({ value, onChange, targetLang, sourceForm, sourceField }: TranslateInputProps) {
  const { message } = App.useApp();
  const { t } = useAdminI18n();
  const [loading, setLoading] = useState(false);

  async function handleTranslate() {
    const sourceVal = sourceForm.getFieldValue(sourceField) as string | undefined;
    if (!sourceVal) {
      message.warning(t('translations.sourceEmpty'));
      return;
    }

    setLoading(true);
    try {
      const result = await machineTranslate(sourceVal, targetLang);
      onChange?.(result.text);
    } catch (error) {
      // No provider is configured yet, so say that plainly and leave the field
      // editable rather than looking like a broken button.
      message.warning(
        isProviderUnavailable(error)
          ? t('translations.providerOffHint')
          : t('translations.machineError'),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ display: 'flex', gap: 6 }}>
      <Input style={{ flex: 1 }} value={value} onChange={(e) => onChange?.(e.target.value)} />
      <Button size="small" loading={loading} onClick={handleTranslate} style={{ flexShrink: 0 }}>
        ✦ {t('translations.translateFromRu')}
      </Button>
    </div>
  );
}
