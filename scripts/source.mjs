// Dispute data source for the build.
//
// Matters live in Doppler and are injected into the environment at build time
// via `doppler run`, so the data is never committed to this repo and never
// fetched from the browser. Two forms are read, and may be combined:
//
//   DISPUTE_<id>    one secret per matter, holding a single matter object.
//                   If the object has no "id", the part after DISPUTE_ is used.
//   DISPUTES_DATA   one secret holding every matter:
//                   { "disputes": [ {...}, ... ] }  or  [ {...}, ... ]
//
// When neither is present, the build falls back to mock/disputes.sample.json
// so the site stays buildable without credentials.
//
// Matter fields:
//   id           required unless `reference` is given; any stable string. Used
//                only to derive the public reference number (MS-xxxxxx).
//   reference    optional; overrides the derived reference verbatim.
//   caption      required; the case caption, e.g. "A vs B".
//   status       required; free text, e.g. "Court Active". Badge colour is
//                derived from keywords (see stateForStageLabel in config.mjs).
//   opened       optional date (YYYY-MM-DD or ISO 8601).
//   updated      optional date.
//   closed       optional date; shown only when the status reads as closed.
//   description  optional; published only when PUBLISH_DESCRIPTIONS=true.
//   amount       optional number; published only when PUBLISH_AMOUNTS=true.
//   publish      optional boolean, default true. false keeps the matter in
//                Doppler but off the public site.

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { config } from './config.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MOCK_PATH = join(__dirname, '..', 'mock', 'disputes.sample.json');

const PER_MATTER_PREFIX = 'DISPUTE_';

/** Env vars holding one matter each, sorted by name for a stable order. */
function perMatterSecrets() {
  return Object.keys(process.env)
    .filter((k) => k.startsWith(PER_MATTER_PREFIX) && k.length > PER_MATTER_PREFIX.length)
    .filter((k) => (process.env[k] ?? '').trim())
    .sort();
}

/** True when any matter data from Doppler is present. */
export const hasSecretData = () =>
  Boolean(config.data.secretValue) || perMatterSecrets().length > 0;

/**
 * Parse and validate the matter list. Errors name the problem and the entry
 * number but never echo the secret's contents into CI logs.
 */
export function parseMatters(raw, sourceName) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `${sourceName} is not valid JSON (${err.message}). ` +
        'Fix the secret in Doppler; the last good site stays up until then.'
    );
  }

  const list = Array.isArray(parsed) ? parsed : parsed?.disputes;
  if (!Array.isArray(list)) {
    throw new Error(
      `${sourceName} must be a JSON array of matters or an object with a "disputes" array.`
    );
  }

  const problems = [];
  list.forEach((m, i) => {
    const n = `entry ${i + 1}`;
    if (!m || typeof m !== 'object' || Array.isArray(m)) {
      problems.push(`${n}: must be an object`);
      return;
    }
    if (!String(m.caption ?? '').trim()) problems.push(`${n}: "caption" is required`);
    if (!String(m.status ?? '').trim()) problems.push(`${n}: "status" is required`);
    if (!String(m.id ?? '').trim() && !String(m.reference ?? '').trim()) {
      problems.push(`${n}: "id" or "reference" is required`);
    }
    for (const field of ['opened', 'updated', 'closed']) {
      const v = m[field];
      if (v && Number.isNaN(new Date(v).getTime())) {
        problems.push(`${n}: "${field}" is not a valid date`);
      }
    }
    if (m.publish !== undefined && typeof m.publish !== 'boolean') {
      problems.push(`${n}: "publish" must be true or false`);
    }
  });
  if (problems.length) {
    throw new Error(`${sourceName} has ${problems.length} problem(s):\n  - ${problems.join('\n  - ')}`);
  }

  const kept = list.filter((m) => m.publish !== false);
  const withheld = list.length - kept.length;
  if (withheld) console.log(`ℹ️  ${withheld} matter(s) marked "publish": false — not published.`);
  return kept;
}

/** Parse one DISPUTE_<id> secret into a single matter. */
function parseOneMatter(name) {
  let m;
  try {
    m = JSON.parse(process.env[name]);
  } catch (err) {
    throw new Error(`Doppler secret ${name} is not valid JSON (${err.message}).`);
  }
  if (!m || typeof m !== 'object' || Array.isArray(m)) {
    throw new Error(`Doppler secret ${name} must hold a single matter object.`);
  }
  if (!String(m.id ?? '').trim() && !String(m.reference ?? '').trim()) {
    m = { ...m, id: name.slice(PER_MATTER_PREFIX.length) };
  }
  return { name, matter: m };
}

/** Load matters from Doppler secrets, or from the sample file without them. */
export async function loadMatters() {
  if (!hasSecretData()) {
    return parseMatters(await readFile(MOCK_PATH, 'utf8'), 'mock/disputes.sample.json');
  }

  const matters = [];
  const singles = perMatterSecrets().map(parseOneMatter);
  for (const { name, matter } of singles) {
    matters.push(...parseMatters(JSON.stringify([matter]), `Doppler secret ${name}`));
  }
  if (singles.length) console.log(`🔐 Read ${singles.length} DISPUTE_* secret(s).`);

  if (config.data.secretValue) {
    matters.push(
      ...parseMatters(config.data.secretValue, `Doppler secret ${config.data.secretName}`)
    );
  }

  const seen = new Set();
  for (const m of matters) {
    const key = String(m.reference || m.id);
    if (seen.has(key)) {
      throw new Error(`Matter "${key}" appears more than once across the Doppler secrets.`);
    }
    seen.add(key);
  }
  return matters;
}
