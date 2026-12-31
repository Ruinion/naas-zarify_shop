// Checks that a build could be signed and uploaded, before a macOS runner is
// used: the key, room for a certificate, the bundle ID (registered here when it
// is not yet) and the app's record. Uploads nothing.
//   node check.mjs            also passes while only the app's record is missing
//   node check.mjs --upload   the record is required: Apple takes no build without it
import { apple, bundleIdentifier, findApp, findBundleId, missingSecrets, say } from './api.mjs';

const PLAN = 'docs/plans/2026-12-30-app-store-release.md';
const APP_NAME = 'Naas-Zarify';
// Apple allows an account few distribution certificates, and a build makes one.
const MAX_CERTIFICATES = 3;

const upload = process.argv.includes('--upload');
let failed = false;

function problem(text) {
  say(`- ❌ ${text}`);
  console.log(`::error::${text}`);
  failed = true;
}

async function checkKey() {
  try {
    // Certificates are open only to the role Admin.
    const { data } = await apple('/v1/certificates?filter[certificateType]=DISTRIBUTION,IOS_DISTRIBUTION&limit=50');
    if (data.length >= MAX_CERTIFICATES) {
      problem(
        `The Apple account has ${data.length} distribution certificates and no room for the one a build makes: revoke an unused one at https://developer.apple.com/account/resources/certificates/list`,
      );
      return true;
    }
    say(`- ✅ The key works and may sign apps (${data.length} distribution certificates in the account)`);
    return true;
  } catch (e) {
    if (e.status === 401) {
      problem(
        `Apple refuses the key: the three APP_STORE_* secrets must belong to one key that is not revoked (not the push key). Apple says: ${e.message}`,
      );
    } else if (e.status === 403) {
      problem(
        `The key may not sign apps: it must be a team key with the role Admin, and new agreements in App Store Connect → Business must be accepted. Apple says: ${e.message}`,
      );
    } else {
      problem(e.message);
    }
    return false;
  }
}

async function checkBundleId(bundleId) {
  let record = await findBundleId(bundleId);
  const isNew = !record;
  if (isNew) {
    ({ data: record } = await apple('/v1/bundleIds', {
      method: 'POST',
      data: { type: 'bundleIds', attributes: { identifier: bundleId, name: APP_NAME, platform: 'IOS' } },
    }));
  }
  // The notifications library adds the push entitlement; the profile must allow it.
  await apple('/v1/bundleIdCapabilities', {
    method: 'POST',
    data: {
      type: 'bundleIdCapabilities',
      attributes: { capabilityType: 'PUSH_NOTIFICATIONS', settings: [] },
      relationships: { bundleId: { data: { type: 'bundleIds', id: record.id } } },
    },
  }).catch((e) => {
    if (e.status !== 409) throw e; // 409: it has it already
  });
  say(`- ✅ Bundle ID \`${bundleId}\` is registered${isNew ? ' (just now)' : ''}, with push notifications`);
}

async function checkApp(bundleId) {
  const app = await findApp(bundleId);
  if (app) {
    say(`- ✅ App Store Connect has the app “${app.attributes.name}” (Apple ID ${app.id})`);
    return;
  }
  const text = `App Store Connect has no app with the bundle ID ${bundleId}: create it by hand (${PLAN}, “Owner setup”)`;
  if (upload) problem(text);
  else say(`- ⏳ ${text}`);
}

say('### App Store check');
const missing = missingSecrets();
if (missing.length) {
  problem(`Not set (Settings → Secrets and variables → Actions): ${missing.join(', ')} (${PLAN}, “Owner setup”)`);
} else if (await checkKey()) {
  const bundleId = bundleIdentifier();
  await checkBundleId(bundleId).catch((e) =>
    problem(`Bundle ID ${bundleId}: ${e.message}. If another Apple account has it, it must be released there first`),
  );
  await checkApp(bundleId).catch((e) => problem(e.message));
}
process.exitCode = failed ? 1 : 0;
