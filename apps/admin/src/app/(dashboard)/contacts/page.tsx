'use client';

import { useEffect, useState } from 'react';
import { App, Button, Card, Col, Form, Input, Popconfirm, Row, Space, Spin, Typography, Upload } from 'antd';
import type { UploadProps } from 'antd';
import { DeleteOutlined, LinkOutlined, UploadOutlined } from '@ant-design/icons';
import {
  BANNER_IMAGE_MAX_BYTES,
  BANNER_IMAGE_MAX_MB,
  BANNER_IMAGE_TYPES,
  CONTACT_INPUT_MAX,
  normalizeContact,
  telegramUrl,
  whatsappUrl,
  type ContactChannels,
  type ContactField,
} from '@zarify/shared-types';
import { apiDelete, apiGet, apiPut, apiUpload, labelledApiError } from '@/lib/api';
import { fill, useAdminI18n } from '@/lib/i18n';

type FormValues = Record<ContactField, string>;

const QR_SIZE = 180;

/** The messengers behind the storefronts' «Написать» button (owner only; shared-types/contacts.ts). */
export default function ContactsPage() {
  const { message } = App.useApp();
  const { t } = useAdminI18n();
  const [form] = Form.useForm<FormValues>();
  const values = Form.useWatch([], form) as Partial<FormValues> | undefined;
  const [channels, setChannels] = useState<ContactChannels | null>(null);
  const [saving, setSaving] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);

  const show = (next: ContactChannels) => {
    setChannels(next);
    form.setFieldsValue({
      telegram: next.telegram ?? '',
      whatsapp: next.whatsapp ?? '',
      wechatId: next.wechatId ?? '',
    });
  };

  useEffect(() => {
    apiGet<ContactChannels>('/contacts')
      .then(show)
      .catch((err) => message.error(labelledApiError(err, t('contacts.loadError'))));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    let v: FormValues;
    try {
      v = await form.validateFields();
    } catch {
      return; // the form shows what is wrong
    }
    setSaving(true);
    try {
      show(await apiPut<ContactChannels>('/contacts', v));
      message.success(t('contacts.saved'));
    } catch (err) {
      message.error(labelledApiError(err, t('contacts.saveError')));
    } finally {
      setSaving(false);
    }
  };

  const uploadQr: UploadProps['beforeUpload'] = (file) => {
    if (!BANNER_IMAGE_TYPES.includes(file.type)) {
      message.error(fill(t('banners.imageTypeInvalid'), { name: file.name }));
      return Upload.LIST_IGNORE;
    }
    if (file.size > BANNER_IMAGE_MAX_BYTES) {
      message.error(fill(t('products.fileTooLarge'), { name: file.name, mb: BANNER_IMAGE_MAX_MB }));
      return Upload.LIST_IGNORE;
    }
    const body = new FormData();
    body.append('image', file);
    setQrBusy(true);
    apiUpload<ContactChannels>('/contacts/wechat-qr', body)
      .then((next) => {
        setChannels(next);
        message.success(t('contacts.qrSaved'));
      })
      .catch((err) => message.error(labelledApiError(err, t('contacts.saveError'))))
      .finally(() => setQrBusy(false));
    return false;
  };

  const removeQr = async () => {
    setQrBusy(true);
    try {
      setChannels(await apiDelete<ContactChannels>('/contacts/wechat-qr'));
      message.success(t('contacts.qrRemoved'));
    } catch (err) {
      message.error(labelledApiError(err, t('contacts.saveError')));
    } finally {
      setQrBusy(false);
    }
  };

  // A rule per field: empty is fine (that messenger is hidden), else it must normalize.
  const rule = (field: ContactField, errorKey: string) => ({
    validator: async (_: unknown, value?: string) => {
      if (value?.trim() && normalizeContact(field, value) === null) throw new Error(t(errorKey));
    },
  });

  // "Check" links, built from what is typed, so the owner can try a number before saving.
  const telegram = values?.telegram ? normalizeContact('telegram', values.telegram) : null;
  const whatsapp = values?.whatsapp ? normalizeContact('whatsapp', values.whatsapp) : null;
  // Always an element: an Input whose suffix appears or vanishes while typing
  // rebuilds itself and drops focus.
  const check = (href: string | null) =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        <LinkOutlined /> {t('contacts.check')}
      </a>
    ) : (
      <span />
    );

  if (!channels) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
        <Spin />
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <h1>{t('contacts.title')}</h1>
      </div>
      <Typography.Paragraph type="secondary" style={{ maxWidth: 760 }}>
        {t('contacts.hint')}
      </Typography.Paragraph>

      <Row gutter={[24, 24]}>
        <Col xs={24} lg={14}>
          <Card title={t('contacts.messengers')}>
            <Form form={form} layout="vertical" requiredMark={false}>
              <Form.Item
                name="telegram"
                label="Telegram"
                extra={t('contacts.telegramHint')}
                rules={[rule('telegram', 'contacts.telegramInvalid')]}
              >
                <Input maxLength={CONTACT_INPUT_MAX} placeholder="@naas_zarify" dir="ltr" suffix={check(telegram ? telegramUrl(telegram) : null)} />
              </Form.Item>
              <Form.Item
                name="whatsapp"
                label="WhatsApp"
                extra={t('contacts.phoneHint')}
                rules={[rule('whatsapp', 'contacts.phoneInvalid')]}
              >
                <Input maxLength={CONTACT_INPUT_MAX} placeholder="+7 999 123-45-67" dir="ltr" suffix={check(whatsapp ? whatsappUrl(whatsapp) : null)} />
              </Form.Item>
              <Form.Item
                name="wechatId"
                label="WeChat ID"
                extra={t('contacts.wechatHint')}
                rules={[rule('wechatId', 'contacts.wechatInvalid')]}
              >
                <Input maxLength={CONTACT_INPUT_MAX} placeholder="naas-zarify" dir="ltr" />
              </Form.Item>
              <Button type="primary" onClick={save} loading={saving}>
                {t('common.save')}
              </Button>
            </Form>
          </Card>
        </Col>

        <Col xs={24} lg={10}>
          <Card title={t('contacts.wechatQr')}>
            <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
              {t('contacts.wechatQrHint')}
            </Typography.Paragraph>
            {channels.wechatQrUrl ? (
              <img
                src={channels.wechatQrUrl}
                alt={t('contacts.wechatQr')}
                width={QR_SIZE}
                height={QR_SIZE}
                style={{ display: 'block', objectFit: 'contain', background: '#fff', borderRadius: 8, marginBottom: 12 }}
              />
            ) : null}
            <Space wrap>
              <Upload beforeUpload={uploadQr} showUploadList={false} accept={BANNER_IMAGE_TYPES.join(',')} maxCount={1}>
                <Button icon={<UploadOutlined />} loading={qrBusy}>
                  {channels.wechatQrUrl ? t('banners.replaceImage') : t('banners.chooseImage')}
                </Button>
              </Upload>
              {channels.wechatQrUrl ? (
                <Popconfirm title={t('contacts.qrRemoveConfirm')} onConfirm={removeQr}>
                  <Button icon={<DeleteOutlined />} danger disabled={qrBusy}>
                    {t('banners.removeImage')}
                  </Button>
                </Popconfirm>
              ) : null}
            </Space>
          </Card>
        </Col>
      </Row>
    </>
  );
}
