import '../helpers/disable-expo-lazy-fetch';
import React from 'react';
import { Alert, TextInput, type AlertButton } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { AxiosError, AxiosHeaders } from 'axios';
import { router } from 'expo-router';
import i18n from 'i18next';
import '@/lib/i18n';
import { authApi } from '@/lib/api';
import { PendingApprovalView } from '@/components/register/PendingApprovalView';
import LoginScreen from '../../app/(auth)/login';

// A buyer who is not approved cannot reach Settings → Delete account, so the
// refused sign-in and the waiting screen are where they cancel. App Review
// registers, lands here and looks for exactly this (guideline 5.1.1(v)).

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons', MaterialCommunityIcons: 'MaterialCommunityIcons' }));

interface ShownAlert {
  title: string;
  message?: string;
  buttons: AlertButton[];
}
let alerts: ShownAlert[] = [];

function refusal(status: number, data: unknown): AxiosError {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError('refused', 'ERR', config, undefined, { status, data, statusText: '', headers: {}, config });
}

const labels = () => alerts[alerts.length - 1].buttons.map((b) => b.text);

async function pressInAlert(label: string): Promise<void> {
  const button = alerts[alerts.length - 1].buttons.find((b) => b.text === label);
  if (!button) throw new Error(`No "${label}" among: ${labels().join(', ')}`);
  await act(async () => button.onPress?.());
}

/** Signs in with an account the API refuses with `code`, and waits for the message. */
async function refusedSignIn(code: string) {
  jest.spyOn(authApi, 'login').mockRejectedValue(refusal(403, { code }));
  const screen = render(<LoginScreen />);
  const [email, password] = screen.UNSAFE_getAllByType(TextInput);
  fireEvent.changeText(email, ' shop@example.com ');
  fireEvent.changeText(password, 'Secret123');
  fireEvent(password, 'submitEditing');
  await waitFor(() => expect(alerts).toHaveLength(1));
  return screen;
}

beforeAll(async () => {
  await i18n.changeLanguage('en');
});

beforeEach(() => {
  jest.restoreAllMocks();
  alerts = [];
  jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons = []) => {
    alerts.push({ title, message, buttons });
  });
});

describe('a sign-in refused because the buyer is not approved', () => {
  it('offers to cancel while the application waits', async () => {
    await refusedSignIn('REGISTRATION_PENDING');
    expect(labels()).toEqual(['OK', 'Cancel registration']);
  });

  it('offers a rejected buyer to delete their data', async () => {
    await refusedSignIn('REGISTRATION_REJECTED');
    expect(labels()).toEqual(['OK', 'Delete my data']);
  });

  it('offers new photos as well when they were asked for', async () => {
    await refusedSignIn('REGISTRATION_RESUBMIT');
    // Android shows no more than three buttons.
    expect(labels()).toEqual(['OK', 'Cancel registration', i18n.t('auth.resubmitSubmit')]);

    await pressInAlert(i18n.t('auth.resubmitSubmit'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/(auth)/resubmit', params: { email: 'shop@example.com' } });
  });

  it('asks once more, then cancels with the typed credentials', async () => {
    const cancel = jest.spyOn(authApi, 'cancelRegistration').mockResolvedValue(undefined);
    const screen = await refusedSignIn('REGISTRATION_PENDING');

    await pressInAlert('Cancel registration');
    expect(labels()).toEqual(['No, keep it', 'Yes, delete']);
    expect(cancel).not.toHaveBeenCalled();

    await pressInAlert('Yes, delete');
    await waitFor(() => expect(alerts).toHaveLength(3));
    expect(cancel).toHaveBeenCalledWith({ email: 'shop@example.com', password: 'Secret123' });
    expect(alerts[2].message).toBe('Registration cancelled. Your data has been deleted.');

    await pressInAlert('OK');
    expect(screen.UNSAFE_getAllByType(TextInput)[1].props.value).toBe('');
  });

  it('names the orders that stand in the way, and whom to write to', async () => {
    jest
      .spyOn(authApi, 'cancelRegistration')
      .mockRejectedValue(refusal(409, { code: 'ACTIVE_ORDERS', orders: ['ZS-1', 'ZS-2'] }));
    await refusedSignIn('REGISTRATION_REJECTED');

    await pressInAlert('Delete my data');
    await pressInAlert('Yes, delete');

    await waitFor(() => expect(alerts).toHaveLength(3));
    expect(alerts[2].message).toContain('ZS-1, ZS-2');
    expect(alerts[2].message).toContain('zashrafi@bk.ru');
  });

  it('offers nothing after a wrong password', async () => {
    jest.spyOn(authApi, 'login').mockRejectedValue(refusal(401, { message: 'Invalid email or password' }));
    const screen = render(<LoginScreen />);
    const [email, password] = screen.UNSAFE_getAllByType(TextInput);
    fireEvent.changeText(email, 'shop@example.com');
    fireEvent.changeText(password, 'nope');
    fireEvent(password, 'submitEditing');

    await waitFor(() => expect(alerts).toHaveLength(1));
    expect(alerts[0].buttons).toEqual([]);
  });
});

describe('the "awaiting approval" screen', () => {
  it('has the button, and hides it while cancelling', () => {
    const onCancel = jest.fn();
    const view = (cancelling: boolean) => (
      <PendingApprovalView onGoLogin={jest.fn()} onCancel={onCancel} cancelling={cancelling} />
    );
    const screen = render(view(false));

    fireEvent.press(screen.getByText('Cancel registration'));
    expect(onCancel).toHaveBeenCalledTimes(1);

    screen.rerender(view(true));
    expect(screen.queryByText('Cancel registration')).toBeNull();
  });
});
