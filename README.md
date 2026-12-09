# disputes.matt-schober.com

One page of text. The text lives in a JSON document in
[Doppler](https://www.doppler.com/), in the secret `PAGE_CONTENT`, and is
rendered into a static page at build time. Nothing else is published.

## Page content

```json
{
  "title": "Page heading",
  "body": "First paragraph.\n\nSecond paragraph."
}
```

- `title` — optional heading.
- `body` — required. A string where a blank line (`\n\n`) starts a new
  paragraph and a single line break is kept, or an array of paragraph strings.
- Text is shown exactly as written; HTML in it is displayed, not run.

If the JSON is invalid or `PAGE_CONTENT` is missing, the production build fails
and the current page stays up.

## Build

```bash
node scripts/build.mjs                  # placeholder text, no credentials
doppler run -- node scripts/build.mjs   # real text from Doppler
npm run serve                           # preview at http://localhost:8080
```

## Deploy (one-time setup)

1. **Doppler** — in project `disputes-matt-schober-com` / config `prd`, add the
   secret `PAGE_CONTENT`. Generate a **service token** for that config.
2. **GitHub** — add the service token as the repository secret `DOPPLER_TOKEN`.
3. **GitHub Pages** — Settings → Pages → Source: **GitHub Actions**.
4. **Optional** — a Doppler webhook on `prd` that POSTs
   `{"event_type":"doppler-update"}` to
   `https://api.github.com/repos/mattschober/disputes.matt-schober.com/dispatches`
   (with a GitHub token that can trigger workflows) rebuilds the page as soon
   as the text changes. Otherwise run the workflow by hand or push to `main`.

The page and `robots.txt` ask search engines not to index the site.
