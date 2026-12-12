# Arlotech website

This repository contains the editable Arlotech website, the cPanel PHP API, and the separate AI Administrator service.

## Website development

The public website and content manager source live in `src/`. Route-specific titles, descriptions, canonicals and structured data live in `index.html` and `seo-pages/`. Project data lives in `src/content.js`; the journal's starter articles live in `src/data/blog.js`. Published PHP CMS content is authoritative in production; the starter articles are a development-only fallback when PHP is unavailable.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite to preview the site. The website uses the self-hosted Bricolage Grotesque variable font throughout, with the established ocean, ink and paper palette. Vite serves the modern website at `/`, `/work`, `/services`, `/about`, `/process`, `/contact`, `/blog`, `/blog/:slug`, `/privacy`, `/terms`, `/reviews` and `/infrastructure`.

`/admin` opens the editable-source content manager, using the existing PHP authentication, articles, reviews and image-upload endpoints. It is excluded from search indexing. The separate AI Administrator service is unchanged and can be run with `npm run dev:admin`.

PHP is not executed by Vite. For local CMS testing, run a separate PHP development fixture with its own private configuration and disposable content, then point Vite to it:

```sh
ARLOTECH_API_PROXY=http://127.0.0.1:8081 npm run dev
```

The proxy is optional and applies only to development. Production requests use the website's own `/api/` endpoints and the existing cPanel credentials.

## Building and deployment

Use [DEPLOYMENT.md](DEPLOYMENT.md) for the current release, favicon, private-path restrictions and Search Console steps. Run `npm run deploy:prepare` to build and verify a cPanel release, then `npm run deploy:verify-live` after uploading it. The review submission form is usable but excluded from search; the public content pages and published articles remain indexable.

```sh
node --test scripts/prepare-site-build.test.mjs
npm run build
npm run preview
```

The build creates the cPanel upload bundle in `site-build/`. Vite compiles every public route document, the six starter article documents, the legal pages and the admin document. It copies new assets from `public/`; the packaging script then adds compatible legacy assets without overwriting newer files. `legacy-admin.html` and its compiled chunks remain available for old direct links, but the `/admin` route uses the new source application.

Public route documents contain production canonicals, descriptions, social metadata and an indexable robots policy. The six starter articles also include article structured data and readable fallbacks. Apache rules in `.htaccess` serve these documents for direct visits; Vite provides the same routes in development and preview.

On cPanel, new posts published through the CMS automatically appear in the dynamic `/sitemap.xml`, the server-rendered `/blog` list and SEO-ready `/blog/:slug` HTML. The PHP `seo-router.php` reads the server-owned `api/posts.json` without touching it. It excludes drafts and unpublished posts, serves article titles/descriptions/canonicals/BlogPosting JSON-LD in the initial response and includes readable article text and related links. A published post requires **no code change or deployment** for discovery. `updated_at` is written when publishing or editing CMS posts and used for `lastmod`; legacy post dates remain supported. Google makes the final indexing decision. Legacy static article documents remain in the build, but production resolves article visibility from the live CMS: removed and draft posts return 404 rather than resurfacing as stale pages. Development/Vite preview does not execute PHP and retains the static route fixtures. The production SEO router requires PHP with DOM and Apache `mod_rewrite`.

The existing GitHub Actions workflow builds and verifies the bundle before publishing the `cpanel-release` branch and deploying to cPanel. Pull requests run verification only; a push to `main` also deploys the site. The deployment extracts the release over the existing site and only removes the explicitly listed obsolete assets.

## Server-only configuration

`api/config.php` contains the live admin password and stays on the server. It is intentionally excluded from Git. Use `api/config.example.php` as a template when preparing another server, and set a strong private password there.

`api/posts.json`, `api/reviews-store.php` and `uploads/` contain live site data. Automated deployment preserves them when syncing site files. The build and deployment checks reject any release containing these paths, either API configuration file, `.well-known/` or `ai-administrator/`. Do not place server credentials or mutable content inside `public/`.

The packaging tests exercise these exclusions and verify that fresh assets and compiled legal/admin documents survive packaging. They also check public canonicals and indexing, article metadata, the sitemap and the modern `/admin` rewrite.

## Reviews and browser preferences

Clients submit reviews at `/reviews`; the public PHP endpoint always places them in the pending queue. The content manager at `/admin` can approve or reject them, and only approved records appear on `/about`. The review form also has direct links from About and the footer.

The privacy notice uses a versioned browser-local preference and can be reopened through **Cookie settings** in the footer. No analytics or advertising scripts are included. The admin password remains in memory and is never written to browser storage.
