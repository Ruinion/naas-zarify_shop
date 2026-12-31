import '../helpers/disable-expo-lazy-fetch';
import { useNotificationsStore } from '@/store/notifications';

// Reset store state before every test so tests are fully isolated.
beforeEach(() => {
  useNotificationsStore.setState({ orderBadge: 0 });
});

describe('notifications store', () => {
  describe('incrementOrderBadge', () => {
    it('increments the badge from 0 to 1', () => {
      useNotificationsStore.getState().incrementOrderBadge();

      expect(useNotificationsStore.getState().orderBadge).toBe(1);
    });

    it('accumulates correctly across multiple calls', () => {
      useNotificationsStore.getState().incrementOrderBadge();
      useNotificationsStore.getState().incrementOrderBadge();
      useNotificationsStore.getState().incrementOrderBadge();

      expect(useNotificationsStore.getState().orderBadge).toBe(3);
    });
  });

  describe('clearOrderBadge', () => {
    it('resets the badge to 0', () => {
      useNotificationsStore.getState().incrementOrderBadge();
      useNotificationsStore.getState().incrementOrderBadge();

      useNotificationsStore.getState().clearOrderBadge();

      expect(useNotificationsStore.getState().orderBadge).toBe(0);
    });

    it('is idempotent when the badge is already 0', () => {
      useNotificationsStore.getState().clearOrderBadge();

      expect(useNotificationsStore.getState().orderBadge).toBe(0);
    });
  });

  describe('reset', () => {
    it('zeroes the badge so it cannot leak to the next account', () => {
      useNotificationsStore.getState().incrementOrderBadge();
      useNotificationsStore.getState().incrementOrderBadge();

      useNotificationsStore.getState().reset();

      expect(useNotificationsStore.getState().orderBadge).toBe(0);
    });

    it('is idempotent on an already-clean store', () => {
      useNotificationsStore.getState().reset();
      useNotificationsStore.getState().reset();

      expect(useNotificationsStore.getState().orderBadge).toBe(0);
    });
  });
});
