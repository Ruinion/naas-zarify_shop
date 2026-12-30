// Takes back the certificate signing.mjs made: node revoke.mjs <certificate id>
// Only ever the one of this run: the account's other apps have their own.
import { apple } from './api.mjs';

const id = process.argv[2];
if (!id) throw new Error('Usage: node revoke.mjs <certificate id>');
try {
  await apple(`/v1/certificates/${encodeURIComponent(id)}`, { method: 'DELETE' });
  console.log(`Certificate ${id} is revoked`);
} catch (e) {
  if (e.status !== 404) throw e; // 404: a re-run, it is gone already
  console.log(`Certificate ${id} was revoked before`);
}
