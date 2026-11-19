'use client';

import { Component, ReactNode } from 'react';
import { Button, Result } from 'antd';
import { useAdminI18n } from '@/lib/i18n';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

function ErrorFallback({ message, onReset }: { message: string; onReset: () => void }) {
  const { t } = useAdminI18n();
  return (
    <Result
      status="error"
      title={t('common.somethingWrong')}
      subTitle={message || t('common.unexpectedError')}
      extra={
        <Button type="primary" onClick={onReset}>
          {t('common.tryAgain')}
        </Button>
      }
    />
  );
}

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error) {
    console.error('[ErrorBoundary]', error);
  }

  reset = () => this.setState({ hasError: false, message: '' });

  render() {
    if (this.state.hasError) {
      return <ErrorFallback message={this.state.message} onReset={this.reset} />;
    }
    return this.props.children;
  }
}
