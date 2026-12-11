# Arlotech AI Administrator

The administrator provides a local dashboard for Gemini conversations, article drafts, approval, activity history, usage totals, site diagnostics, and rollback. It reads the existing Arlotech blog from `api/posts.json`. Approved drafts update that file, which the site's PHP blog API serves to visitors.

## Local setup

Use Node.js 22 or newer. From the repository root, run:

```powershell
npm ci --prefix ai-administrator
Copy-Item ai-administrator/.env.example ai-administrator/.env
```

Set a private `ADMIN_PASSWORD` of at least 12 characters in `ai-administrator/.env`. Set `GEMINI_API_KEY` and `GEMINI_MODEL` there to enable chat. Keep the key on the server. The example uses `gemini-3.5-flash-lite`, which was verified with the Arlotech project's key on December 11, 2026; model access can vary by project. Then run `npm run dev` from the repository root and open `http://127.0.0.1:3000`.

The dashboard loads without Gemini credentials so the administrator can review articles and saved proposals. Chat responds with a configuration message until both Gemini settings are present. Run `npm test` to check authentication, proposal approval, rollback, and blog data handling.

## Data and publishing

Conversation history, proposals, audit activity, and backups live in `ai-administrator/data/`. Keep this directory private and persistent. Approval writes the existing `api/posts.json` file after checking that the article has not changed since the proposal. The PHP blog API and Node service use the same `api/.posts.lock` to coordinate writes.

When the Node application is installed away from the website files, set absolute `SITE_ROOT`, `POSTS_FILE`, and `AI_DATA_DIR` paths. Run the Node process as a user that can read and write the blog file and private data directory. For a public listener, set `PUBLIC_BASE_URL` to the HTTPS URL and configure `HOST` for the hosting environment. The server binds to localhost by default.

The repository's cPanel FTPS workflow excludes the Node application and its private data. Deploy the Node service only after its runtime and HTTPS route have been configured on the host. The existing site deployment continues to serve the PHP blog API.

## Scope

This phase supports blog proposals and read-only questions about public website routes and metadata. Error Monitor and SEO & Performance inspect local HTML, metadata, image alt text, internal links, asset references, robots.txt, and sitemap.xml. Runtime errors and measured performance require a running browser or monitoring integration. Source-level visual editing needs the editable React project. The current repository contains compiled frontend assets.
