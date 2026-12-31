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
  facebookUrl,
  instagramUrl,
  normalizeContact,
  telegramChannelUrl,
  telegramUrl,
  vkontakteUrl,
  whatsappUrl,
  type ContactChannels,
  type ContactField,
} from '@zarify/shared-types';
import { apiDelete, apiGet, apiPut, apiUpload, labelledApiError } from '@/lib/api';
import { fill, useAdminI18n } from '@/lib/i18n';

type FormValues = Record<ContactField, string>;

const QR_SIZE = 180;

const EMPTY_FORM: FormValues = {
  telegram: '',
  whatsapp: '',
  wechatId: '',
  instagram: '',
  facebook: '',
  telegramChannel: '',
  vkontakte: '',
};

/** Owner configures chat messengers + public social badges (shared-types/contacts.ts). */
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
      instagram: next.instagram ?? '',
      facebook: next.facebook ?? '',
      telegramChannel: next.telegramChannel ?? '',
      vkontakte: next.vkontakte ?? '',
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
      return;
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
        show(next);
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

  const rule = (field: ContactField, messageKey: string) => ({
    validator(_: unknown, raw: string) {
      if (!raw?.trim()) return Promise.resolve();
      return normalizeContact(field, raw)
        ? Promise.resolve()
        : Promise.reject(new Error(t(messageKey)));
    },
  });

  const check = (url: string | null) =>
    url ? (
      <Typography.Link href={url} target="_blank" rel="noreferrer">
        <LinkOutlined /> {t('contacts.check')}
      </Typography.Link>
    ) : (
      <span />
    );

  const telegram = values?.telegram ? normalizeContact('telegram', values.telegram) : null;
  const whatsapp = values?.whatsapp ? normalizeContact('whatsapp', values.whatsapp) : null;
  const instagram = values?.instagram ? normalizeContact('instagram', values.instagram) : null;
  const facebook = values?.facebook ? normalizeContact('facebook', values.facebook) : null;
  const telegramChannel = values?.telegramChannel
    ? normalizeContact('telegramChannel', values.telegramChannel)
    : null;
  const vkontakte = values?.vkontakte ? normalizeContact('vkontakte', values.vkontakte) : null;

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

      <Form form={form} layout="vertical" requiredMark={false} initialValues={EMPTY_FORM}>
        <Row gutter={[24, 24]}>
          <Col xs={24} lg={14}>
            <Card title={t('contacts.messengers')} style={{ marginBottom: 24 }}>
              <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
                {t('contacts.messengersHint')}
              </Typography.Paragraph>
              <Form.Item
                name="telegram"
                label={t('contacts.telegramDm')}
                extra={t('contacts.telegramHint')}
                rules={[rule('telegram', 'contacts.telegramInvalid')]}
              >
                <Input
                  maxLength={CONTACT_INPUT_MAX}
                  placeholder="@Zarif_Ahamd"
                  dir="ltr"
                  suffix={check(telegram ? telegramUrl(telegram) : null)}
                />
              </Form.Item>
              <Form.Item
                name="whatsapp"
                label="WhatsApp"
                extra={t('contacts.phoneHint')}
                rules={[rule('whatsapp', 'contacts.phoneInvalid')]}
              >
                <Input
                  maxLength={CONTACT_INPUT_MAX}
                  placeholder="+7 999 123-45-67"
                  dir="ltr"
                  suffix={check(whatsapp ? whatsappUrl(whatsapp) : null)}
                />
              </Form.Item>
              <Form.Item
                name="wechatId"
                label="WeChat ID"
                extra={t('contacts.wechatHint')}
                rules={[rule('wechatId', 'contacts.wechatInvalid')]}
              >
                <Input maxLength={CONTACT_INPUT_MAX} placeholder="naas-zarify" dir="ltr" />
              </Form.Item>
            </Card>

            <Card title={t('contacts.socials')}>
              <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
                {t('contacts.socialsHint')}
              </Typography.Paragraph>
              <Form.Item
                name="instagram"
                label="Instagram"
                extra={t('contacts.instagramHint')}
                rules={[rule('instagram', 'contacts.instagramInvalid')]}
              >
                <Input
                  maxLength={CONTACT_INPUT_MAX}
                  placeholder="@naas_zarify"
                  dir="ltr"
                  suffix={check(instagram ? instagramUrl(instagram) : null)}
                />
              </Form.Item>
              <Form.Item
                name="facebook"
                label="Facebook"
                extra={t('contacts.facebookHint')}
                rules={[rule('facebook', 'contacts.facebookInvalid')]}
              >
                <Input
                  maxLength={CONTACT_INPUT_MAX}
                  placeholder="facebook.com/NaasZarify"
                  dir="ltr"
                  suffix={check(facebook ? facebookUrl(facebook) : null)}
                />
              </Form.Item>
              <Form.Item
                name="telegramChannel"
                label={t('contacts.telegramChannel')}
                extra={t('contacts.telegramChannelHint')}
                rules={[rule('telegramChannel', 'contacts.telegramChannelInvalid')]}
              >
                <Input
                  maxLength={CONTACT_INPUT_MAX}
                  placeholder="@naas_zarify"
                  dir="ltr"
                  suffix={check(telegramChannel ? telegramChannelUrl(telegramChannel) : null)}
                />
              </Form.Item>
              <Form.Item
                name="vkontakte"
                label="ВКонтакте"
                extra={t('contacts.vkontakteHint')}
                rules={[rule('vkontakte', 'contacts.vkontakteInvalid')]}
              >
                <Input
                  maxLength={CONTACT_INPUT_MAX}
                  placeholder="vk.com/naas_zarify"
                  dir="ltr"
                  suffix={check(vkontakte ? vkontakteUrl(vkontakte) : null)}
                />
              </Form.Item>
            </Card>

            <Button type="primary" onClick={save} loading={saving} style={{ marginTop: 16 }}>
              {t('common.save')}
            </Button>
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
                  style={{
                    display: 'block',
                    objectFit: 'contain',
                    background: '#fff',
                    borderRadius: 8,
                    marginBottom: 12,
                  }}
                />
              ) : null}
              <Space wrap>
                <Upload
                  beforeUpload={uploadQr}
                  showUploadList={false}
                  accept={BANNER_IMAGE_TYPES.join(',')}
                  maxCount={1}
                >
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
      </Form>
    </>
  );
}
