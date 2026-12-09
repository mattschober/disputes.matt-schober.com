# disputes.matt-schober.com

Public **Legal Disputes Portal** for the Matt Schober brand — a transparent,
static record of legal matters and disputes.

The site is generated **at build time** from
[Doppler](https://www.doppler.com/) secrets, one per matter, named
`DISPUTE_<id>`, and is published to GitHub Pages. To add, update or remove a
matter, add, edit or delete its secret in Doppler; the site rebuilds on the
next run. There
is no CRM or API call anywhere: Doppler injects the secret on the build server,
and the browser only ever sees pre-rendered HTML.

```
Doppler (DISPUTE_*)     ──▶ GitHub Actions ──▶ node scripts/build.mjs ──▶ dist/ ──▶ Pages
                              └─ runs on push to main, daily cron, manual dispatch,
                                 or a Doppler webhook (repository_dispatch)
```

---

## ⚠️ This is a PUBLIC website — read before adding real matters

`disputes.matt-schober.com` is served publicly. Anything the build publishes is
world-readable and may be cached or indexed by search engines long after it is
removed here. Matters in this portal are captioned `Party A vs. Party B` and
**name private individuals**, so treat every publication default as a decision
with real consequences for people who did not opt in.

**Controls built in to limit exposure:**

| Control | Where | Default | Effect |
| --- | --- | --- | --- |
| Per-matter opt-out | `"publish": false` on a matter | published | Keeps a matter in Doppler but off the site. |
| Publish descriptions | `PUBLISH_DESCRIPTIONS` | `false` | Descriptions are treated as internal notes unless turned on. |
| Publish amounts | `PUBLISH_AMOUNTS` | `false` | Off by default — a dollar figure next to a name reads as a judgment owed. |
| Public reference numbers | `REFERENCE_PREFIX` | `MS` | Cards show a reference derived from the matter's `id` (e.g. `MS-681101`), or the matter's own `reference` if given. |
| No sample data in production | workflow | on | On `main`, cron or manual runs, finding no dispute secrets fails the build instead of publishing placeholder matters. |

A status of `Closed Won` or `Closed Lost` is shown as a neutral **Closed**.

---

## Data format

Each matter is one Doppler secret named `DISPUTE_<id>` whose value is a JSON
object:

```json
{
  "id": "195155681005",
  "caption": "Party A vs Party B",
  "status": "Court Active",
  "opened": "2025-10-22",
  "updated": "2026-07-21"
}
```

If `id` is left out, the part of the secret name after `DISPUTE_` is used.

To add one from a file, put it in Doppler's upload format (the value is the
matter as a JSON string) and run
`doppler secrets upload --project disputes-matt-schober-com --config prd <file>.json`,
or paste the value into a new secret in the Doppler dashboard:

```json
{ "DISPUTE_195155681005": "{\"id\": \"195155681005\", \"caption\": \"Party A vs Party B\", \"status\": \"Court Active\"}" }
```

A single `DISPUTES_DATA` secret holding every matter (an array, or
`{ "disputes": [...] }`, as in
[`mock/disputes.sample.json`](mock/disputes.sample.json)) is also read and can
be combined with `DISPUTE_*` secrets. The same matter may not appear twice.

| Field | Required | Notes |
| --- | --- | --- |
| `id` | yes, unless `reference` is set | Any stable string; only used to derive the public reference number. Keep it unchanged so references stay stable. |
| `reference` | no | Overrides the derived reference verbatim. |
| `caption` | yes | Card title, e.g. `Party A vs Party B`. |
| `status` | yes | Free text. Badge colour comes from keywords (below). |
| `opened` / `updated` | no | Dates, `YYYY-MM-DD` or ISO 8601. |
| `closed` | no | Shown only when the status reads as closed. |
| `description` | no | Published only with `PUBLISH_DESCRIPTIONS=true`. |
| `amount` | no | Number; published only with `PUBLISH_AMOUNTS=true`. |
| `publish` | no | `false` hides the matter. Default `true`. |

Status keywords map to badge states:

| Status contains | State |
| --- | --- |
| closed, resolved, settled, dismissed, withdrawn, judgment | `closed` |
| hold, waiting, await, stayed, paused | `waiting` |
| court, review, progress, active, sent, filed, hearing | `active` |
| anything else (e.g. "Dispute Identified") | `open` |

The build validates the secret and fails with a list of problems (entry number
and field, never the secret's contents) if anything is wrong, so a typo in
Doppler leaves the last good site up rather than publishing a broken one.

---

## Local development

No dependencies are required to build (Node ≥ 20, native `fetch`).

```bash
# Build from sample data (no credentials needed) and preview:
node scripts/build.mjs      # or: npm run build
npm run serve               # http://localhost:8080

# Build from the real list via Doppler:
doppler setup               # select project + config (see doppler.yaml)
doppler run -- npm run build
```

When no dispute secrets are set, the build falls back to
[`mock/disputes.sample.json`](mock/disputes.sample.json) so the site is always
buildable and previewable. Every party in that file is fictional — real matters
live only in Doppler and are never committed to this repo.

In CI, the sample-data fallback is allowed **only on pull requests** (which never
deploy).

---

## Deployment setup (one-time)

1. **Doppler** — in project `disputes-matt-schober-com` / config `prd`, add one
   `DISPUTE_<id>` secret per matter. Add any `SITE_*` /
   `PUBLISH_*` overrides here too. Generate a **service token** for the config
   (this is the `DOPPLER_TOKEN` used by CI).
2. **GitHub** — add the Doppler service token as a repository secret named
   `DOPPLER_TOKEN` (Settings → Secrets and variables → Actions).
3. **GitHub Pages** — Settings → Pages → **Source: GitHub Actions**. The custom
   domain is set via [`CNAME`](CNAME) and preserved on every build.
4. **Optional: instant rebuilds** — add a Doppler webhook on the `prd` config
   that POSTs to `https://api.github.com/repos/mattschober/disputes.matt-schober.com/dispatches`
   with body `{"event_type":"doppler-update"}` and an `Authorization: Bearer`
   GitHub token that can trigger workflows on this repo. Without it, edits
   appear at the next daily run or when you run the workflow by hand.

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) rebuilds and
publishes on every push to `main`, once daily, on manual dispatch, and on the
Doppler webhook. Pull requests build for validation but do not deploy.

---

## Troubleshooting

**`Doppler secret DISPUTE_… is not valid JSON` / `has N problem(s)`.** Fix
that secret in Doppler and re-run the workflow. The deploy job is skipped, so
the previously published site stays up.

**`No DISPUTE_* or DISPUTES_DATA secrets found in Doppler`.** The
`DOPPLER_TOKEN` repo secret is missing, or scoped to a config without the
dispute secrets.

---

## Project layout

```
scripts/
  config.mjs     # all portal/site configuration + env overrides
  source.mjs     # read + validate DISPUTE_* / DISPUTES_DATA secrets (or the mock file)
  build.mjs      # transform matters -> public cards, render, emit dist/
  render.mjs     # HTML template
  serve.mjs      # local static preview server
src/
  styles.css     # design system (light/dark, responsive)
  app.js         # client-side search + status filtering
mock/
  disputes.sample.json
.github/workflows/deploy.yml
CNAME
```

Build output (`dist/`) is generated by CI and is **not** committed.
