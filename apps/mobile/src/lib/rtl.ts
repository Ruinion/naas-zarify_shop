import { Alert, DevSettings, I18nManager, Platform } from 'react-native';

// A bottom-sheet Modal takes ~250 ms to dismiss; the restart alert waits it
// out so it is never presented underneath the sheet.
const RESTART_ALERT_DELAY_MS = 350;

/**
 * Layout-direction helpers.
 *
 * React Native snapshots `I18nManager.isRTL` once, when the JS runtime boots
 * (react-native/Libraries/ReactNative/I18nManager.js copies
 * NativeI18nManager.getConstants() into a module constant). `allowRTL()` and
 * `forceRTL()` only write a native preference — NSUserDefaults
 * `RCTI18nUtil_*` on iOS, SharedPreferences
 * `com.facebook.react.modules.i18nmanager.I18nUtil` on Android — which is read
 * back on the NEXT launch. Nothing re-lays-out live, so a direction change is
 * always "write the flag, then restart"; this module owns both halves.
 */

/** ISO 639 base codes of right-to-left scripts. */
export const RTL_LANGUAGES: ReadonlySet<string> = new Set([
  'ar', 'fa', 'he', 'iw', 'ur', 'ps', 'sd', 'ug', 'yi', 'ji', 'ckb', 'dv',
]);

export type DirectionResult = 'unchanged' | 'reload-required';

/** Direction the running JS session was booted with. Frozen until restart. */
export function isRTL(): boolean {
  return I18nManager.getConstants().isRTL === true;
}

/** True for RTL-script languages; accepts regional tags ("fa-IR", "ar_EG"). */
export function isRTLLanguage(lang: string | null | undefined): boolean {
  if (!lang) return false;
  const base = lang.trim().toLowerCase().split(/[-_]/)[0];
  return RTL_LANGUAGES.has(base);
}

/**
 * Picks the value for the current reading direction, e.g.
 * `directional('chevron-forward', 'chevron-back')` or
 * `directional('right', 'left')` for textAlign. Yoga already mirrors
 * left/right *style* props; this is for values that do not mirror on their
 * own (icon glyphs, textAlign, writingDirection).
 */
export function directional<T>(forward: T, back: T): T {
  return isRTL() ? back : forward;
}

/**
 * Letter-spacing for translated text: switched off in RTL sessions, because
 * tracking is applied between every glyph and breaks the cursive joining of
 * Persian/Arabic script. Latin-only strings (the brand mark) keep their own.
 */
export function tracking(value: number): number {
  return isRTL() ? 0 : value;
}

// Measured from the shipped TTFs (hhea ascender/descender, units per em 2048):
// Inter 0.969 / -0.241 → 1.21× the font size; Vazirmatn 1.025 / -0.537 →
// 1.56× (Persian letterforms reach well below the Latin baseline band). Rows
// sized for Inter clip Persian descenders and dots, so Persian sessions get
// 1.6× — the natural height rounded up to whole points.
const PERSIAN_LEADING = 1.6;

/**
 * Line height for a text style: the Latin value in LTR sessions, and at least
 * `fontSize × 1.6` in Persian sessions so ascenders, descenders and dots are
 * never clipped. Fixed-height rows built from line heights (product cards,
 * skeletons, CTA stacks) must be derived from this so they grow with it.
 */
export function leading(fontSize: number, ltrLineHeight: number): number {
  return isRTL() ? Math.max(ltrLineHeight, Math.round(fontSize * PERSIAN_LEADING)) : ltrLineHeight;
}

/**
 * Style for asymmetric directional glyphs that have no back/forward pair in
 * Ionicons (log-out, exit, reply): a horizontal flip in RTL sessions, nothing
 * otherwise. Transforms are physical and never mirrored by Yoga.
 */
export const mirrored: { transform?: Array<{ scaleX: number }> } = isRTL()
  ? { transform: [{ scaleX: -1 }] }
  : {};

/**
 * Wraps a left-to-right run (prices, quantities, "7–12" ranges, "×3") in a
 * bidi isolate so it keeps its internal order inside a right-to-left
 * sentence; a no-op in LTR sessions so formatted strings stay byte-identical.
 */
export function isolateLTR(text: string): string {
  return isRTL() ? `⁦${text}⁩` : text;
}

// Native force-RTL flag as last written by THIS session. It diverges from
// isRTL() between a language change and the restart that applies it. Tracking
// it lets a fa -> en round-trip without restart write the flag back instead of
// silently leaving RTL armed for the next launch, and makes repeated
// selections of the same language idempotent (no duplicate native writes).
let pendingRTL: boolean | null = null;

function writeNativeDirection(rtl: boolean): void {
  // allowRTL(rtl), not allowRTL(true): with allow=false the app stays LTR even
  // on an RTL device locale, so the in-app language is the only input to
  // RN's `forced || (allowed && preferredLanguageRTL)` formula.
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  pendingRTL = rtl;
}

type WebDocument = { documentElement: { dir: string } };

/**
 * Aligns the native layout-direction flags with `lang`.
 *
 * Writes `allowRTL`/`forceRTL` only when the flag actually needs to change and
 * reports whether the CURRENT session still renders in the wrong direction
 * (`'reload-required'`), i.e. whether a restart is needed for the change to be
 * visible. Async so callers never depend on native calls being synchronous.
 */
export async function applyLanguageDirection(lang: string): Promise<DirectionResult> {
  const wantRTL = isRTLLanguage(lang);

  if (Platform.OS === 'web') {
    // react-native-web applies I18nManager changes on the next render and the
    // document direction flips immediately — no restart on web.
    if (wantRTL !== isRTL()) {
      I18nManager.allowRTL(wantRTL);
      I18nManager.forceRTL(wantRTL);
    }
    const doc = (globalThis as { document?: WebDocument }).document;
    if (doc) doc.documentElement.dir = wantRTL ? 'rtl' : 'ltr';
    return 'unchanged';
  }

  if (wantRTL !== (pendingRTL ?? isRTL())) {
    writeNativeDirection(wantRTL);
  }
  return wantRTL === isRTL() ? 'unchanged' : 'reload-required';
}

export interface RestartCopy {
  /** Alert title, e.g. t('rtl.restartTitle'). */
  title: string;
  /** Alert body, e.g. t('rtl.restartMessage'). */
  message: string;
  /** Dismiss label, e.g. t('common.ok'). */
  confirm: string;
  /** Dev-only "Reload now" label, e.g. t('rtl.reloadNow'). */
  reloadNow: string;
  /** Dev-only "Later" label, e.g. t('common.cancel'). */
  later: string;
}

export interface RequestRestartOptions {
  /** Defaults to __DEV__; injectable for tests. */
  isDev?: boolean;
  /** Dev only: reload without asking (used by the launch-time sync). */
  immediate?: boolean;
}

/**
 * Asks the user to restart so the new direction takes effect.
 *
 * `DevSettings.reload()` is wired to the native dev-support module only under
 * `__DEV__`; in release builds it is an empty function
 * (react-native/Libraries/Utilities/DevSettings.js). Without expo-updates
 * there is no JS-driven restart in production, so we can only explain what to
 * do. The alert is deferred briefly so it is never presented underneath a
 * bottom sheet `Modal` that is still dismissing.
 */
export function requestRestart(
  copy: RestartCopy,
  { isDev = __DEV__, immediate = false }: RequestRestartOptions = {}
): void {
  if (isDev && immediate) {
    DevSettings.reload('rtl-language-change');
    return;
  }

  const buttons = isDev
    ? [
        { text: copy.later, style: 'cancel' as const },
        { text: copy.reloadNow, onPress: () => DevSettings.reload('rtl-language-change') },
      ]
    : [{ text: copy.confirm }];

  setTimeout(() => {
    Alert.alert(copy.title, copy.message, buttons, { cancelable: true });
  }, RESTART_ALERT_DELAY_MS);
}
