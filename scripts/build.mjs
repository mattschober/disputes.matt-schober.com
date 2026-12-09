// Build entrypoint: render one page of text from a JSON document stored in
// Doppler, and emit it as a static site into dist/.
//
//   doppler run -- node scripts/build.mjs
//
// The JSON lives in the Doppler secret PAGE_CONTENT (override the name with
// PAGE_CONTENT_SECRET). Format:
//
//   {
//     "title": "Page heading",
//     "body": "First paragraph.\n\nSecond paragraph."
//   }
//
// "body" may also be an array of paragraph strings. A blank line starts a new
// paragraph; a single line break is kept as a line break. All text is shown as
// plain text: HTML in it is displayed literally, never run.
//
// Without the secret the build uses placeholder text, except when
// REQUIRE_LIVE_DATA=true (production), where it fails so the live site is
// never replaced with placeholder text.

import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

const SECRET = (process.env.PAGE_CONTENT_SECRET ?? '').trim() || 'PAGE_CONTENT';
const PLACEHOLDER = {
  title: 'Placeholder',
  body: 'This text appears only in local and pull-request builds without the PAGE_CONTENT secret.',
};

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Read and validate the page content; errors never echo the secret's value. */
function loadContent() {
  const raw = (process.env[SECRET] ?? '').trim();
  if (!raw) {
    if (process.env.REQUIRE_LIVE_DATA === 'true') {
      throw new Error(`Doppler secret ${SECRET} is not set. Refusing to publish placeholder text.`);
    }
    console.log(`ℹ️  No ${SECRET} — building with placeholder text.`);
    return PLACEHOLDER;
  }

  let c;
  try {
    c = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Doppler secret ${SECRET} is not valid JSON (${err.message}).`);
  }
  if (!c || typeof c !== 'object' || Array.isArray(c)) {
    throw new Error(`Doppler secret ${SECRET} must be a JSON object with "title" and "body".`);
  }
  const bodyOk =
    (typeof c.body === 'string' && c.body.trim()) ||
    (Array.isArray(c.body) && c.body.length && c.body.every((p) => typeof p === 'string'));
  if (!bodyOk) {
    throw new Error(`Doppler secret ${SECRET}: "body" must be a non-empty string or an array of strings.`);
  }
  if (c.title !== undefined && typeof c.title !== 'string') {
    throw new Error(`Doppler secret ${SECRET}: "title" must be a string.`);
  }
  console.log(`🔐 Building from Doppler secret ${SECRET}.`);
  return c;
}

/** Turn body text into escaped <p> elements. */
function paragraphs(body) {
  const parts = Array.isArray(body) ? body : body.split(/\n\s*\n/);
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `    <p>${p.split('\n').map(escapeHtml).join('<br>\n')}</p>`)
    .join('\n');
}

const content = loadContent();
const title = (content.title ?? '').trim();

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${escapeHtml(title || 'disputes.matt-schober.com')}</title>
  <style>
    body {
      margin: 0; padding: 3rem 1.25rem;
      font-family: "Times New Roman", Times, serif; font-size: 1.15rem; line-height: 1.6;
      color: #1a1a1a; background: #fff;
    }
    main { max-width: 40rem; margin: 0 auto; }
    h1 { font-size: 2rem; font-weight: normal; margin: 0 0 1.5rem; }
    p { margin: 0 0 1.1rem; }
  </style>
</head>
<body>
  <main>
${title ? `    <h1>${escapeHtml(title)}</h1>\n` : ''}${paragraphs(content.body)}
  </main>
</body>
</html>
`;

await mkdir(DIST, { recursive: true });
await writeFile(join(DIST, 'index.html'), html, 'utf8');
await writeFile(join(DIST, 'robots.txt'), 'User-agent: *\nDisallow: /\n', 'utf8');
// Preserve the custom-domain file for GitHub Pages.
if (existsSync(join(ROOT, 'CNAME'))) await copyFile(join(ROOT, 'CNAME'), join(DIST, 'CNAME'));
console.log(`✅ Built page → ${DIST}`);
