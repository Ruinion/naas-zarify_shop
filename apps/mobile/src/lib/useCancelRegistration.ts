import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LEGAL_OPERATOR, type CancelRegistrationDto, type RegistrationCancelProblem } from '@zarify/shared-types';
import { authApi, cancelRegistrationFailure } from './api';

const PROBLEM_KEYS: Record<RegistrationCancelProblem, string> = {
  wrongCredentials: 'auth.loginError',
  alreadyApproved: 'auth.cancelNotAllowed',
  activeOrders: 'auth.cancelActiveOrders',
  tooManyAttempts: 'auth.cancelTooMany',
  unknown: 'common.genericError',
};

/**
 * Lets an applicant who is not approved withdraw the registration, which
 * deletes the account (App Store 5.1.1(v): they cannot sign in, so the button
 * in Settings is out of their reach). Asks once, then calls the API with the
 * credentials the screen already has. `onCancelled` runs when they close the
 * confirmation.
 */
export function useCancelRegistration(onCancelled: () => void) {
  const { t } = useTranslation();
  const [cancelling, setCancelling] = useState(false);

  const cancelNow = useCallback(
    async (credentials: CancelRegistrationDto) => {
      setCancelling(true);
      try {
        await authApi.cancelRegistration(credentials);
      } catch (error) {
        const { problem, orders } = cancelRegistrationFailure(error);
        Alert.alert(
          t('common.errorTitle'),
          t(PROBLEM_KEYS[problem], {
            orders: orders.join(t('common.listSeparator')),
            email: LEGAL_OPERATOR.email,
          }),
        );
        return;
      } finally {
        setCancelling(false);
      }
      Alert.alert(t('common.done'), t('auth.cancelDone'), [{ text: t('common.ok'), onPress: onCancelled }], {
        cancelable: false,
      });
    },
    [onCancelled, t],
  );

  const confirmCancel = useCallback(
    ({ email, password }: CancelRegistrationDto) => {
      Alert.alert(t('auth.cancelTitle'), t('auth.cancelBody'), [
        { text: t('auth.cancelKeep'), style: 'cancel' },
        {
          text: t('auth.cancelConfirm'),
          style: 'destructive',
          onPress: () => void cancelNow({ email: email.trim(), password }),
        },
      ]);
    },
    [cancelNow, t],
  );

  return { cancelling, confirmCancel };
}
