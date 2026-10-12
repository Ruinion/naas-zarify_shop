#!/usr/bin/env node
// Uploads a signed APK to RuStore through its public API and, on request,
// submits it for moderation. Updates only: RuStore creates a draft solely
// for an app that already has an active version, so the very first version
// is uploaded by hand in the RuStore Console (docs/plans/2026-10-12-rustore-release.md).
//
//   RUSTORE_KEY_ID=…  RUSTORE_PRIVATE_KEY=…  node apps/mobile/scripts/rustore-publish.mjs \
//     --apk build/naas-zarify-1.0.1-102.apk [--package com.zarify.shop] \
//     [--whats-new "text"] [--publish-type MANUAL|INSTANTLY] [--submit] [--priority 0-5]
//
// RUSTORE_PRIVATE_KEY is the key the Console shows when the API key is
// created (base64 PKCS#8, with or without the PEM armour); RUSTORE_KEY_ID is
// that key's ID from the same table. Both live in the GitHub `production`
// environment; the key signs a timestamp, nothing else leaves the runner.
// API reference: https://www.rustore.ru/help/en/work-with-rustore-api
import { createPrivateKey, sign } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const API = 'https://public-api.rustore.ru';
const DEFAULT_PACKAGE = 'com.zarify.shop';
const PUBLISH_TYPES = new Set(['MANUAL', 'INSTANTLY']);

function parseArgs(argv) {
  const out = { package: DEFAULT_PACKAGE, publishType: 'MANUAL', submit: false, priority: 0, whatsNew: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      const value = argv[i + 1];
      if (value === undefined) throw new Error(`${arg} needs a value`);
      i += 1;
      return value;
    };
    switch (arg) {
      case '--apk': out.apk = next(); break;
      case '--package': out.package = next(); break;
      case '--whats-new': out.whatsNew = next(); break;
      case '--publish-type': out.publishType = next().toUpperCase(); break;
      case '--priority': out.priority = Number(next()); break;
      case '--submit': out.submit = true; break;
      default: throw new Error(`unknown argument ${arg}`);
    }
  }
  if (!out.apk) throw new Error('--apk <file> is required');
  if (!PUBLISH_TYPES.has(out.publishType)) throw new Error('--publish-type must be MANUAL or INSTANTLY');
  if (!Number.isInteger(out.priority) || out.priority < 0 || out.priority > 5) throw new Error('--priority must be 0–5');
  return out;
}

function env(name) {
  const value = process.env[name];
  if (!value || !value.trim()) throw new Error(`${name} is not set`);
  return value.trim();
}

/** The Console hands out the raw base64 PKCS#8 body; PEM armour is accepted too. */
function loadPrivateKey(raw) {
  if (raw.includes('-----BEGIN')) return createPrivateKey(raw);
  return createPrivateKey({ key: Buffer.from(raw.replace(/\s+/g, ''), 'base64'), format: 'der', type: 'pkcs8' });
}

/** RuStore wants an offset timestamp (e.g. 2023-08-11T13:31:17.580+03:00) no older than 60 s. */
function timestamp() {
  return new Date().toISOString().replace('Z', '+00:00');
}

async function request(method, pathname, { token, json, form } = {}) {
  const headers = {};
  if (token) headers['Public-Token'] = token;
  let body;
  if (json) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form) {
    body = form;
  }
  const res = await fetch(`${API}${pathname}`, { method, headers, body });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { code: `HTTP ${res.status}`, message: text.slice(0, 300) };
  }
  if (!res.ok || data.code !== 'OK') {
    throw new Error(`${method} ${pathname} failed: HTTP ${res.status} ${data.code ?? ''} ${data.message ?? ''}`.trim());
  }
  return data;
}

/** Signature = SHA512withRSA over keyId + timestamp, base64; the token lives 900 s. */
async function getToken(keyId, privateKey) {
  const ts = timestamp();
  const signature = sign('sha512', Buffer.from(`${keyId}${ts}`, 'utf8'), privateKey).toString('base64');
  const res = await request('POST', '/public/auth', { json: { keyId, timestamp: ts, signature } });
  const token = res.body?.jwe;
  if (!token) throw new Error('auth answered without a jwe token');
  return token;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const keyId = env('RUSTORE_KEY_ID');
  const privateKey = loadPrivateKey(env('RUSTORE_PRIVATE_KEY'));
  const apkPath = path.resolve(args.apk);
  const apkSize = (await stat(apkPath)).size;
  console.log(`RuStore: ${args.package}, ${path.basename(apkPath)} (${(apkSize / 1024 / 1024).toFixed(1)} MB)`);

  const versionPath = `/public/v1/application/${encodeURIComponent(args.package)}/version`;
  const draft = await request('POST', versionPath, {
    token: await getToken(keyId, privateKey),
    json: { publishType: args.publishType, ...(args.whatsNew ? { whatsNew: args.whatsNew } : {}) },
  });
  // The docs show the id both as a bare number and under `versionId`.
  const versionId = typeof draft.body === 'number' ? draft.body : draft.body?.versionId ?? draft.content?.versionId;
  if (!versionId) throw new Error(`draft created but no versionId in the answer: ${JSON.stringify(draft)}`);
  console.log(`draft version ${versionId} created (${args.publishType})`);

  const form = new FormData();
  form.append('file', new Blob([await readFile(apkPath)], { type: 'application/vnd.android.package-archive' }), path.basename(apkPath));
  // A fresh token for the upload: a slow upload must not outlive the 15-minute one above.
  const upload = await request('POST', `${versionPath}/${versionId}/apk?isMainApk=true&servicesType=Unknown`, {
    token: await getToken(keyId, privateKey),
    form,
  });
  const permissions = upload.body?.permissions;
  console.log(`apk uploaded${permissions ? `; permissions seen: ${JSON.stringify(permissions)}` : ''}`);

  if (!args.submit) {
    console.log('left as a draft: it shows up in the Console only after submission; rerun with --submit or finish there');
    return;
  }
  await request('POST', `${versionPath}/${versionId}/commit?priorityUpdate=${args.priority}`, {
    token: await getToken(keyId, privateKey),
  });
  console.log(`version ${versionId} submitted for moderation`);
}

main().catch((err) => {
  console.error(`rustore-publish: ${err.message}`);
  process.exit(1);
});
