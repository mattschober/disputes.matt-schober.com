// Build entrypoint: read the legal-dispute list from the Doppler secret (or the
// mock file), transform it into a public-safe shape, and emit a fully static
// site into dist/.
//
//   node scripts/build.mjs
//
// In CI this is run as `doppler run -- node scripts/build.mjs`, so Doppler
// injects the DISPUTE_* / DISPUTES_DATA secrets (and any SITE_*/PUBLISH_* overrides) into the
// environment.

import { mkdir, writeFile, copyFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { config, STATUS_LABEL_OVERRIDES, stateForStageLabel } from './config.mjs';
import { loadMatters, hasSecretData } from './source.mjs';
import { renderPage } from './render.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DIST = join(ROOT, 'dist');
const SRC = join(ROOT, 'src');

/** Strip any HTML tags and collapse whitespace in free-text descriptions. */
function toPlainText(html = '') {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Build a public reference number that never exposes the raw record id. */
function referenceFor(id) {
  const digits = String(id).replace(/\D/g, '');
  const tail = digits.slice(-6).padStart(6, '0');
  return `${config.publish.referencePrefix}-${tail}`;
}

/** Format a deal amount as a plain USD figure, or null when not publishable. */
function amountFor(raw) {
  if (!config.publish.includeAmounts) return null;
  const n = Number(raw);
  if (!raw || Number.isNaN(n) || n <= 0) return null;
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

/** Resolve a free-text status to its public label and semantic state. */
function statusFor(raw) {
  const label = String(raw).trim();
  // State derives from the real label, not the public override, so
  // "Closed Won" still colours as closed after being relabelled.
  return {
    statusLabel: STATUS_LABEL_OVERRIDES[label.toLowerCase()] || label,
    state: stateForStageLabel(label),
  };
}

/** Map a matter from the data source into the public shape the template uses. */
function toDispute(m) {
  const { statusLabel, state } = statusFor(m.status);

  return {
    reference: m.reference ? String(m.reference).trim() : referenceFor(m.id),
    subject: String(m.caption).trim(),
    description: config.publish.includeDescriptions ? toPlainText(m.description || '') : '',
    statusLabel,
    state,
    amount: amountFor(m.amount),
    filed: m.opened || null,
    updated: m.updated || null,
    closed: state === 'closed' ? m.closed || null : null,
  };
}

async function copyStatic() {
  const files = await readdir(SRC);
  await Promise.all(files.map((f) => copyFile(join(SRC, f), join(DIST, f))));

  // Preserve the custom-domain file for GitHub Pages.
  if (existsSync(join(ROOT, 'CNAME'))) {
    await copyFile(join(ROOT, 'CNAME'), join(DIST, 'CNAME'));
  }
}

async function main() {
  const live = hasSecretData();
  if (!live && process.env.REQUIRE_LIVE_DATA === 'true') {
    throw new Error(
      'No DISPUTE_* or DISPUTES_DATA secrets found in Doppler. Refusing to publish sample data.'
    );
  }
  console.log(live
    ? '🔐 Building from Doppler secrets.'
    : 'ℹ️  No Doppler dispute secrets — building from mock/disputes.sample.json.');

  const disputes = (await loadMatters())
    .map(toDispute)
    .sort((a, b) => new Date(b.filed || 0) - new Date(a.filed || 0));

  const meta = {
    generatedAt: new Date().toISOString(),
    source: live ? 'maintained record' : 'sample data',
    count: disputes.length,
  };

  await mkdir(DIST, { recursive: true });
  await copyStatic();
  await writeFile(join(DIST, 'index.html'), renderPage(disputes, meta), 'utf8');
  // Machine-readable copy for transparency / future consumers.
  await writeFile(
    join(DIST, 'data.json'),
    JSON.stringify({ meta, disputes }, null, 2),
    'utf8'
  );

  console.log(
    `✅ Built ${disputes.length} matter(s) → ${DIST}` +
      `\n   descriptions: ${config.publish.includeDescriptions ? 'published' : 'withheld'}` +
      `, amounts: ${config.publish.includeAmounts ? 'published' : 'withheld'}`
  );
}

main().catch((err) => {
  console.error(`❌ Build failed: ${err.message}`);
  // Exit non-zero so the deploy job is skipped and the last good site stays up.
  process.exit(1);
});
