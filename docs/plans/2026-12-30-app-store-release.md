# App Store release: what is ready and what the owner does

Date: 2026-12-30. The Android app is live in Google Play; this plan takes the
same app (`apps/mobile`, bundle id `com.zarify.shop`) to the App Store. It
follows `2026-10-12-rustore-release.md`, which stays valid for Android.

**State (31 Dec 2026): the App Store build compiles, and the app runs on a
simulated iPhone.** The workflow "Mobile test (iOS simulator)" starts it in all
five languages, signs in, goes through home, catalog, product, cart, orders,
chat and profile, and cancels a registration, against demo data. On an iPad, which
App Review often uses, it opens in an iPhone-sized window. Not done yet:
signing and uploading (needs the Apple key; tried only against a stand-in for
Apple's API) and a real iPhone, where the camera, Face ID, push and payments have
to be tried by hand: see the TestFlight checklist.

## Must be settled before review

| # | What | Why it blocks | State |
|---|---|---|---|
| 1 | **Apple Developer account** | Nothing can be uploaded without one | Decided: the account that already publishes the `zarify-food` app. Its key also serves this app; see "Owner setup". **Owner: check the name.** The App Store shows the account holder's legal name as the seller. The policy names ИП Ашрафи Ахмад Зариф as the operator, so the account should be his or his company's |
| 2 | **Privacy policy was behind the app** | Apple checks that it covers all collected data (5.1.1(i)) and rejects mentions of other stores inside the app (2.3.10) | ✅ Edition of 30 Dec 2026: individuals and all five sign-up countries, shop photos, profile picture, review by a manager, cancelling a registration; no store and no former developer named. Consent and terms follow it. **A lawyer should read it, and decide the three questions below** |
| 3 | **A buyer waiting for approval could not delete the account** | Deletion must be started inside the app for every account created in it (5.1.1(v)); a reviewer who registers lands exactly there | ✅ "Cancel registration" on the "Awaiting approval" screen and after a refused sign-in, in the app and on the website (`POST /auth/cancel-registration`). Works while the application waits, was rejected or was sent back for photos; deletes the account and its photos at once |
| 4 | **Demo accounts** | Without a working login the review stops at the first screen (2.1(a)) | **Owner:** two approved buyers, see `apps/mobile/store/app-store-listing.md` |

Items 2 and 3 reach users only after a deploy of the API and the website; the app
shows the legal texts from its own build. Deploy the API **before** releasing an
app with the new button.

Questions for the owner and a lawyer (the texts were left as they are):

- **Who may buy.** The app registers individuals, but the terms (п. 2.1) and the
  agency agreement (п. 1.1, 1.3) admit only sole proprietors and companies of
  Russia and Belarus and exclude consumer law. Either change them or stop
  registering individuals and the other three countries.
- **Consent of existing buyers.** They agreed to the text of 21 Oct. The policy
  (п. 12.1) promises to ask again when the set of data changes; the app has no
  such step.
- **Data leaving Russia.** Managers and carriers in Turkey, Afghanistan or China
  who receive buyers' data make it a cross-border transfer, which Roskomnadzor
  must be told about first. If somebody maintains the servers, the consent has to
  name them (it now has a general line instead of the former developer).

Smaller risks, no action needed before the first submission:

- **Sign-in wall** (5.1.1(v): apps should open without a login unless they are
  account-based). The review notes explain that prices are for approved wholesale
  buyers. If Apple still objects, the fallback is a guest catalog without prices.
- **"Coming soon" countries** in the first registration step may be called
  placeholder content (2.1). Hiding that block is a small change in
  `CountryPicker.tsx`.

## What is in the repo now

| Piece | Where | Checked |
|---|---|---|
| Permission prompts say what the data is for, in 5 languages | `apps/mobile/ios-locales/*.json`, `app.config.js` | ✅ in the generated project |
| Microphone permission removed: the app never records (the image picker added it by default). **Android loses `RECORD_AUDIO` with the next release too** | `app.config.js` | ✅ both generated projects |
| Languages declared to iOS; a Persian iPhone starts right to left at once | `app.config.js` | ✅ generated; behaviour needs a device |
| Own build number (`IOS_BUILD_NUMBER`), production push entitlement | `app.config.js` | ✅ |
| No notification prompt until push really works (it asked although nothing can be sent). **Applies to Android too** | `src/lib/notifications.ts` | ✅ tests |
| Release signing | `plugins/withIosReleaseSigning.js` | ✅ generated project; not used for a real signature yet |
| Certificate and profile made for each run by Apple's API and revoked after it, as in `zarify-food` | `.github/scripts/app-store/` | ✅ against a stand-in for Apple's API; **not run against Apple** |
| Build, check and TestFlight upload | `.github/workflows/mobile-release-ios.yml` | ✅ lint; **not run** |
| Store texts, review notes, privacy and age answers | `apps/mobile/store/app-store-listing.md` | ✅ lengths |

Already fine: account deletion for approved buyers, legal documents readable
before sign-in, bank payment for physical goods (3.1.3(e)), opaque 1024 px icon,
no tracking SDKs, iOS 16.4+ target.

## First: the new repository, public now and private later

The project moved from `nitratum-sys/b2b_shop` to `Ruinion/naas-zarify_shop` on
2026-12-31 (`Ruinion/zarify_shop` was a private fork, which GitHub deletes together
with its original). GitHub does not carry settings over, and a saved secret cannot
be read back. The owner's decision: do the Apple build while the repository is
public, because its GitHub Actions minutes are free, then make it private.

**Where settings go:** Settings → Secrets and variables → Actions → *Repository*
secrets and variables. Not in an environment: a private repository on GitHub Free
cannot use those, so they would stop working on the day it becomes private.

In this order:

1. **Protect the public repository.** Settings → Actions → General → "Require
   approval for all external contributors".
2. **Variables:** `API_HOST` = `api.naas-zarify.shop`, `SHOP_HOST` =
   `naas-zarify.shop`, and `YANDEX_MAPS_JS_KEY` (step 4 shows it). Then Actions →
   Deploy production → *Run workflow*.
3. **Android upload key.** Make sure the owner holds `naas-zarify-upload.jks` and
   its passwords (`2026-10-12-rustore-release.md`): updates of the published app
   must be signed with it. The next Android release needs them as secrets.
4. **Switch the server to its own updates**, while the repository is public:
   `deploy/prod/README.md`, "Switching the server to its own updates". The script
   shows the map key, stops the old repository's deploy runner, and puts the
   current release live, **with the new legal texts**: read them before.
5. **The iOS build**: "Owner setup" and "Release flow" below. Testers need step 4,
   because "Cancel registration" calls the new API.
6. **Make the repository private** when the build for the App Store is uploaded:
   - fix the GitHub billing first (Settings → Billing & plans). On 2026-12-31
     GitHub started no job in the private fork: "recent account payments have failed
     or your spending limit needs to be increased". Without it, checks, site updates
     and app builds all stop. A rejected iOS build means building again, and macOS
     minutes are the expensive ones;
   - give the server a `read:packages` token and check who can see the images:
     `deploy/prod/README.md`, "When the repository becomes private".

## Owner setup, once (no Mac needed)

There are no signing files to make or keep: the workflow asks Apple for a
certificate and a profile, and revokes the certificate when it is done. It also
registers the bundle ID.

### 1. GitHub → `naas-zarify_shop` → Settings → Secrets and variables → Actions → Repository secrets

The same three as in `zarify-food`, with the same values:

| Secret | Value |
|---|---|
| `APP_STORE_KEY_ID` | the Key ID, 10 characters |
| `APP_STORE_ISSUER_ID` | the Issuer ID |
| `APP_STORE_KEY` | the whole text of the `AuthKey_….p8` file, with its first and last lines |

GitHub never shows a saved secret, so copy them from where the `.p8` file is
kept. If it is lost: App Store Connect → Users and Access → Integrations → App
Store Connect API → **Team Keys** → **+**, role **Admin** (a weaker one cannot
make certificates). The file downloads once. Both repositories can use the new
key. It is **not** the push key (`APPLE_PUSH_KEY`), which is a `.p8` file too.

The variable `API_HOST` (the API's host name, without `https://`) is needed too.

### 2. App Store Connect — https://appstoreconnect.apple.com

1. Run the workflow with `action` = `check-only` first: it registers
   `com.zarify.shop`, so that the next form offers it.
2. Apps → **+** → New App: iOS, `Naas-Zarify`, Russian, bundle ID
   `com.zarify.shop`, SKU `naas-zarify-ios`. Apple lets only a person do this. If
   the name is taken, choose another here; the name under the icon does not change.

## Release flow

1. The workflow must be on `main` before GitHub offers it. Actions →
   "Mobile release (iOS, TestFlight)" → Run with `action`:
   - `check-only` — the key, the bundle ID and the app record, in a minute on Linux;
   - `compile-only` — a trial build without signing; needs no Apple account;
   - `artifact-only` — builds and checks the IPA, uploads nothing. For the very
     first run. The IPA is for looking inside only: its certificate is revoked
     after the run, and it cannot be uploaded later;
   - `testflight` — builds, uploads and waits until Apple has accepted the build.

   `version_name` is the same as on Android. macOS minutes use up a private
   repository's Actions quota much faster than Linux ones, so check what is left
   first.
2. App Store Connect → TestFlight: add yourself as an internal tester, install
   the TestFlight app on an iPhone, open the build.
3. Go through the checklist below; fix and rebuild (the build number grows by
   itself).
4. Take the screenshots ("Mobile test (iOS simulator)" with `target` =
   `production` does it), fill the card from `app-store-listing.md`, choose
   **manual release**, Submit for Review.
5. After approval press Release, then give the website its store links: the
   repository variables `APP_STORE_URL`, `PLAY_STORE_URL` and `RUSTORE_URL`, then
   run **Deploy production**. Registration sends web visitors to the app, so this
   matters; the Google Play one can be set today.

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
- [ ] Register a new buyer, cancel on the "Awaiting approval" screen, register again with the same email. Then the same from a refused sign-in.
- [ ] An iPad: the app is iPhone-only, but App Review often tests on one in the scaled window.

## Sources (checked 2026-12-30)

- Xcode 26 / iOS 26 SDK required since 2026-04-28: https://developer.apple.com/news/upcoming-requirements/
- Review guidelines: https://developer.apple.com/app-store/review/guidelines/
- Account deletion: https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/
- Screenshots: https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/
- Text limits: https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information
- Trader status: https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/
- Expo SDK 56 needs Xcode 26.4+ and iOS 16.4+: https://expo.dev/changelog/sdk-56
- The signing pipeline was taken over from `zarify-food` (`docs/APP_STORE.md` there), which has delivered to TestFlight since 2026-12-28.
