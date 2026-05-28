'use client';

import { useState } from 'react';
import { Button, Card, Form, Input, message, Typography, Divider } from 'antd';
import { LockOutlined, MailOutlined, ShopOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';

const { Title, Text } = Typography;

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const login = useAuth((s) => s.login);

  const onFinish = async (values: { email: string; password: string }) => {
    setLoading(true);
    try {
      await login(values.email, values.password);
      message.success('Вход выполнен');
      router.push('/');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Ошибка входа';
      message.error(Array.isArray(msg) ? msg[0] : msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#F5F5F5',
    }}>
      <Card
        style={{
          width: 420,
          borderRadius: 12,
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.08)',
          border: 'none',
        }}
        styles={{ body: { padding: '40px 32px 32px' } }}
      >
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{
            width: 56, height: 56, borderRadius: 12,
            background: 'linear-gradient(135deg, #FF6A00 0%, #FF8533 100%)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            marginBottom: 16,
          }}>
            <ShopOutlined style={{ fontSize: 28, color: '#fff' }} />
          </div>
          <Title level={3} style={{ margin: 0, fontWeight: 700 }}>Zarify Shop</Title>
          <Text type="secondary" style={{ fontSize: 14 }}>Панель управления</Text>
        </div>

        <Form layout="vertical" onFinish={onFinish} size="large">
          <Form.Item
            name="email"
            rules={[
              { required: true, message: 'Введите email' },
              { type: 'email', message: 'Неверный формат email' },
            ]}
          >
            <Input
              prefix={<MailOutlined style={{ color: '#bbb' }} />}
              placeholder="Email"
              style={{ borderRadius: 4 }}
            />
          </Form.Item>

          <Form.Item
            name="password"
            rules={[{ required: true, message: 'Введите пароль' }]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: '#bbb' }} />}
              placeholder="Пароль"
              style={{ borderRadius: 4 }}
            />
          </Form.Item>

          <Form.Item style={{ marginBottom: 16 }}>
            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              block
              style={{
                height: 44,
                fontWeight: 600,
                fontSize: 15,
                borderRadius: 4,
              }}
            >
              Войти
            </Button>
          </Form.Item>
        </Form>

        <Divider plain style={{ margin: '16px 0', fontSize: 12, color: '#bbb' }}>
          тестовые аккаунты
        </Divider>

        <div style={{
          background: '#FAFAFA',
          borderRadius: 8,
          padding: '12px 16px',
          fontSize: 12,
          color: '#666',
          lineHeight: 1.8,
        }}>
          <div><strong>Менеджер:</strong> manager@zarify.test</div>
          <div><strong>Владелец:</strong> owner@zarify.test</div>
          <div><strong>Пароль:</strong> Test1234</div>
        </div>
      </Card>
    </div>
  );
}
