# App Store release: what is ready and what the owner does

Date: 2026-12-30. The Android app is live in Google Play; this plan takes the
same app (`apps/mobile`, bundle id `com.zarify.shop`) to the App Store. It
follows `2026-10-12-rustore-release.md`, which stays valid for Android.

**State: the project is configured for iOS, but no iOS build has ever been made
or run on an iPhone.** The first TestFlight build is the real test. Everything
marked ✅ below was checked on Linux (generated Xcode project, iOS JS bundle,
tests, workflow lint); the signing, archive and upload steps need a Mac runner
and Apple credentials and have not been run.

## Must be settled before review

Ordered by lead time, not by effort.

| # | What | Why it blocks | Who |
|---|---|---|---|
| 1 | **Apple Developer account, and in whose name** | The App Store shows the account holder's legal name as the seller. An ИП enrols as an *individual*. RuStore has ИП Куликов as publisher, the policy names ИП Ашрафи as operator: pick one for Apple. Developers in Russia report on Apple's forum that enrolment and the $99 payment get stuck, so start now | Owner |
| 2 | **Privacy policy is behind the app** (edition of 24 Oct 2026) | It says individuals cannot register (п. 1.3), but personal accounts shipped on 24 Nov. It does not mention shop photos or the profile picture. It names only RuStore as the store (п. 1.2.1). Apple checks that the policy covers all collected data (5.1.1(i)) and rejects mentions of other app stores inside the app (2.3.10). **The live Google Play and RuStore versions have the same gap** | Owner + lawyer, then a small edit in `packages/shared-types/src/legal/` with a new edition date. The consent (`personal-data-consent.ts`), terms and offer need the same check |
| 3 | **A buyer waiting for approval cannot delete the account** | Apple requires deletion to be started inside the app for every account created in it (5.1.1(v)). Deletion sits behind sign-in, and `PENDING` / `REJECTED` buyers cannot sign in; signed out, the web page `/account/delete` only suggests writing an email. A reviewer who registers will land exactly there | Development: an endpoint that takes email + password for not-yet-approved buyers, and a button on the "Awaiting approval" screen |
| 4 | **Demo accounts** | Without a working login the review stops at the first screen (2.1(a)). Two approved buyers, see `apps/mobile/store/app-store-listing.md` | Owner |

Smaller risks, no action needed before the first submission:

- **Sign-in wall** (5.1.1(v): apps should open without a login unless they are
  account-based). The review notes explain that prices are for approved wholesale
  buyers. If Apple still objects, the fallback is a guest catalog without prices.
- **"Coming soon" countries** in the first registration step may be called
  placeholder content (2.1). Hiding that block is a small change in
  `CountryPicker.tsx`.
- **Shop photos of a buyer with past orders** stay stored after the account is
  deleted: `account-deletion.service.ts` erases the rest of the profile but not
  the `ShopPhoto` rows. Either erase them too, or say so in the policy and on the
  deletion screen. Fits together with item 3.

## What is in the repo now

| Piece | Where | Checked |
|---|---|---|
| Permission prompts say what the data is for, in 5 languages | `apps/mobile/ios-locales/*.json`, `app.config.js` | ✅ in the generated project |
| Microphone permission removed: the app never records (the image picker added it by default). **Android loses `RECORD_AUDIO` with the next release too** | `app.config.js` | ✅ both generated projects |
| Languages declared to iOS; a Persian iPhone starts right to left at once | `app.config.js` | ✅ generated; behaviour needs a device |
| Own build number (`IOS_BUILD_NUMBER`), production push entitlement | `app.config.js` | ✅ |
| No notification prompt until push really works (it asked although nothing can be sent). **Applies to Android too** | `src/lib/notifications.ts` | ✅ tests |
| Release signing | `plugins/withIosReleaseSigning.js` | ✅ generated project; not used for a real signature yet |
| Build, check and TestFlight upload | `.github/workflows/mobile-release-ios.yml` | ✅ lint and the input checks; **not run** |
| Store texts, review notes, privacy and age answers | `apps/mobile/store/app-store-listing.md` | ✅ lengths |

Already fine: account deletion for approved buyers, legal documents readable
before sign-in, bank payment for physical goods (3.1.3(e)), opaque 1024 px icon,
no tracking SDKs, iOS 16.4+ target.

## Owner setup, once (no Mac needed)

### 1. Apple Developer portal — https://developer.apple.com/account

1. Enrol (see item 1 above) and accept the agreements.
2. Identifiers → **+** → App IDs → App: bundle ID *explicit* `com.zarify.shop`,
   capability **Push Notifications** on. The build checks for it: the
   notifications library adds the entitlement even while push is off.

### 2. Distribution certificate

In **Git Bash** on Windows, in a folder outside the repo:

```bash
openssl genrsa -out naas-zarify-ios.key 2048
```

```bash
MSYS_NO_PATHCONV=1 openssl req -new -key naas-zarify-ios.key -out naas-zarify-ios.csr -subj "/CN=Naas-Zarify/C=RU"
```

Portal → Certificates → **+** → **Apple Distribution** → upload the `.csr` →
download `distribution.cer` into the same folder. Then:

```bash
openssl x509 -inform der -in distribution.cer -out distribution.pem
```

```bash
openssl pkcs12 -export -keypbe PBE-SHA1-3DES -certpbe PBE-SHA1-3DES -macalg sha1 -inkey naas-zarify-ios.key -in distribution.pem -name "Naas-Zarify iOS" -out naas-zarify-ios.p12
```

It asks for a new password. The old-style encryption flags are deliberate: macOS
does not import a `.p12` made with OpenSSL 3 defaults. Keep `.key`, `.p12` and
the password next to the Android key's offline copy. Unlike the Android key this
one can be replaced: the certificate lasts a year and a new one does not affect
the published app.

### 3. Provisioning profile

Portal → Profiles → **+** → Distribution → **App Store Connect** → App ID
`com.zarify.shop` → the certificate above → name `Naas-Zarify App Store` →
download. Renew it together with the certificate.

### 4. App Store Connect — https://appstoreconnect.apple.com

1. Apps → **+** → New App: iOS, `Naas-Zarify`, Russian, bundle ID
   `com.zarify.shop`, SKU `naas-zarify-ios`. If the name is taken, choose
   another here; the name under the icon does not change.
2. Users and Access → Integrations → App Store Connect API → **+**, role
   **App Manager**. The `.p8` file downloads once. Note the Key ID and Issuer ID.

### 5. GitHub → Settings → Environments → `production` → secrets

| Secret | Value |
|---|---|
| `IOS_DIST_CERT_P12_BASE64` | output of `base64 -w0 naas-zarify-ios.p12` |
| `IOS_DIST_CERT_PASSWORD` | the `.p12` password |
| `IOS_PROFILE_BASE64` | output of `base64 -w0` of the `.mobileprovision` file |
| `ASC_KEY_ID`, `ASC_ISSUER_ID` | from step 4 |
| `ASC_PRIVATE_KEY` | whole text of the `.p8` file |

`API_HOST` is already there for Android.

## Release flow

1. The workflow must be on `main` before GitHub offers it. Actions →
   "Mobile release (iOS, TestFlight)" → Run: `version_name` as on Android,
   `upload` = `artifact-only` for the very first run, then `testflight`.
   macOS minutes use up a private repository's Actions quota much faster than
   Linux ones, so check what is left first.
2. App Store Connect → TestFlight: add yourself as an internal tester, install
   the TestFlight app on an iPhone, open the build.
3. Go through the checklist below; fix and rebuild (the build number grows by
   itself).
4. Take the screenshots, fill the card from `app-store-listing.md`, choose
   **manual release**, Submit for Review.
5. After approval press Release, then give the website its store links. The site
   supports `NEXT_PUBLIC_APP_STORE_URL`, `NEXT_PUBLIC_PLAY_STORE_URL` and
   `NEXT_PUBLIC_RUSTORE_URL`, but `apps/web/Dockerfile` and `deploy-prod.yml` do
   not pass them, so **today the production site cannot show even the Google Play
   link**. Registration sends web visitors to the app, so this matters.

## TestFlight checklist (first run on iOS ever)

- [ ] Starts, fonts and splash are right, sign-in works, the session survives a restart.
- [ ] Registration to the end: country, type, ИНН lookup, camera prompt text, 2–5 photos, "Awaiting approval". Also with camera access denied.
- [ ] The keyboard hides no field: sign-in, registration, address, chat, cart quantity.
- [ ] Face ID sign-in; the profile picture from the gallery.
- [ ] Catalog, product video (sound with the silent switch), cart, checkout, order.
- [ ] Hosted payment page opens, returns to the order on success and on cancel. iOS first shows a system question that the app "wants to use …" the bank's site "to sign in"; if that confuses buyers, `preferEphemeralSession` in `orders/[id]/pay.tsx` removes it.
- [ ] Bank transfer details copy; Telegram, WhatsApp and social links open.
- [ ] Chat both ways; the app returns from the background with the chat connected.
- [ ] Persian: layout mirrored after the restart prompt, prompts in Persian. A native speaker reads the texts in `ios-locales/fa.json` (also `tr`, `es`).
- [ ] No microphone and no notification prompt anywhere.
- [ ] Account deletion with the second demo buyer.
- [ ] An iPad: the app is iPhone-only, but App Review often tests on one in the scaled window.

## Sources (checked 2026-12-30)

- Xcode 26 / iOS 26 SDK required since 2026-04-28: https://developer.apple.com/news/upcoming-requirements/
- Review guidelines: https://developer.apple.com/app-store/review/guidelines/
- Account deletion: https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/
- Screenshots: https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/
- Text limits: https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information
- Trader status: https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/
- Expo SDK 56 needs Xcode 26.4+ and iOS 16.4+: https://expo.dev/changelog/sdk-56
- Enrolment problems in Russia (forum reports, not Apple statements): https://developer.apple.com/forums/thread/866840, https://developer.apple.com/forums/thread/826747
