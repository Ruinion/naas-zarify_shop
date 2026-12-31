'use client';

import { useEffect, useMemo, useState } from 'react';
import { App, Checkbox, Col, Divider, Form, Input, InputNumber, Modal, Row, Select, Switch, TreeSelect } from 'antd';
import {
  BANNER_DESKTOP_SIZE,
  BANNER_IMAGE_MAX_MB,
  BANNER_MOBILE_SIZE,
  BANNER_SEARCH_MAX,
  BANNER_TITLE_MAX,
  BANNER_URL_MAX,
  CONTENT_LANGS,
  parseBannerLink,
} from '@zarify/shared-types';
import { apiPatchUpload, apiUpload, labelledApiError } from '@/lib/api';
import { fill, useAdminI18n } from '@/lib/i18n';
import {
  LANGUAGE_NAMES,
  categoryNodes,
  fromLocalInput,
  linkFromValues,
  toFormValues,
  type AdminBanner,
  type BannerFormValues,
  type CategoryTree,
  type LinkKind,
} from './banner-form';
import { PicturePicker } from './PicturePicker';
import { ProductSelect } from './ProductSelect';

interface BannerModalProps {
  open: boolean;
  /** null creates a banner. */
  banner: AdminBanner | null;
  categories: CategoryTree[];
  onClose: () => void;
  onSaved: () => void;
}

const LINK_KINDS: LinkKind[] = ['none', 'product', 'category', 'search', 'url'];
const LINK_FIELDS: (keyof BannerFormValues)[] = ['linkKind', 'productId', 'categoryNode', 'searchQuery', 'url'];
const LINK_LABEL: Record<LinkKind, string> = {
  none: 'banners.linkNone',
  product: 'banners.linkProduct',
  category: 'banners.linkCategory',
  search: 'banners.linkSearch',
  url: 'banners.linkWebsite',
};

export function BannerModal({ open, banner, categories, onClose, onSaved }: BannerModalProps) {
  const { message } = App.useApp();
  const { t } = useAdminI18n();
  const [form] = Form.useForm<BannerFormValues>();
  const linkKind = Form.useWatch('linkKind', form);
  const [image, setImage] = useState<File | null>(null);
  const [mobileImage, setMobileImage] = useState<File | null>(null);
  const [mobileRemoved, setMobileRemoved] = useState(false);
  const [saving, setSaving] = useState(false);

  const nodes = useMemo(() => categoryNodes(categories), [categories]);
  const treeData = useMemo(
    () =>
      categories.map((cat) => ({
        value: `c:${cat.id}`,
        title: cat.name,
        children: (cat.subcategories ?? []).map((sub) => ({
          value: `s:${sub.id}`,
          title: sub.name,
          children: (sub.subSubcategories ?? []).map((ss) => ({ value: `ss:${ss.id}`, title: ss.name })),
        })),
      })),
    [categories],
  );

  // Every open starts from this banner. The form instance outlives the
  // modal's content, and a remounted Form keeps its old store over new
  // initialValues — banner A's fields would otherwise open (and save) on B.
  // The Form has rendered with the new initialValues by the time this runs.
  useEffect(() => {
    if (!open) return;
    form.resetFields();
    setImage(null);
    setMobileImage(null);
    setMobileRemoved(false);
  }, [open, banner, form]);

  const submit = async () => {
    let values: BannerFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return; // the form shows what is wrong
    }
    if (!banner && !image) {
      message.warning(t('banners.imageRequired'));
      return;
    }

    const body = new FormData();
    body.append('title', values.title?.trim() ?? '');
    // An untouched link is not sent, so it survives a category tree that
    // failed to load or a saved link this form cannot show.
    if (!banner || form.isFieldsTouched(LINK_FIELDS)) body.append('linkUrl', linkFromValues(values, nodes));
    body.append('languages', values.languages.join(','));
    body.append('startsAt', fromLocalInput(values.startsAt));
    body.append('endsAt', fromLocalInput(values.endsAt));
    body.append('sortOrder', String(values.sortOrder ?? 0));
    body.append('isActive', String(values.isActive));
    if (image) body.append('image', image);
    if (mobileImage) body.append('mobileImage', mobileImage);
    if (banner && mobileRemoved && !mobileImage) body.append('removeMobileImage', 'true');

    setSaving(true);
    try {
      if (banner) {
        await apiPatchUpload(`/banners/${banner.id}`, body);
        message.success(t('banners.updated'));
      } else {
        await apiUpload('/banners', body);
        message.success(t('banners.created'));
      }
      onSaved();
    } catch (err) {
      message.error(labelledApiError(err, t('banners.saveError')));
    } finally {
      setSaving(false);
    }
  };

  const savedMobile = mobileRemoved ? null : banner?.mobileImageUrl ?? null;

  return (
    <Modal
      title={banner ? t('banners.editBanner') : t('banners.newBanner')}
      open={open}
      onOk={submit}
      onCancel={onClose}
      confirmLoading={saving}
      okText={t('common.save')}
      cancelText={t('common.cancel')}
      width={720}
      destroyOnHidden
    >
      <Row gutter={24} style={{ marginBottom: 8 }}>
        <Col xs={24} md={15}>
          <PicturePicker
            testId="banner-image"
            label={t('banners.desktopImage')}
            hint={fill(t('banners.imageHint'), {
              w: BANNER_DESKTOP_SIZE.width, h: BANNER_DESKTOP_SIZE.height, mb: BANNER_IMAGE_MAX_MB,
            })}
            size={BANNER_DESKTOP_SIZE}
            previewWidth={400}
            currentUrl={banner?.imageUrl ?? null}
            file={image}
            onFile={setImage}
          />
        </Col>
        <Col xs={24} md={9}>
          <PicturePicker
            testId="banner-mobile-image"
            label={t('banners.mobileImage')}
            hint={fill(t('banners.mobileImageHint'), { w: BANNER_MOBILE_SIZE.width, h: BANNER_MOBILE_SIZE.height })}
            size={BANNER_MOBILE_SIZE}
            previewWidth={220}
            currentUrl={savedMobile}
            file={mobileImage}
            onFile={(file) => {
              setMobileImage(file);
              if (file) setMobileRemoved(false);
            }}
            onRemove={() => (mobileImage ? setMobileImage(null) : setMobileRemoved(true))}
          />
        </Col>
      </Row>

      <Divider style={{ margin: '12px 0' }} />

      <Form form={form} layout="vertical" requiredMark={false} initialValues={toFormValues(banner)}>
        <Form.Item name="title" label={t('banners.name')} extra={t('banners.nameHint')}>
          <Input maxLength={BANNER_TITLE_MAX} />
        </Form.Item>

        <Row gutter={16}>
          <Col xs={24} md={9}>
            <Form.Item name="linkKind" label={t('banners.link')}>
              <Select
                options={LINK_KINDS.map((kind) => ({ value: kind, label: t(LINK_LABEL[kind]) }))}
                data-testid="banner-link-kind"
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={15}>
            {linkKind === 'product' && (
              <Form.Item
                name="productId"
                label=" "
                rules={[{ required: true, message: t('banners.productRequired') }]}
              >
                <ProductSelect placeholder={t('banners.productPlaceholder')} />
              </Form.Item>
            )}
            {linkKind === 'category' && (
              <Form.Item
                name="categoryNode"
                label=" "
                rules={[{ required: true, message: t('banners.categoryRequired') }]}
              >
                <TreeSelect
                  treeData={treeData}
                  showSearch
                  treeNodeFilterProp="title"
                  placeholder={t('banners.categoryPlaceholder')}
                />
              </Form.Item>
            )}
            {linkKind === 'search' && (
              <Form.Item
                name="searchQuery"
                label=" "
                rules={[{ required: true, whitespace: true, message: t('banners.searchRequired') }]}
              >
                <Input maxLength={BANNER_SEARCH_MAX} placeholder={t('banners.searchPlaceholder')} />
              </Form.Item>
            )}
            {linkKind === 'url' && (
              <Form.Item
                name="url"
                label=" "
                rules={[
                  {
                    validator: async (_, value?: string) => {
                      if (parseBannerLink(value ?? '')?.kind !== 'url') throw new Error(t('banners.urlInvalid'));
                    },
                  },
                ]}
              >
                <Input maxLength={BANNER_URL_MAX} placeholder="https://" dir="ltr" />
              </Form.Item>
            )}
          </Col>
        </Row>

        <Form.Item name="languages" label={t('banners.languages')} extra={t('banners.languagesHint')}>
          <Checkbox.Group
            options={CONTENT_LANGS.map((lang) => ({ value: lang, label: LANGUAGE_NAMES[lang] }))}
          />
        </Form.Item>

        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item name="startsAt" label={t('banners.startsAt')} extra={t('banners.startsAtHint')}>
              <Input type="datetime-local" allowClear />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="endsAt"
              label={t('banners.endsAt')}
              extra={t('banners.endsAtHint')}
              dependencies={['startsAt']}
              rules={[
                ({ getFieldValue }) => ({
                  validator: async (_, value?: string) => {
                    const start = getFieldValue('startsAt') as string | undefined;
                    if (value && start && new Date(value) <= new Date(start)) {
                      throw new Error(t('banners.endBeforeStart'));
                    }
                  },
                }),
              ]}
            >
              <Input type="datetime-local" allowClear />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="sortOrder" label={t('common.sortOrder')}>
              <InputNumber min={0} precision={0} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="isActive" label={t('common.active')} valuePropName="checked">
              <Switch />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Modal>
  );
}
