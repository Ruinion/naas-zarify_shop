import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import i18n from '@/lib/i18n';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { leading } from '@/lib/rtl';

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
          <Ionicons name="warning-outline" size={48} color={COLORS.primary} />
          {/* Class component outside the react-i18next provider tree — use the
              i18n instance directly. System fonts on purpose: this screen must
              render even when custom font loading is part of the failure. */}
          <Text style={styles.title}>{i18n.t('common.error')}</Text>
          <Text style={styles.message}>{i18n.t('common.genericError')}</Text>
          {/* Raw exception text is developer information, not user copy. */}
          {__DEV__ && this.state.error?.message ? (
            <Text style={styles.devMessage}>{this.state.error.message}</Text>
          ) : null}
          <TouchableOpacity style={styles.btn} onPress={this.handleReset}>
            <Text style={styles.btnText}>{i18n.t('common.retry')}</Text>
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
    backgroundColor: COLORS.surfaceDeep,
    gap: 16,
  },
  title: {
    fontSize: 20,
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
    textAlign: 'center',
  },
  // No fontFamily on purpose (see render); the OS Arabic fallback face still
  // needs Persian leading, so multi-line copy does not overlap between lines.
  message: {
    fontSize: 14,
    color: COLORS.creamDim,
    textAlign: 'center',
    lineHeight: leading(14, 20),
  },
  devMessage: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: leading(12, 18),
  },
  btn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: RADIUS.button,
    marginTop: 8,
  },
  btnText: { color: COLORS.ink, fontFamily: FONTS.serifBold, fontSize: 15 },
});
