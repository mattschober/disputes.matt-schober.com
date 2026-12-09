// Build entrypoint: emit a single static page that links to the Disputes
// pipeline in HubSpot. No dispute data is read or published.
//
//   node scripts/build.mjs
//
// Override the link with HUBSPOT_URL if needed.

import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

// Deals board for portal 244055979. Opening it requires a HubSpot login.
const url =
  (process.env.HUBSPOT_URL ?? '').trim() ||
  'https://app.hubspot.com/contacts/244055979/objects/0-3/views/all/board';

const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>HubSpot</title>
  <style>
    html, body { height: 100%; margin: 0; }
    body {
      display: flex; align-items: center; justify-content: center;
      font-family: "Times New Roman", Times, serif; font-size: 1.4rem;
    }
  </style>
</head>
<body>
  <a href="${escapeHtml(url)}" rel="noopener noreferrer">HubSpot</a>
</body>
</html>
`;

await mkdir(DIST, { recursive: true });
await writeFile(join(DIST, 'index.html'), html, 'utf8');
await writeFile(join(DIST, 'robots.txt'), 'User-agent: *\nDisallow: /\n', 'utf8');
// Preserve the custom-domain file for GitHub Pages.
if (existsSync(join(ROOT, 'CNAME'))) await copyFile(join(ROOT, 'CNAME'), join(DIST, 'CNAME'));
console.log(`✅ Built link page → ${url}`);
