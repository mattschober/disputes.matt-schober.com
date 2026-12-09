# disputes.matt-schober.com

A single page with one link to the Disputes pipeline in HubSpot. No dispute
data is stored in this repo or published on the site; the records live in
HubSpot, which requires a login.

## Build

```bash
node scripts/build.mjs      # writes dist/index.html, robots.txt, CNAME
npm run serve               # preview at http://localhost:8080
```

Set `HUBSPOT_URL` to change where the link points.

## Deploy

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds and
publishes to GitHub Pages on every push to `main` or manual run. No secrets
are needed. The page and `robots.txt` ask search engines not to index it.
