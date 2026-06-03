'use client';

import { App, Button, Input } from 'antd';
import type { FormInstance } from 'antd';

interface TranslateInputProps {
  value?: string;
  onChange?: (val: string) => void;
  targetLang: 'en' | 'tr';
  sourceForm: FormInstance;
  sourceField: string;
}

export function TranslateInput({ value, onChange, targetLang: _targetLang, sourceForm, sourceField }: TranslateInputProps) {
  const { message } = App.useApp();

  function handleTranslate() {
    const sourceVal = sourceForm.getFieldValue(sourceField) as string | undefined;
    if (!sourceVal) {
      message.warning('Fill RU first');
      return;
    }
    message.info('Translation service not yet configured');
  }

  return (
    <div style={{ display: 'flex', gap: 6 }}>
      <Input style={{ flex: 1 }} value={value} onChange={(e) => onChange?.(e.target.value)} />
      <Button size="small" onClick={handleTranslate} style={{ flexShrink: 0 }}>
        ✦ Translate from RU
      </Button>
    </div>
  );
}
