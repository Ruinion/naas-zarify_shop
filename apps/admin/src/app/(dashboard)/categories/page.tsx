'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  App, Button, Form, Input, Modal, Popconfirm, Space, Table, Tooltip, Upload,
} from 'antd';
import type { UploadFile } from 'antd';
import {
  CaretDownFilled, CaretRightFilled, DeleteOutlined, EditOutlined,
  FolderOutlined, PlusOutlined,
} from '@ant-design/icons';
import type { CategoryItem, SubcategoryItem, SubSubcategoryItem } from '@zarify/shared-types';
import { apiDelete, apiGet, apiPatch, apiPatchUpload, apiPost, apiUpload, labelledApiError } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import { TranslationsButton } from '@/components/i18n/TranslationsButton';
import type { TranslatableEntity } from '@/components/i18n/translations-api';

// ── Types ──
type SubSub = SubSubcategoryItem;
type Sub = Omit<SubcategoryItem, 'subSubcategories'> & { subSubcategories: SubSub[] };
type Cat = Omit<CategoryItem, 'subcategories'> & { subcategories: Sub[] };
type Level = 'category' | 'subcategory' | 'subsubcategory';

// The three taxonomy levels share one modal; the API names the third level with
// an underscore.
const TRANSLATION_ENTITY: Record<Level, TranslatableEntity> = {
  category: 'category',
  subcategory: 'subcategory',
  subsubcategory: 'sub_subcategory',
};

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, 'ru', { sensitivity: 'base' });

// ─── Shared UI atoms ───

function RowIcon({ url, size = 32 }: { url: string | null; size?: number }) {
  const base: React.CSSProperties = { width: size, height: size, borderRadius: 6, flexShrink: 0 };
  return url ? (
    <img src={url} alt="" style={{ ...base, objectFit: 'cover', border: '1px solid var(--border-light)' }} />
  ) : (
    <span style={{ ...base, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-elevated)', color: 'var(--border-color)' }}>
      <FolderOutlined style={{ fontSize: size * 0.45 }} />
    </span>
  );
}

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

function IconUploadField({ currentUrl, fileList, onChange, uploadLabel }: {
  currentUrl?: string | null;
  fileList: UploadFile[];
  onChange: (fl: UploadFile[]) => void;
  uploadLabel: string;
}) {
  const { t } = useAdminI18n();
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
      {currentUrl && fileList.length === 0 && (
        <div style={{ flexShrink: 0, textAlign: 'center' }}>
          <img src={currentUrl} alt=""
            style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border-light)' }}
          />
          <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>{t('categories.currentImage')}</div>
        </div>
      )}
      <Upload
        listType="picture-card"
        fileList={fileList}
        onChange={({ fileList: fl }) => onChange(fl)}
        beforeUpload={() => false}
        maxCount={1}
        accept="image/*"
      >
        {fileList.length === 0 && (
          <div style={{ textAlign: 'center' }}>
            <PlusOutlined style={{ fontSize: 18, color: '#bfbfbf' }} />
            <div style={{ marginTop: 6, fontSize: 12, color: '#8c8c8c' }}>{uploadLabel}</div>
          </div>
        )}
      </Upload>
    </div>
  );
}

// ─── Level 3 row — plain div, no Table wrapper ───
function TypeRow({ ss, deleteConfirm, onEdit, onDelete }: {
  ss: SubSub;
  deleteConfirm: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', minHeight: 36 }}>
      <span style={{ width: 24, flexShrink: 0 }} />
      <RowIcon url={ss.iconUrl} size={26} />
      <span style={{ flex: 1, fontSize: 13, color: 'var(--text-secondary)' }}>{ss.name}</span>
      <CountPill n={ss.productCount ?? 0} muted={(ss.productCount ?? 0) === 0} />
      <Space size={2} style={{ marginInlineStart: 8, flexShrink: 0 }}>
        <Button type="text" size="small" icon={<EditOutlined />} onClick={onEdit} />
        <Popconfirm title={deleteConfirm} onConfirm={onDelete} okType="danger">
          <Button type="text" size="small" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      </Space>
    </div>
  );
}

// ─── Level 2 row — plain div + local expand state for level 3 ───
function SubRow({ sub, deleteSubConfirm, deleteTypeConfirm, typesLabel, productsLabel, addTypeLabel, onEdit, onDelete, onEditType, onDeleteType, onAddType }: {
  sub: Sub;
  deleteSubConfirm: string;
  deleteTypeConfirm: string;
  typesLabel: string;
  productsLabel: string;
  addTypeLabel: string;
  onEdit: () => void;
  onDelete: () => void;
  onEditType: (ss: SubSub) => void;
  onDeleteType: (id: string) => void;
  onAddType: () => void;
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
        <RowIcon url={sub.iconUrl} size={28} />
        <span style={{ flex: 1, fontSize: 13, fontWeight: 400, color: 'var(--text-secondary)' }}>{sub.name}</span>
        <Tooltip title={typesLabel}>
          <CountPill n={sub.subSubcategories.length} muted={sub.subSubcategories.length === 0} />
        </Tooltip>
        <Tooltip title={productsLabel}>
          <CountPill n={sub.productCount ?? 0} muted={(sub.productCount ?? 0) === 0} />
        </Tooltip>
        <Space size={2} style={{ marginInlineStart: 8, flexShrink: 0 }}>
          <Button type="text" size="small" icon={<EditOutlined />} onClick={onEdit} />
          <Popconfirm title={deleteSubConfirm} onConfirm={onDelete} okType="danger">
            <Button type="text" size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      </div>

      {open && (
        <div style={{ borderInlineStart: '2px solid #bae0ff', marginInlineStart: 20, paddingInlineStart: 10, paddingBottom: 4 }}>
          {sub.subSubcategories.map((ss) => (
            <TypeRow
              key={ss.id}
              ss={ss}
              deleteConfirm={deleteTypeConfirm}
              onEdit={() => onEditType(ss)}
              onDelete={() => onDeleteType(ss.id)}
            />
          ))}
          <AddRowBtn label={addTypeLabel} onClick={onAddType} />
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────
// Page
// ─────────────────────────────────────────

export default function CategoriesPage() {
  const { message } = App.useApp();
  const { t } = useAdminI18n();

  const [categories, setCategories] = useState<Cat[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingLevel, setEditingLevel] = useState<Level | null>(null);
  const [editingItem, setEditingItem] = useState<Cat | Sub | SubSub | null>(null);
  const [parentId, setParentId] = useState('');
  const [iconFileList, setIconFileList] = useState<UploadFile[]>([]);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const sorted = useMemo(
    () => [...categories].sort(byName).map((cat) => ({
      ...cat,
      subcategories: [...(cat.subcategories ?? [])].sort(byName).map((sub) => ({
        ...sub,
        subSubcategories: [...(sub.subSubcategories ?? [])].sort(byName),
      })),
    })),
    [categories],
  );

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const data = await apiGet<Cat[]>('/categories');
      setCategories(data);
    } catch (err) {
      message.error(labelledApiError(err, t('categories.loadError')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchCategories(); }, []);

  // ── Modal ──
  const openModal = (level: Level, pid: string, item?: Cat | Sub | SubSub) => {
    setEditingLevel(level);
    setParentId(pid);
    setEditingItem(item ?? null);
    setIconFileList([]);
    form.setFieldsValue({ name: item?.name ?? '' });
  };

  const closeModal = () => {
    setEditingLevel(null);
    setEditingItem(null);
    setIconFileList([]);
    form.resetFields();
  };

  const handleSave = async () => {
    if (!editingLevel) return;
    const values = await form.validateFields();
    setSaving(true);
    try {
      const file = iconFileList[0]?.originFileObj as File | undefined;
      const isEdit = !!editingItem;

      // Carries every form value rather than a hardcoded field list. This
      // branch only runs when an icon is attached, so a field forgotten here
      // would go missing intermittently — the kind of loss that reads as a
      // backend bug and gets debugged on the wrong side.
      const makeFd = (extra?: Record<string, string>) => {
        const fd = new FormData();
        Object.entries(values).forEach(([key, value]) => {
          if (value !== undefined && value !== null) fd.append(key, String(value));
        });
        if (extra) Object.entries(extra).forEach(([k, v]) => fd.append(k, v));
        if (file) fd.append('icon', file);
        return fd;
      };

      if (editingLevel === 'category') {
        if (isEdit) {
          file ? await apiPatchUpload(`/categories/${editingItem!.id}`, makeFd())
               : await apiPatch(`/categories/${editingItem!.id}`, values);
          message.success(t('categories.updated'));
        } else {
          file ? await apiUpload('/categories', makeFd())
               : await apiPost('/categories', values);
          message.success(t('categories.created'));
        }
      } else if (editingLevel === 'subcategory') {
        if (isEdit) {
          file ? await apiPatchUpload(`/subcategories/${editingItem!.id}`, makeFd())
               : await apiPatch(`/subcategories/${editingItem!.id}`, values);
          message.success(t('categories.subUpdated'));
        } else {
          file ? await apiUpload('/subcategories', makeFd({ categoryId: parentId }))
               : await apiPost('/subcategories', { ...values, categoryId: parentId });
          message.success(t('categories.subCreated'));
        }
      } else {
        if (isEdit) {
          file ? await apiPatchUpload(`/sub-subcategories/${editingItem!.id}`, makeFd())
               : await apiPatch(`/sub-subcategories/${editingItem!.id}`, values);
          message.success(t('categories.subSubUpdated'));
        } else {
          file ? await apiUpload('/sub-subcategories', makeFd({ subcategoryId: parentId }))
               : await apiPost('/sub-subcategories', { ...values, subcategoryId: parentId });
          message.success(t('categories.subSubCreated'));
        }
      }
      closeModal();
      fetchCategories();
    } catch (err) {
      message.error(labelledApiError(err, t('categories.saveError')));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (level: Level, id: string) => {
    const url = level === 'category' ? `/categories/${id}`
      : level === 'subcategory' ? `/subcategories/${id}`
      : `/sub-subcategories/${id}`;
    const ok = level === 'category' ? t('categories.deleted')
      : level === 'subcategory' ? t('categories.subDeleted')
      : t('categories.subSubDeleted');
    try {
      await apiDelete(url);
      message.success(ok);
      fetchCategories();
    } catch (err) {
      message.error(labelledApiError(err, t('categories.deleteError')));
    }
  };

  // ── Level 2 expanded content — no nested Table, just SubRow divs ──
  const level2Content = (cat: Cat) => (
    <div style={{ borderInlineStart: '2px solid #69b1ff', marginInlineStart: 12, paddingInlineStart: 10, paddingBottom: 4 }}>
      {cat.subcategories.map((sub) => (
        <SubRow
          key={sub.id}
          sub={sub}
          deleteSubConfirm={t('categories.deleteSubConfirm')}
          deleteTypeConfirm={t('categories.deleteSubSubConfirm')}
          typesLabel={t('categories.subSubcategories')}
          productsLabel={t('categories.products')}
          addTypeLabel={t('categories.addSubSubcategory')}
          onEdit={() => openModal('subcategory', cat.id, sub)}
          onDelete={() => handleDelete('subcategory', sub.id)}
          onEditType={(ss) => openModal('subsubcategory', sub.id, ss)}
          onDeleteType={(id) => handleDelete('subsubcategory', id)}
          onAddType={() => openModal('subsubcategory', sub.id)}
        />
      ))}
      <AddRowBtn
        label={t('categories.addSubcategory')}
        onClick={() => openModal('subcategory', cat.id)}
      />
    </div>
  );

  // ── Level 1 columns ──
  const catColumns = [
    {
      key: 'icon', width: 52,
      render: (_: unknown, cat: Cat) => <RowIcon url={cat.iconUrl} size={34} />,
    },
    {
      key: 'name', dataIndex: 'name',
      render: (name: string) => <span style={{ fontWeight: 400, fontSize: 14, color: 'var(--text-secondary)' }}>{name}</span>,
    },
    {
      title: t('categories.subcategories'),
      key: 'subs', width: 120, align: 'center' as const,
      render: (_: unknown, cat: Cat) => (
        <CountPill n={cat.subcategories.length} muted={cat.subcategories.length === 0} />
      ),
    },
    {
      title: t('categories.products'),
      key: 'products', width: 110, align: 'center' as const,
      render: (_: unknown, cat: Cat) => (
        <CountPill n={cat.productCount ?? 0} muted={(cat.productCount ?? 0) === 0} />
      ),
    },
    {
      title: t('common.actions'),
      key: 'actions', width: 90, align: 'end' as const,
      render: (_: unknown, cat: Cat) => (
        <Space size={2}>
          <Tooltip title={t('common.edit')}>
            <Button type="text" size="small" icon={<EditOutlined />}
              onClick={() => openModal('category', '', cat)} />
          </Tooltip>
          <Popconfirm title={t('categories.deleteConfirm')} onConfirm={() => handleDelete('category', cat.id)} okType="danger">
            <Button type="text" size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const modalTitle = editingLevel
    ? (editingItem
        ? ({ category: t('categories.editCategory'), subcategory: t('categories.editSubcategory'), subsubcategory: t('categories.editSubSubcategory') })[editingLevel]
        : ({ category: t('categories.newCategory'), subcategory: t('categories.newSubcategory'), subsubcategory: t('categories.newSubSubcategory') })[editingLevel])
    : '';

  return (
    <>
      <div className="page-header">
        <h1>{t('categories.title')}</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal('category', '')}>
          {t('categories.addCategory')}
        </Button>
      </div>

      <Table<Cat>
        dataSource={sorted}
        columns={catColumns}
        rowKey="id"
        loading={loading}
        pagination={false}
        size="middle"
        expandable={{
          expandedRowRender: level2Content,
          rowExpandable: () => true,
          expandIcon: ({ expanded, onExpand, record }) => (
            <Button
              type="text" size="small"
              icon={expanded
                ? <CaretDownFilled style={{ fontSize: 10, color: '#8c8c8c' }} />
                : <CaretRightFilled style={{ fontSize: 10, color: '#bfbfbf' }} />}
              style={{ width: 24, height: 24, padding: 0 }}
              onClick={(e) => onExpand(record, e)}
            />
          ),
        }}
      />

      <Modal
        title={modalTitle}
        open={!!editingLevel}
        onOk={handleSave}
        onCancel={closeModal}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        confirmLoading={saving}
        width={420}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item label={t('categories.icon')} style={{ marginBottom: 16 }}>
            <IconUploadField
              currentUrl={editingItem?.iconUrl}
              fileList={iconFileList}
              onChange={setIconFileList}
              uploadLabel={t('categories.uploadIcon')}
            />
          </Form.Item>
          <Form.Item
            name="name"
            label={t('categories.name')}
            rules={[{ required: true, message: t('common.required') }]}
          >
            <Input autoFocus />
          </Form.Item>
          {/* Translations are written through /translations, never through this
              form — see the FormData branch in handleSave for why. */}
          <TranslationsButton
            entity={TRANSLATION_ENTITY[editingLevel ?? 'category']}
            id={editingItem?.id}
            size="small"
          />
        </Form>
      </Modal>
    </>
  );
}
