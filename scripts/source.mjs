// Dispute data source for the build.
//
// The list of matters lives in a single Doppler secret (DISPUTES_DATA by
// default) holding JSON. Doppler injects it into the environment at build time
// via `doppler run`, so the data is never committed to this repo and never
// fetched from the browser. When the secret is absent, the build falls back to
// mock/disputes.sample.json so the site stays buildable without credentials.
//
// Accepted shapes for the secret:
//   { "disputes": [ { ...matter }, ... ] }   or   [ { ...matter }, ... ]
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

/** True when the Doppler secret holding the dispute list is present. */
export const hasSecretData = () => Boolean(config.data.secretValue);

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

/** Load matters from the Doppler secret, or from the sample file without it. */
export async function loadMatters() {
  if (hasSecretData()) {
    return parseMatters(config.data.secretValue, `Doppler secret ${config.data.secretName}`);
  }
  return parseMatters(await readFile(MOCK_PATH, 'utf8'), 'mock/disputes.sample.json');
}
