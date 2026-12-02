# Arlotech website

This repository contains the editable Arlotech website, the cPanel PHP API, and the separate AI Administrator service.

## Website development

The public website source lives in `src/`; route-specific titles, descriptions, canonicals, and structured data live in `index.html` and `seo-pages/`. Portfolio and journal starter content lives in `src/content.js`.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite to preview the site. `npm run build` creates the static cPanel upload bundle in `site-build/`. The public headings use the self-hosted Bricolage Grotesque variable font; body text and forms use Inter.

`/admin` still serves the existing CMS while its source is being replaced. Run the separate administrator app with `npm run dev:admin`.

## Server-only configuration

`api/config.php` contains the live admin password and stays on the server. It is intentionally excluded from Git. Use `api/config.example.php` as a template when preparing another server, and set a strong private password there.

`api/posts.json`, `api/reviews-store.php`, and `uploads/` contain live site data. Automated deployment must preserve them when syncing site files.
