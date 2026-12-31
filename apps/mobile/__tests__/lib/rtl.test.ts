import '../helpers/disable-expo-lazy-fetch';
import { Alert, DevSettings, I18nManager } from 'react-native';

// rtl.ts keeps module state (the last direction written this session), so
// every scenario loads a fresh copy of the module. The react-native spies are
// installed on the OUTER module instances on purpose: react-native's index
// resolves I18nManager / Alert / DevSettings through lazy getters at call
// time, so a spy placed inside the isolated registry would be invisible to
// the helper once it runs outside that callback.

type RtlModule = typeof import('@/lib/rtl');

interface Spies {
  allow: jest.SpyInstance;
  force: jest.SpyInstance;
  alert: jest.SpyInstance;
  reload: jest.SpyInstance;
}

let spies: Spies;

function bootWith(isRTL: boolean): void {
  jest.spyOn(I18nManager, 'getConstants').mockReturnValue({ isRTL, doLeftAndRightSwapInRTL: true });
}

function loadRtl(bootRTL = false): RtlModule {
  bootWith(bootRTL);
  let mod!: RtlModule;
  jest.isolateModules(() => {
    mod = require('@/lib/rtl') as RtlModule;
  });
  return mod;
}

beforeEach(() => {
  jest.useFakeTimers();
  spies = {
    allow: jest.spyOn(I18nManager, 'allowRTL').mockImplementation(() => undefined),
    force: jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => undefined),
    alert: jest.spyOn(Alert, 'alert').mockImplementation(() => undefined),
    reload: jest.spyOn(DevSettings, 'reload').mockImplementation(() => undefined),
  };
});

afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const copy = {
  title: 'Restart required',
  message: 'Close the app and open it again.',
  confirm: 'OK',
  reloadNow: 'Reload now',
  later: 'Later',
};

describe('isRTLLanguage', () => {
  it('recognises right-to-left languages, including regional tags', () => {
    const mod = loadRtl();

    for (const lang of ['fa', 'fa-IR', 'ar_EG', 'he', 'ur', 'FA']) {
      expect(mod.isRTLLanguage(lang)).toBe(true);
    }
  });

  it('treats left-to-right and empty codes as LTR', () => {
    const mod = loadRtl();

    for (const lang of ['en', 'ru', 'tr', 'en-US', '', null, undefined]) {
      expect(mod.isRTLLanguage(lang)).toBe(false);
    }
  });
});

describe('isRTL and directional', () => {
  it('follow the boot snapshot on an LTR launch', () => {
    const mod = loadRtl(false);

    expect(mod.isRTL()).toBe(false);
    expect(mod.directional('chevron-forward', 'chevron-back')).toBe('chevron-forward');
    expect(mod.tracking(-0.5)).toBe(-0.5);
    expect(mod.isolateLTR('7–12')).toBe('7–12');
  });

  it('follow the boot snapshot on an RTL launch', () => {
    const mod = loadRtl(true);

    expect(mod.isRTL()).toBe(true);
    expect(mod.directional('chevron-forward', 'chevron-back')).toBe('chevron-back');
    expect(mod.tracking(-0.5)).toBe(0);
    expect(mod.isolateLTR('7–12')).toBe('⁦7–12⁩');
  });
});

describe('leading', () => {
  it('keeps the Latin line height on an LTR launch', () => {
    const mod = loadRtl(false);

    expect(mod.leading(14, 19)).toBe(19);
    expect(mod.leading(28, 34)).toBe(34);
  });

  it('grows to 1.6× the font size for Persian, never below the Latin value', () => {
    const mod = loadRtl(true);

    expect(mod.leading(14, 19)).toBe(22);
    expect(mod.leading(28, 34)).toBe(45);
    expect(mod.leading(10, 40)).toBe(40);
  });
});

describe('applyLanguageDirection on an LTR launch', () => {
  it('arms RTL for the next launch and asks for a reload when Farsi is chosen', async () => {
    const mod = loadRtl(false);

    await expect(mod.applyLanguageDirection('fa')).resolves.toBe('reload-required');

    expect(spies.allow).toHaveBeenCalledTimes(1);
    expect(spies.allow).toHaveBeenCalledWith(true);
    expect(spies.force).toHaveBeenCalledTimes(1);
    expect(spies.force).toHaveBeenCalledWith(true);
  });

  it('touches nothing for a left-to-right language', async () => {
    const mod = loadRtl(false);

    await expect(mod.applyLanguageDirection('en')).resolves.toBe('unchanged');

    expect(spies.allow).not.toHaveBeenCalled();
    expect(spies.force).not.toHaveBeenCalled();
  });

  it('writes the native flag only once when Farsi is selected repeatedly', async () => {
    const mod = loadRtl(false);

    await mod.applyLanguageDirection('fa');
    await mod.applyLanguageDirection('fa');

    expect(spies.force).toHaveBeenCalledTimes(1);
  });

  it('disarms RTL again when the user switches back before restarting', async () => {
    const mod = loadRtl(false);

    await mod.applyLanguageDirection('fa');
    const result = await mod.applyLanguageDirection('en');

    expect(result).toBe('unchanged');
    expect(spies.force.mock.calls).toEqual([[true], [false]]);
  });
});

describe('applyLanguageDirection on an RTL launch', () => {
  it('leaves an already-RTL session alone for Farsi', async () => {
    const mod = loadRtl(true);

    await expect(mod.applyLanguageDirection('fa')).resolves.toBe('unchanged');

    expect(spies.allow).not.toHaveBeenCalled();
    expect(spies.force).not.toHaveBeenCalled();
  });

  it('disarms RTL and asks for a reload when an LTR language is chosen', async () => {
    const mod = loadRtl(true);

    await expect(mod.applyLanguageDirection('en')).resolves.toBe('reload-required');

    expect(spies.allow).toHaveBeenCalledWith(false);
    expect(spies.force).toHaveBeenCalledWith(false);
  });
});

describe('requestRestart', () => {
  it('reloads immediately in development when asked to', () => {
    const mod = loadRtl();

    mod.requestRestart(copy, { isDev: true, immediate: true });
    jest.runAllTimers();

    expect(spies.reload).toHaveBeenCalledTimes(1);
    expect(spies.alert).not.toHaveBeenCalled();
  });

  it('offers a reload button in development', () => {
    const mod = loadRtl();

    mod.requestRestart(copy, { isDev: true });
    jest.runAllTimers();

    expect(spies.alert).toHaveBeenCalledTimes(1);
    const buttons = spies.alert.mock.calls[0][2] as Array<{ text: string; onPress?: () => void }>;
    expect(buttons.map((b) => b.text)).toEqual(['Later', 'Reload now']);
    buttons[1].onPress?.();
    expect(spies.reload).toHaveBeenCalledTimes(1);
  });

  it('only explains the manual restart in release builds', () => {
    const mod = loadRtl();

    mod.requestRestart(copy, { isDev: false });
    jest.runAllTimers();

    expect(spies.alert).toHaveBeenCalledWith(
      'Restart required',
      'Close the app and open it again.',
      [{ text: 'OK' }],
      { cancelable: true }
    );
    expect(spies.reload).not.toHaveBeenCalled();
  });
});
