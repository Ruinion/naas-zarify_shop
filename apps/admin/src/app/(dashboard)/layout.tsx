'use client';

import { useEffect } from 'react';
import { Layout, Spin } from 'antd';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import Sidebar from '@/components/layout/Sidebar';
import Header from '@/components/layout/Header';
import ErrorBoundary from '@/components/ErrorBoundary';

const { Content } = Layout;

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, fetchProfile } = useAuth();
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.push('/login');
      return;
    }
    fetchProfile();
  }, []);

  if (loading) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!user) {
    return null; // Will redirect in useEffect
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sidebar />
      {/* Logical sides, so Persian (dir=rtl) mirrors the shell: sidebar on the right. */}
      <Layout style={{ marginInlineStart: 240 }}>
        <Header />
        <Content style={{ padding: '16px 0', paddingInline: '24px 120px', minHeight: 'calc(100vh - 64px)' }}>
          <ErrorBoundary>{children}</ErrorBoundary>
        </Content>
      </Layout>
    </Layout>
  );
}
