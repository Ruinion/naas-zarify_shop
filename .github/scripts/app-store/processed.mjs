// Waits until Apple has processed an upload: node processed.mjs <version> <build number>
// Fails if Apple refuses the build, which it otherwise says only by email.
import { apple, bundleIdentifier, findApp, say } from './api.mjs';

const ATTEMPTS = 45;
const PAUSE_MS = Number(process.env.PAUSE_SECONDS ?? 60) * 1000;

const [version, build] = process.argv.slice(2);
if (!version || !build) throw new Error('Usage: node processed.mjs <version> <build number>');

async function processingState() {
  const app = await findApp(bundleIdentifier());
  if (!app) return 'the app is not found';
  const query = new URLSearchParams({
    'filter[app]': app.id,
    'filter[version]': build,
    'filter[preReleaseVersion.version]': version,
    limit: '1',
  });
  const { data } = await apple(`/v1/builds?${query}`);
  return data[0]?.attributes.processingState ?? 'not listed yet';
}

let state = '';
for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
  if (attempt) await new Promise((done) => setTimeout(done, PAUSE_MS));
  // A passing fault of the network or of Apple: ask again.
  state = await processingState().catch((e) => e.message);
  console.log(`${new Date().toISOString().slice(11, 16)} ${state}`);
  if (state === 'VALID' || state === 'FAILED' || state === 'INVALID') break;
}
if (state === 'VALID') {
  say(`- ✅ In TestFlight: version ${version}, build ${build}`);
} else {
  const text =
    state === 'FAILED' || state === 'INVALID'
      ? `Apple did not accept build ${build} (${state}): the reason is in its email to the account and in App Store Connect → TestFlight`
      : `Apple is still processing build ${build}: look in App Store Connect → TestFlight later`;
  say(`- ❌ ${text}`);
  console.log(`::error::${text}`);
  process.exitCode = 1;
}
