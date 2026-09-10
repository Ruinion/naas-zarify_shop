# Zarify Shop — Mobile (Expo)

B2B wholesale storefront app. Expo SDK 56 · React Native 0.85 · React 19 · expo-router · TypeScript (strict).

## Development

```bash
# from the monorepo root
npm install
npm run types:build          # build @zarify/shared-types (drift guards in src/types depend on it)

# from apps/mobile
npm start                    # expo dev server (QR for Expo Go / dev client)
npm run android              # boot on Android emulator
npm test                     # jest
npm run test:coverage        # jest + coverage gate
```

The dev API URL defaults to `http://10.0.2.2:3000` on the Android emulator and
`http://localhost:3000` elsewhere. Point it at another host with:

```bash
EXPO_PUBLIC_API_URL=http://192.168.1.50:3000
```

(put it in `.env` or the shell environment — Expo inlines `EXPO_PUBLIC_*` at bundle time).

**Expo Go on Android**: remote push notifications were removed from Expo Go in
SDK 53 — `expo-notifications` throws if imported there. The app therefore
never imports it statically; `src/lib/notifications.ts` lazy-loads it only
where push is supported, so the app runs normally in Expo Go (a dev-console
warning notes push is off). Use a development build to actually test push.

## Dependency policy

Native-module versions are pinned to the Expo SDK 56 set from
`expo/bundledNativeModules.json`. **Never bump `react-native-screens`,
`react-native-safe-area-context`, `react-native-gesture-handler`,
`@react-native-async-storage/async-storage`, react, or react-native by hand** —
use `npx expo install <pkg>` so the SDK-matched version is selected. A mismatched
`react-native-screens` (3.x) is exactly what caused the
`[runtime not ready]: TypeError: Cannot read property 'experiment' of undefined`
boot crash: expo-router writes `featureFlags.experiment.*` at module load and
RNS 3.x has no `featureFlags` export.

After changing versions in this npm-workspaces monorepo, verify what actually
resolved (npm keeps phantom nested trees): `npm explain <pkg>` and check
`apps/mobile/node_modules` for stale nested copies.

## Architecture notes

- `src/lib/api.ts` — axios instance + typed endpoint wrappers aligned with the
  NestJS backend (`apps/api`). Wire shapes come from `@zarify/shared-types`;
  `src/types/index.ts` mirrors them as string-literal unions with compile-time
  drift guards at the bottom of the file.
- **Orders are created from the server-side cart**: `POST /orders` takes only
  `{addressId, country, deliveryType}` and snapshots the server cart, so the
  checkout flow syncs the local zustand cart up via `cartApi.syncFromLocal()`
  before creating the order.
- `src/lib/session.ts` — the app-wide react-query client and `performLogout()`
  (revoke → clear tokens → disconnect socket → reset stores → clear cache →
  login screen). Both the profile screen and the 401 interceptor use it.
- Chat runs on the socket.io `/chat` namespace with the gateway's
  `send_message` / `new_message` / `mark_read` protocol. A buyer cannot start a
  thread (no support-routing endpoint yet) — the chat tab shows an empty state
  until a manager opens a conversation.
- Language (en/ru/tr/fa; Farsi renders right-to-left after an app restart) follows the device locale, is user-switchable in
  Settings, and persists via AsyncStorage.

## Production release checklist

Before shipping a store build:

1. **API URL** — set `EXPO_PUBLIC_API_URL` to the production **HTTPS** endpoint
   in the build environment. A release build throws at startup if it is missing
   (by design), and cleartext `http://` is blocked by iOS ATS / Android 9+.
2. **Address autocomplete** — set `EXPO_PUBLIC_YANDEX_SUGGEST_KEY` (a
   referrer-restricted Yandex Suggest client key) in the build environment;
   without it the address form still works, just without suggestions.
3. **EAS project** — run `eas init` (writes `extra.eas.projectId` into
   `app.json`) and add `eas.json` build profiles. Push-token registration is
   skipped without a projectId.
4. **Push-token binding endpoint** — the backend has no route to bind an Expo
   push token to a user yet. `sendPushTokenToServer()` in
   `src/lib/notifications.ts` is a documented no-op; wire it up when the API
   ships the endpoint, and call it after login / unbind in `performLogout()`.
5. **Android notification icon** — `expo-notifications` is configured with the
   full-color app icon; Android renders that as a blank square in the status
   bar. Add a monochrome white-on-transparent 96×96 PNG (e.g.
   `assets/notification-icon.png`) and point the plugin config at it.
6. **Build numbers** — bump `ios.buildNumber` / `android.versionCode` (or
   enable EAS `autoIncrement`).
7. **Reviews** — the product-review UI was removed because the backend has no
   reviews endpoints. Restore it only together with the API feature.
8. **Typed routes** — `.expo/types/router.d.ts` regenerates while `expo start`
   runs; after adding route files, boot the dev server once or `tsc` will
   reject new hrefs.
