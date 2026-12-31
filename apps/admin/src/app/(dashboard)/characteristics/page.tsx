'use client';

import { useEffect, useState } from 'react';
import {
  App, Button, Form, Input, Modal, Popconfirm, Radio, Space, Tabs, Tooltip, Typography,
} from 'antd';
import { isAxiosError } from 'axios';
import {
  CaretDownFilled, CaretRightFilled, DeleteOutlined, EditOutlined, PlusOutlined,
} from '@ant-design/icons';
import { CharacteristicType, type CharacteristicItem, type CharacteristicValueItem } from '@zarify/shared-types';
import { apiDelete, apiGet, apiPatch, apiPost, labelledApiError } from '@/lib/api';
import { useAdminI18n, pickCharName, pickValueName, type Locale } from '@/lib/i18n';
import { TranslateInput } from '@/components/TranslateInput';

const { Text } = Typography;

// Farsi is a content language only: a manager types it from a Russian admin,
// which is why there is no `fa` entry in the admin's own Locale union. Spanish
// is both a content language and an admin UI language.
type CharForm = {
  name?: string;
  nameRu: string;
  nameTr?: string;
  nameFa?: string;
  nameEs?: string;
  type: CharacteristicType;
};
type ValueForm = {
  value?: string;
  valueRu: string;
  valueTr?: string;
  valueFa?: string;
  valueEs?: string;
};

// ─── Shared UI atoms ───

function CountPill({ n, muted }: { n: number; muted?: boolean }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      minWidth: 28, height: 20, padding: '0 7px', borderRadius: 10,
      background: muted ? 'var(--bg-page)' : 'var(--bg-elevated)',
      color: muted ? 'var(--text-tertiary)' : 'var(--text-secondary)',
      fontSize: 12, fontWeight: 500, fontVariantNumeric: 'tabular-nums',
      border: '1px solid var(--border-light)',
    }}>
      {n}
    </span>
  );
}

function AddRowBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div
      role="button" tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => e.key === 'Enter' && onClick()}
      onMouseEnter={(e) => { e.currentTarget.style.color = '#1677ff'; e.currentTarget.style.borderColor = '#1677ff'; }}
      onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; e.currentTarget.style.borderColor = ''; }}
      style={{
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '6px 12px', marginTop: 4, borderRadius: 6,
        border: '1px dashed var(--border-color)', cursor: 'pointer',
        color: 'var(--text-secondary)', fontSize: 13, userSelect: 'none',
        transition: 'color 0.15s, border-color 0.15s',
      }}
    >
      <PlusOutlined style={{ fontSize: 11 }} />
      <span>{label}</span>
    </div>
  );
}

// ─── Value row ───

function ValueRow({ displayName, deleteConfirm, onEdit, onDelete }: {
  displayName: string;
  deleteConfirm: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', minHeight: 32 }}>
      <span style={{ width: 24, flexShrink: 0 }} />
      <span style={{ flex: 1, fontSize: 13, color: 'var(--text-secondary)' }}>{displayName}</span>
      <Space size={2} style={{ marginInlineStart: 8, flexShrink: 0 }}>
        <Button type="text" size="small" icon={<EditOutlined />} onClick={onEdit} />
        <Popconfirm title={deleteConfirm} onConfirm={onDelete} okType="danger">
          <Button type="text" size="small" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      </Space>
    </div>
  );
}

// ─── Characteristic row ───

function CharRow({
  item, displayName, valuesLabel, valuesEmpty, deleteCharConfirm, deleteValueConfirm,
  addValueLabel, locale, onEdit, onDelete, onEditValue, onDeleteValue, onAddValue,
}: {
  item: CharacteristicItem;
  displayName: string;
  valuesLabel: string;
  valuesEmpty: string;
  deleteCharConfirm: string;
  deleteValueConfirm: string;
  addValueLabel: string;
  locale: Locale;
  onEdit: () => void;
  onDelete: () => void;
  onEditValue: (v: CharacteristicValueItem) => void;
  onDeleteValue: (id: string) => void;
  onAddValue: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', minHeight: 38 }}>
        <Button
          type="text" size="small"
          icon={open
            ? <CaretDownFilled style={{ fontSize: 10, color: '#8c8c8c' }} />
            : <CaretRightFilled style={{ fontSize: 10, color: '#bfbfbf' }} />}
          style={{ width: 24, height: 24, padding: 0, flexShrink: 0 }}
          onClick={() => setOpen((v) => !v)}
        />
        <span style={{ flex: 1, fontSize: 14, fontWeight: 400, color: 'var(--text-secondary)' }}>
          {displayName}
        </span>
        <Tooltip title={valuesLabel}>
          <CountPill n={item.values.length} muted={item.values.length === 0} />
        </Tooltip>
        <Space size={2} style={{ marginInlineStart: 8, flexShrink: 0 }}>
          <Button type="text" size="small" icon={<EditOutlined />} onClick={onEdit} />
          <Popconfirm title={deleteCharConfirm} onConfirm={onDelete} okType="danger">
            <Button type="text" size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      </div>

      {open && (
        <div style={{ borderInlineStart: '2px solid #bae0ff', marginInlineStart: 20, paddingInlineStart: 10, paddingBottom: 4 }}>
          {item.values.length === 0 ? (
            <div style={{ padding: '4px 8px', color: '#bfbfbf', fontSize: 12 }}>{valuesEmpty}</div>
          ) : item.values.map((v) => (
            <ValueRow
              key={v.id}
              displayName={pickValueName(v, locale)}
              deleteConfirm={deleteValueConfirm}
              onEdit={() => onEditValue(v)}
              onDelete={() => onDeleteValue(v.id)}
            />
          ))}
          <AddRowBtn label={addValueLabel} onClick={onAddValue} />
        </div>
      )}
    </div>
  );
}

// ─── Section block ───

function CharSection({
  hint, items, addLabel, onAdd, renderRow,
}: {
  hint: string;
  items: CharacteristicItem[];
  addLabel: string;
  onAdd: () => void;
  renderRow: (item: CharacteristicItem) => React.ReactNode;
}) {
  return (
    <div>
      <Text style={{ fontSize: 12, color: 'var(--text-tertiary)', display: 'block', marginBottom: 12 }}>
        {hint}
      </Text>
      <div style={{ border: '1px solid var(--border-light)', borderRadius: 8, padding: 4, background: 'var(--bg-card)' }}>
        {items.map(renderRow)}
        <AddRowBtn label={addLabel} onClick={onAdd} />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────
// Page
// ─────────────────────────────────────────

export default function CharacteristicsPage() {
  const { message } = App.useApp();
  const { t, locale } = useAdminI18n();

  const [items, setItems] = useState<CharacteristicItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'static' | 'variant'>('static');

  // characteristic modal
  const [charModal, setCharModal] = useState(false);
  const [charEditing, setCharEditing] = useState<CharacteristicItem | null>(null);
  const [charSaving, setCharSaving] = useState(false);
  const [charForm] = Form.useForm<CharForm>();

  // value modal
  const [valueModal, setValueModal] = useState(false);
  const [valueParent, setValueParent] = useState<CharacteristicItem | null>(null);
  const [valueEditing, setValueEditing] = useState<CharacteristicValueItem | null>(null);
  const [valueSaving, setValueSaving] = useState(false);
  const [valueForm] = Form.useForm<ValueForm>();

  async function load() {
    try {
      const data = await apiGet<CharacteristicItem[]>('/characteristics');
      setItems(data);
    } catch (err) {
      message.error(labelledApiError(err, t('characteristics.loadError')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  // ── Characteristic CRUD ──

  function openAddChar(type: CharacteristicType) {
    setCharEditing(null);
    charForm.resetFields();
    charForm.setFieldsValue({ type });
    setCharModal(true);
  }

  function openEditChar(item: CharacteristicItem) {
    setCharEditing(item);
    charForm.setFieldsValue({
      nameRu: item.nameRu ?? '',
      name: item.name,
      nameTr: item.nameTr ?? '',
      nameFa: item.nameFa ?? '',
      nameEs: item.nameEs ?? '',
      type: item.type,
    });
    setCharModal(true);
  }

  async function saveChar(values: CharForm) {
    setCharSaving(true);
    try {
      if (charEditing) {
        await apiPatch(`/characteristics/${charEditing.id}`, values);
        message.success(t('characteristics.updated'));
      } else {
        await apiPost('/characteristics', values);
        message.success(t('characteristics.created'));
      }
      setCharModal(false);
      // Show the tab it now lives on: a switched type moves it there.
      setActiveTab(values.type === CharacteristicType.VARIANT ? 'variant' : 'static');
      load();
    } catch (err) {
      // 409: the API refuses a type switch while products use it.
      const inUse = isAxiosError(err) && err.response?.status === 409;
      message.error(inUse ? t('characteristics.typeInUse') : labelledApiError(err, t('characteristics.saveError')));
    } finally {
      setCharSaving(false);
    }
  }

  async function deleteChar(id: string) {
    try {
      await apiDelete(`/characteristics/${id}`);
      message.success(t('characteristics.deleted'));
      load();
    } catch (err) {
      message.error(labelledApiError(err, t('characteristics.deleteError')));
    }
  }

  // ── Value CRUD ──

  function openAddValue(parent: CharacteristicItem) {
    setValueParent(parent);
    setValueEditing(null);
    valueForm.resetFields();
    setValueModal(true);
  }

  function openEditValue(parent: CharacteristicItem, val: CharacteristicValueItem) {
    setValueParent(parent);
    setValueEditing(val);
    valueForm.setFieldsValue({
      valueRu: val.valueRu ?? '',
      value: val.value,
      valueTr: val.valueTr ?? '',
      valueFa: val.valueFa ?? '',
      valueEs: val.valueEs ?? '',
    });
    setValueModal(true);
  }

  async function saveValue(values: ValueForm) {
    if (!valueParent) return;
    setValueSaving(true);
    try {
      if (valueEditing) {
        await apiPatch(`/characteristics/${valueParent.id}/values/${valueEditing.id}`, values);
        message.success(t('characteristics.valueUpdated'));
      } else {
        await apiPost(`/characteristics/${valueParent.id}/values`, values);
        message.success(t('characteristics.valueAdded'));
      }
      setValueModal(false);
      load();
    } catch (err) {
      message.error(labelledApiError(err, t('characteristics.saveError')));
    } finally {
      setValueSaving(false);
    }
  }

  async function deleteValue(parentId: string, valueId: string) {
    try {
      await apiDelete(`/characteristics/${parentId}/values/${valueId}`);
      message.success(t('characteristics.valueDeleted'));
      load();
    } catch (err) {
      message.error(labelledApiError(err, t('characteristics.deleteError')));
    }
  }

  // ── Render helpers ──

  const makeRenderRow = (_type: CharacteristicType) => (item: CharacteristicItem) => (
    <CharRow
      key={item.id}
      item={item}
      displayName={pickCharName(item, locale)}
      valuesLabel={t('characteristics.valuesTitle')}
      valuesEmpty={t('characteristics.noValues')}
      deleteCharConfirm={t('characteristics.deleteConfirm')}
      deleteValueConfirm={t('characteristics.deleteValueConfirm')}
      addValueLabel={t('characteristics.addValue')}
      locale={locale}
      onEdit={() => openEditChar(item)}
      onDelete={() => deleteChar(item.id)}
      onEditValue={(v) => openEditValue(item, v)}
      onDeleteValue={(id) => deleteValue(item.id, id)}
      onAddValue={() => openAddValue(item)}
    />
  );

  const staticItems = items.filter((i) => i.type === CharacteristicType.STATIC);
  const variantItems = items.filter((i) => i.type === CharacteristicType.VARIANT);

  const tabItems = [
    {
      key: 'static',
      label: (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {t('characteristics.typeStatic')}
          <CountPill n={staticItems.length} muted={staticItems.length === 0} />
        </span>
      ),
      children: loading ? (
        <div style={{ padding: 24, color: '#bfbfbf' }}>…</div>
      ) : (
        <CharSection
          hint={t('characteristics.typeStaticHint')}
          items={staticItems}
          addLabel={t('characteristics.add')}
          onAdd={() => openAddChar(CharacteristicType.STATIC)}
          renderRow={makeRenderRow(CharacteristicType.STATIC)}
        />
      ),
    },
    {
      key: 'variant',
      label: (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {t('characteristics.typeVariant')}
          <CountPill n={variantItems.length} muted={variantItems.length === 0} />
        </span>
      ),
      children: loading ? (
        <div style={{ padding: 24, color: '#bfbfbf' }}>…</div>
      ) : (
        <CharSection
          hint={t('characteristics.typeVariantHint')}
          items={variantItems}
          addLabel={t('characteristics.add')}
          onAdd={() => openAddChar(CharacteristicType.VARIANT)}
          renderRow={makeRenderRow(CharacteristicType.VARIANT)}
        />
      ),
    },
  ];

  return (
    <div style={{ padding: '0 8px' }}>
      <div className="page-header">
        <h1>{t('characteristics.title')}</h1>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => openAddChar(
            activeTab === 'static' ? CharacteristicType.STATIC : CharacteristicType.VARIANT,
          )}
        >
          {t('characteristics.add')}
        </Button>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as 'static' | 'variant')}
        items={tabItems}
      />

      {/* Characteristic modal */}
      <Modal
        open={charModal}
        title={charEditing ? t('characteristics.editTitle') : t('characteristics.newTitle')}
        onCancel={() => setCharModal(false)}
        onOk={() => charForm.submit()}
        okText={charSaving ? t('common.saving') : t('common.save')}
        confirmLoading={charSaving}
        destroyOnHidden
      >
        <Form form={charForm} layout="vertical" onFinish={saveChar} style={{ marginTop: 16 }}>
          <Form.Item name="nameRu" label={t('characteristics.nameRu')} rules={[{ required: true, message: t('common.required') }]}>
            <Input />
          </Form.Item>
          <Form.Item name="name" label={t('characteristics.name')}>
            <TranslateInput targetLang="en" sourceForm={charForm} sourceField="nameRu" />
          </Form.Item>
          <Form.Item name="nameTr" label={t('characteristics.nameTr')}>
            <TranslateInput targetLang="tr" sourceForm={charForm} sourceField="nameRu" />
          </Form.Item>
          <Form.Item name="nameFa" label={t('characteristics.nameFa')}>
            <TranslateInput targetLang="fa" sourceForm={charForm} sourceField="nameRu" />
          </Form.Item>
          <Form.Item name="nameEs" label={t('characteristics.nameEs')}>
            <TranslateInput targetLang="es" sourceForm={charForm} sourceField="nameRu" />
          </Form.Item>
          <Form.Item
            name="type"
            label={t('characteristics.type')}
            extra={t('characteristics.typeSwitchHint')}
            rules={[{ required: true, message: t('common.required') }]}
          >
            <Radio.Group
              optionType="button"
              buttonStyle="solid"
              options={[
                { value: CharacteristicType.STATIC, label: t('characteristics.typeAttribute') },
                { value: CharacteristicType.VARIANT, label: t('characteristics.typeVariantAxis') },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Value modal */}
      <Modal
        open={valueModal}
        title={valueEditing ? t('characteristics.editValue') : t('characteristics.addValue')}
        onCancel={() => setValueModal(false)}
        onOk={() => valueForm.submit()}
        okText={valueSaving ? t('common.saving') : t('common.save')}
        confirmLoading={valueSaving}
        destroyOnHidden
      >
        <Form form={valueForm} layout="vertical" onFinish={saveValue} style={{ marginTop: 16 }}>
          <Form.Item name="valueRu" label={t('characteristics.valueRu')} rules={[{ required: true, message: t('common.required') }]}>
            <Input />
          </Form.Item>
          <Form.Item name="value" label={t('characteristics.valueName')}>
            <TranslateInput targetLang="en" sourceForm={valueForm} sourceField="valueRu" />
          </Form.Item>
          <Form.Item name="valueTr" label={t('characteristics.valueTr')}>
            <TranslateInput targetLang="tr" sourceForm={valueForm} sourceField="valueRu" />
          </Form.Item>
          <Form.Item name="valueFa" label={t('characteristics.valueFa')}>
            <TranslateInput targetLang="fa" sourceForm={valueForm} sourceField="valueRu" />
          </Form.Item>
          <Form.Item name="valueEs" label={t('characteristics.valueEs')}>
            <TranslateInput targetLang="es" sourceForm={valueForm} sourceField="valueRu" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
