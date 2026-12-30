// Signing files for one build: node signing.mjs <folder>
// Makes a distribution certificate and an App Store profile with Apple's key,
// so there is no .p12 to keep, lose or renew. Writes to <folder>:
//   certificate-id, distribution.p12 (password in p12-password), app-store.mobileprovision
// revoke.mjs takes the certificate back after the build. Apps already in the
// store and builds already uploaded are not affected: Apple signs those itself.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { apple, bundleIdentifier, findBundleId } from './api.mjs';

const PROFILE = 'Naas-Zarify App Store';
const PRIVATE = { mode: 0o600 };

if (!process.argv[2]) throw new Error('Usage: node signing.mjs <folder>');
const dir = resolve(process.argv[2]);
const file = (name) => join(dir, name);
const openssl = (args) => execFileSync('openssl', args, { stdio: ['ignore', 'ignore', 'pipe'] });
mkdirSync(dir, { recursive: true, mode: 0o700 });

const bundleId = await findBundleId(bundleIdentifier());
if (!bundleId) throw new Error(`Bundle ID ${bundleIdentifier()} is not registered: run check.mjs first`);

openssl([
  'req', '-new', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=Naas-Zarify release',
  '-keyout', file('key.pem'), '-out', file('request.pem'),
]);
const { data: certificate } = await apple('/v1/certificates', {
  method: 'POST',
  data: {
    type: 'certificates',
    attributes: { certificateType: 'DISTRIBUTION', csrContent: readFileSync(file('request.pem'), 'utf8') },
  },
});
// At once: whatever fails below, the last job must be able to revoke it.
writeFileSync(file('certificate-id'), certificate.id);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `certificate_id=${certificate.id}\n`);

writeFileSync(file('certificate.cer'), Buffer.from(certificate.attributes.certificateContent, 'base64'));
openssl(['x509', '-inform', 'DER', '-in', file('certificate.cer'), '-out', file('certificate.pem')]);
writeFileSync(file('p12-password'), randomBytes(18).toString('hex'), PRIVATE);
// macOS's keychain does not read the newer encryption OpenSSL 3 uses by
// default. Spelled out instead of -legacy, which the runner's LibreSSL lacks.
openssl([
  'pkcs12', '-export', '-keypbe', 'PBE-SHA1-3DES', '-certpbe', 'PBE-SHA1-3DES', '-macalg', 'sha1',
  '-inkey', file('key.pem'), '-in', file('certificate.pem'), '-name', 'Naas-Zarify',
  '-out', file('distribution.p12'), '-passout', `file:${file('p12-password')}`,
]);

// The last build's profile went out of use with its certificate.
const { data: profiles } = await apple(`/v1/profiles?filter[name]=${encodeURIComponent(PROFILE)}&limit=200`);
for (const old of profiles.filter((p) => p.attributes.name === PROFILE)) {
  await apple(`/v1/profiles/${encodeURIComponent(old.id)}`, { method: 'DELETE' });
}
const { data: profile } = await apple('/v1/profiles', {
  method: 'POST',
  data: {
    type: 'profiles',
    attributes: { name: PROFILE, profileType: 'IOS_APP_STORE' },
    relationships: {
      bundleId: { data: { type: 'bundleIds', id: bundleId.id } },
      certificates: { data: [{ type: 'certificates', id: certificate.id }] },
    },
  },
});
writeFileSync(file('app-store.mobileprovision'), Buffer.from(profile.attributes.profileContent, 'base64'));
console.log(`Certificate ${certificate.id} and the profile “${PROFILE}” are ready`);
