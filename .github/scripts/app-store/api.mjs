// App Store Connect API with the team key of the `production` environment:
// APP_STORE_KEY_ID, APP_STORE_ISSUER_ID and APP_STORE_KEY (the text of the
// .p8 file). The key belongs to the same Apple account as the zarify-food app
// (docs/plans/2026-12-30-app-store-release.md). Needs the role Admin: a weaker
// one cannot make signing certificates.
import { createPrivateKey, sign } from 'node:crypto';
import { appendFileSync } from 'node:fs';

// Overridden only to try the scripts against a stand-in.
const API = process.env.APP_STORE_API ?? 'https://api.appstoreconnect.apple.com';
const SECRETS = ['APP_STORE_KEY_ID', 'APP_STORE_ISSUER_ID', 'APP_STORE_KEY'];
const TOKEN_SECONDS = 600; // Apple refuses more than 20 minutes

/** The names of the secrets that are not set. */
export const missingSecrets = () => SECRETS.filter((name) => !process.env[name]?.trim());

/** `bundle id` of the app, from the workflow. */
export function bundleIdentifier() {
  const id = process.env.BUNDLE_ID;
  if (!id) throw new Error('BUNDLE_ID is not set');
  return id;
}

/** To the log and to the run's summary page. */
export function say(line) {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
}

function token() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'ES256', kid: process.env.APP_STORE_KEY_ID.trim(), typ: 'JWT' };
  const claims = {
    iss: process.env.APP_STORE_ISSUER_ID.trim(),
    iat: now,
    exp: now + TOKEN_SECONDS,
    aud: 'appstoreconnect-v1',
  };
  const text = `${encode(header)}.${encode(claims)}`;
  let key;
  try {
    key = createPrivateKey(`${process.env.APP_STORE_KEY.trim()}\n`);
  } catch {
    throw new Error(
      'APP_STORE_KEY is not a key: paste the whole .p8 file, with the lines BEGIN PRIVATE KEY and END PRIVATE KEY',
    );
  }
  const signature = sign('sha256', Buffer.from(text), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${text}.${signature}`;
}

export async function apple(path, { method = 'GET', data } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token()}`, ...(data ? { 'Content-Type': 'application/json' } : {}) },
    body: data ? JSON.stringify({ data }) : undefined,
  });
  const json = await res.json().catch(() => null); // DELETE answers without a body
  if (res.ok) return json;
  const { title = 'error', detail } = json?.errors?.[0] ?? {};
  throw Object.assign(new Error(`${title}${detail ? `: ${detail}` : ''} (${res.status})`), { status: res.status });
}

const byIdentifier = (path, bundleId) => `${path}=${encodeURIComponent(bundleId)}&limit=200`;

/** The registered bundle ID, or null. Apple's filter also matches longer identifiers. */
export async function findBundleId(bundleId) {
  const { data } = await apple(byIdentifier('/v1/bundleIds?filter[identifier]', bundleId));
  return data.find((item) => item.attributes.identifier === bundleId) ?? null;
}

/** The app's record in App Store Connect, which only a person can make; null before that. */
export async function findApp(bundleId) {
  const { data } = await apple(byIdentifier('/v1/apps?filter[bundleId]', bundleId));
  return data.find((item) => item.attributes.bundleId === bundleId) ?? null;
}
