# Moving bombmaps.co.uk from GitHub Pages to Cloudflare Workers

**Status (1 Dec 2026):** done. The zone is on Cloudflare (nameservers isabel/neil.ns.cloudflare.com, set at Fasthosts), the apex is a Worker custom domain, and www 301s to the apex via a redirect rule. The steps below are kept for reference.

Set up the same way as Sweep Check: the repo deploys to a Cloudflare Worker on every push to
`main` (Workers Builds). Static files are served straight from Cloudflare's edge as Workers
static assets. Only `/api/*` and `/news.html` run Worker code (`worker/index.js`).

Nothing about the site itself changes: same files, same `?v=` release routine, same
`node tools/build-seo-pages.js`. `.assetsignore` keeps `tools/`, `README.md`,
`node_modules/`, the Worker source and similar files off the public site.

## What's in the repo for this

| File | What it does |
| --- | --- |
| `wrangler.jsonc` | Worker name `bomb-maps`, static assets from the repo root, custom domain (commented out until DNS moves) |
| `.assetsignore` | Repo files that must not be published |
| `_headers` | Security headers. Caches CSS, JS and data for a day; `data/incident.json` is never cached |
| `404.html` | Proper not-found page (GitHub Pages used its own) |
| `worker/index.js` | `/api/corrections` (the "Suggest a correction" form, stored in D1) and `/api/health` |
| `migrations/0001_corrections.sql` | The corrections table |
| `package.json` | `npm run dev` (local server on :8787), `npm run deploy`, `npm test` (smoke test) |

## Cut-over steps (about 30 minutes, no downtime)

Current DNS: nameservers are at LiveDNS, and `bombmaps.co.uk` and `www` point at GitHub Pages.
There are no MX (email) records. The only TXT record is the Google Search Console
verification, which must carry over.

1. **Create the Worker first, on workers.dev.** Cloudflare dashboard → Workers & Pages →
   Create → *Import a repository* → `StewartPS/Bomb-Maps`. Build command: none. Deploy
   command: `npx wrangler deploy`. Check the site at
   `https://bomb-maps.stewartps.workers.dev`.
2. **Add the domain to Cloudflare.** Dashboard → *Add a domain* → `bombmaps.co.uk` → Free plan.
   Make sure the imported records include the `google-site-verification` TXT record.
3. **Switch nameservers.** At the registrar that holds the LiveDNS nameservers, replace
   `ns1–3.livedns.co.uk` with the two Cloudflare nameservers. Until this takes effect the site
   keeps serving from GitHub Pages, so nothing goes offline. It usually takes under an hour.
4. **Point the domain at the Worker.** Once Cloudflare shows the zone as *Active*:
   - Delete the four GitHub `A` records for `bombmaps.co.uk` and the `www` record.
   - Uncomment `routes` in `wrangler.jsonc` and push. That attaches `bombmaps.co.uk` to the
     Worker as a custom domain.
   - Add `www`: create a proxied `AAAA www → 100::` record, then add a Rules → Redirect
     Rule: hostname equals `www.bombmaps.co.uk` → 301 to
     `https://bombmaps.co.uk${http.request.uri.path}` (preserve the query string).
5. **Turn off GitHub Pages** (repo Settings → Pages → Unpublish) and delete `CNAME`.
6. **Analytics:** Workers & Pages → bomb-maps → Metrics shows requests. For visitor numbers
   without cookies, also enable *Web Analytics* for the domain (free, no banner needed).

## Optional: corrections stored on Cloudflare

At the moment the correction form opens a GitHub issue, which needs a GitHub account. To let
anyone send one:

```bash
npx wrangler d1 create bomb-maps
```

Paste the printed `database_id` into the commented `d1_databases` block in `wrangler.jsonc`,
uncomment it, then:

```bash
npx wrangler d1 migrations apply bomb-maps --remote
```

Set `CORRECTIONS_ENDPOINT = "/api/corrections"` in `js/app.js`, then release. To read
submissions:

```bash
npx wrangler d1 execute bomb-maps --remote --command "SELECT * FROM corrections WHERE status='new' ORDER BY created_at DESC"
```
