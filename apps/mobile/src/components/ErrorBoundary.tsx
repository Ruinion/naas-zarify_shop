import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS } from '@/lib/config';

/**
 * Central crash-report hook point.
 *
 * Production integration goes here — e.g.:
 *   Sentry.captureException(error, { extra: { componentStack: info.componentStack } });
 * or Bugsnag.notify(error, (event) => event.addMetadata('react', info));
 *
 * Until an SDK is wired up, crashes are only surfaced in development builds.
 */
function reportCrash(error: Error, info: React.ErrorInfo): void {
  if (__DEV__) {
    console.warn('[ErrorBoundary]', error.message, info.componentStack);
  }
}

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Catches unexpected render errors anywhere in the subtree and shows a
 * recovery screen instead of a white crash screen.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    reportCrash(error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Text style={styles.icon}>⚠️</Text>
          <Text style={styles.title}>Something went wrong</Text>
          {this.state.error?.message ? (
            <Text style={styles.message}>{this.state.error.message}</Text>
          ) : null}
          <TouchableOpacity style={styles.btn} onPress={this.handleReset}>
            <Text style={styles.btnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: COLORS.white,
    gap: 16,
  },
  icon: { fontSize: 48 },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.gray800,
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    color: COLORS.gray600,
    textAlign: 'center',
    lineHeight: 20,
  },
  btn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 8,
  },
  btnText: { color: COLORS.white, fontWeight: 'bold', fontSize: 15 },
});
