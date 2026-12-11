# Arlotech deployment and Google indexing

Production URL: `https://arlotech.com.ng/`. Prepared on 11 December 2026.

## Release

Run `npm ci`, `npm test`, then `npm run deploy:prepare` from this repository. On Windows use `npm.cmd`. `site-build/` is the release root. Upload its contents directly into cPanel `public_html/`, including both `.htaccess` files. Do not upload this repository or put a `site-build/` folder inside `public_html/`.

The existing GitHub workflow deploys on a push to `main` or a manual workflow run, after build and verification. A pull request runs verification only. This preparation does not push commits or deploy the public site.

Before replacing site files, make a private cPanel backup of `public_html/` and record the current release. Keep the backup outside the web root. The release preserves existing `api/config.php`, `api/posts.json`, `api/reviews-store.php`, `uploads/`, `.well-known/`, and the separate AI administrator. Never replace these with example/local data. The release excludes them and verifies this before packaging.

The new article `website-project-brief-checklist` exists in the local CMS data but this data is deliberately excluded from deployment. Publish it through the existing live `/admin` before requesting Google indexing for that article. Do not replace the live posts file wholesale. `deployment/website-project-brief-checklist.json` is an editorial reference for that single article, outside the upload ZIP.

Apache 2.4 with `mod_rewrite`, `mod_headers`, `mod_expires`, and `.htaccess` overrides is expected. Preserve HTTPS and use the non-www hostname. If TLS terminates at a reverse proxy, confirm that Apache reports HTTPS correctly before enabling the HTTP-to-HTTPS redirect. PHP execution and the existing private API configuration must remain enabled. Node/Vite is not required on the cPanel server.

## Indexing policy

| URL/type | Production behavior |
| --- | --- |
| Home, work, services, Meet Arlo, process, contact, journal, infrastructure, privacy, terms | Indexable; self-canonical URLs and sitemap entries |
| Published journal article | Indexable; canonical article URL and article schema |
| `/client-reviews` | Indexable public page containing all approved client reviews; home/about show at most three cards and link here |
| `/admin` | `noindex,nofollow` HTML and `X-Robots-Tag` header |
| `/legacy-admin.html` | Permanent redirect to `/admin` |
| `/reviews` submission form | `noindex,follow`; omitted from sitemap; still usable by clients |
| `/api/*` | `X-Robots-Tag: noindex, nofollow, nosnippet`; credentials/draft stores denied |
| `/seo-pages/*.html` direct URLs | Permanent redirects to their public canonical paths; internal rewrites still serve metadata |
| Missing ordinary route | HTTP 404, `noindex` header and error document |
| Source, tooling, dotfiles, backups, separate AI service directory | HTTP 403; directory listings disabled |
| Assets, public article images/uploads, favicon | Crawlable so Google can render public pages and use the favicon |
| Staging/preview hostname | `X-Robots-Tag: noindex, nofollow` via Apache hostname rule |

Admin and API URLs are intentionally not disallowed in `robots.txt`: Google must be allowed to read their `noindex` response. Robots rules are not access controls. Authentication and file-denial rules protect private data. Images and client JS must remain crawlable. The separate Node AI service also sets `noindex` on every response when its updated server is deployed separately.

New CMS articles need a static document, route mapping, and sitemap entry before their initial HTML metadata is complete. The frontend sets missing/unavailable articles to `noindex` after resolving them; unknown dynamic blog slugs use the SPA shell and may be treated as soft 404s by Google. Do not add drafts, unavailable articles, or fabricated dates to the sitemap.

## Favicon and logo

Footer source asset: `public/logos/arlotech-mark.png`, a transparent web copy derived from the supplied glossy black hexagonal logo. All PNG/ICO icons derive from this mark, on white for small-size contrast. `public/favicon.ico` contains 32, 48, and 96 pixel frames; PNGs include 32, 48, 96, 180 (Apple), and 192 pixel sizes. HTML links use stable root paths. The SVG fallback embeds the same logo; Safari's pinned-tab mask is a monochrome outline of the mark.

The footer now places the emblem beside the lower Arlotech wordmark, with no logo in the upper blue section. `public/logos/arlotech-mark-animated.svg` reveals the original artwork in a transparent 14-second loop: outer tracing, inner tracing, a reflection, then reverse tracing. Regenerate it with `node scripts/generate-logo-animation.mjs`. Visitors who request reduced motion receive the static PNG. This website asset is animated SVG; WebM, animated WebP and GIF exports have not been produced.

To regenerate on Windows after replacing the logo asset: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/generate-favicons.ps1`. This affects that process only. Keep favicon URLs stable; browser/Google caches may take time to refresh.

## Checks after upload

Social previews use the versioned `public/logos/arlotech-social-20261211.png` card (1200 × 630), matching the current ocean-blue site and supplied black logo. Editable artwork lives in `scripts/social-preview.html`; its PNG is rendered with Chrome. `src/data/social.js` is the shared metadata configuration. Run `node scripts/update-social-metadata.mjs` after changing it to update direct-entry HTML. Founder metadata regeneration also runs that update. Keep the versioned URL when the artwork is unchanged; use a new filename for future revisions because social platforms cache images by URL. LinkedIn Post Inspector and Meta Sharing Debugger can refresh page-level caches for newly shared links. Existing posts may retain old previews.

Run `npm run deploy:verify-live` from a network-enabled shell. It makes read-only requests to production and fails if favicon URLs return HTML, public pages are accidentally noindexed, private endpoints are exposed, excluded pages lack headers, direct metadata URLs fail to redirect, or missing pages return HTTP 200.

This machine has no PHP or Apache runtime. Node tests and the build can run locally; PHP API contract tests are skipped locally and required in CI. Apache rewrite/header behavior needs the live verification after upload. If the homepage returns 500, check cPanel's Apache error log and allowed `.htaccess` directives; restore the private backup if necessary.

## Google Search Console

1. Use the verified domain property for `arlotech.com.ng`, or verify ownership using Google's supplied DNS TXT record/HTML file. Keep verification material outside this public source repository; existing `.well-known` data is preserved.
2. After deployment and live verification, submit `https://arlotech.com.ng/sitemap.xml` in **Sitemaps**. It contains 18 public canonical URLs, excluding the administrator and review form.
3. Inspect the homepage and important service/work/about URLs using **URL Inspection → Test live URL**. Confirm indexing is allowed and canonical URLs match; then request indexing. Inspect the new article only after it is published in the live CMS.
4. Inspect `/admin` and `/reviews` to confirm Google sees `noindex`. Re-crawling is needed for an already indexed page to be removed. If an unwanted URL is already in search and urgent removal is needed, use Search Console's temporary Removals tool alongside these permanent controls.
5. Review Page indexing, HTTPS, and sitemap processing reports after Google revisits the site. Sitemap submission and valid favicons do not guarantee indexing or immediate favicon changes.

No Search Console verification token or connected Search Console session was available during preparation, so no sitemap was submitted and no indexing/removal request was sent.

References: [Google noindex rules](https://developers.google.com/search/docs/crawling-indexing/block-indexing), [favicon guidelines](https://developers.google.com/search/docs/appearance/favicon-in-search), [sitemap submission](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).

## Founder name and review discovery

`/about` identifies Christopher Segun, known as Arlo, in its visible heading, title, description and portrait. `src/data/identity.js` links his Person entity, personal LinkedIn profile and Arlotech founder relationship. The about page adds ProfilePage markup; public routes share stable entity IDs, and SPA navigation updates the graph. Regenerate direct-entry identity metadata with `node scripts/generate-identity-metadata.mjs` after changing this shared data. Article authors identify Christopher as a Person when appropriate.

After deployment, inspect `/about` in Google Search Console and request indexing. The same name and website link should be kept consistent on the owner's public profiles. These changes help Google understand the site; ranking for a name, AI Overviews and the appearance of search results remain Google's decision.

The public reviews page uses the existing approved-review API and has loading, retry and empty states. Review submission remains at `/reviews` with `noindex`. No sample reviews or self-serving aggregate-rating markup are added.
