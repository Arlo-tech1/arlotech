import test from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertBundleSafe, prepareSiteBuild } from './prepare-site-build.mjs';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function put(root, path, content = path) {
  const file = join(root, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
}

async function missing(path) {
  await assert.rejects(access(path), error => error.code === 'ENOENT');
}

test('packaging preserves new assets and compiled routes while leaving server data untouched', async t => {
  const root = await mkdtemp(join(tmpdir(), 'arlotech-package-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const output = join(root, 'site-build');
  const sourceFiles = [
    '.htaccess', 'robots.txt', 'sitemap.xml', 'seo-router.php', 'legacy-admin.html',
    'api/.htaccess', 'api/auth.php', 'api/posts.php', 'api/reviews.php', 'api/upload.php',
    'api/config.php', 'api/config.example.php', 'api/posts.json', 'api/reviews-store.php',
    'uploads/live-image.png', '.well-known/acme-challenge/token', 'ai-administrator/server.js',
    'logos/favicon.svg', 'logos/old-compatible-icon.png', 'logos/christopher.jpg',
    'logos/grandtech.jpg', 'logos/maya.jpg', 'previews/sybphotographers.png',
    'assets/hero-team.jpg', 'assets/legacy-admin.js', 'assets/current-app.js',
    'seo-pages/privacy.html', 'seo-pages/terms.html',
    'node_modules/@fontsource-variable/bricolage-grotesque/LICENSE',
  ];
  for (const file of sourceFiles) await put(root, file, `source:${file}`);
  await put(output, 'logos/favicon.svg', 'new-favicon');
  await put(output, 'assets/current-app.js', 'new-compiled-app');
  await put(output, 'previews/hof.webp', 'new-project-preview');
  await put(output, 'previews/sybphotographers.webp', 'removed-from-public');
  await put(output, 'seo-pages/privacy.html', 'compiled-privacy');
  await put(output, 'seo-pages/terms.html', 'compiled-terms');
  await put(output, 'seo-pages/admin.html', 'compiled-admin');

  await prepareSiteBuild({ root, output });

  assert.equal(await readFile(join(output, 'logos/favicon.svg'), 'utf8'), 'new-favicon');
  assert.equal(await readFile(join(output, 'assets/current-app.js'), 'utf8'), 'new-compiled-app');
  assert.equal(await readFile(join(output, 'previews/hof.webp'), 'utf8'), 'new-project-preview');
  for (const route of ['privacy', 'terms', 'admin']) {
    assert.equal(await readFile(join(output, `seo-pages/${route}.html`), 'utf8'), `compiled-${route}`);
  }
  for (const file of ['api/.htaccess', 'api/auth.php', 'api/posts.php', 'api/reviews.php', 'api/upload.php', 'assets/legacy-admin.js', 'logos/old-compatible-icon.png', 'legacy-admin.html', 'seo-router.php']) {
    assert.equal(await readFile(join(output, file), 'utf8'), `source:${file}`);
  }
  for (const file of ['api/config.php', 'api/config.example.php', 'api/posts.json', 'api/reviews-store.php', 'uploads', '.well-known', 'ai-administrator', 'logos/christopher.jpg', 'logos/grandtech.jpg', 'logos/maya.jpg', 'assets/hero-team.jpg', 'previews/sybphotographers.png', 'previews/sybphotographers.webp']) {
    await missing(join(output, file));
  }
  for (const file of ['api/config.php', 'api/posts.json', 'api/reviews-store.php', 'uploads/live-image.png']) {
    assert.equal(await readFile(join(root, file), 'utf8'), `source:${file}`);
  }
  await access(join(output, 'fonts/Bricolage-Grotesque-OFL.txt'));
});

test('packaging refuses server-owned paths already copied into the output', async t => {
  const root = await mkdtemp(join(tmpdir(), 'arlotech-package-guard-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const path of ['api/config.php', 'api/config.example.php', 'api/posts.json', 'api/reviews-store.php', 'uploads', '.well-known', 'ai-administrator']) {
    const output = join(root, path.replaceAll('/', '-'));
    await put(output, path, 'must-not-publish');
    await assert.rejects(assertBundleSafe(output), error => error.message.includes(`server-owned path: ${path}`));
    await assert.rejects(prepareSiteBuild({ root, output }), error => error.message.includes(`server-owned path: ${path}`));
    assert.equal(await readFile(join(output, path), 'utf8'), 'must-not-publish');
  }
});

test('all public route documents are production-indexable and use the modern entry point', async () => {
  const sitemap = await readFile(join(repository, 'sitemap.xml'), 'utf8');
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  assert.equal(urls.length, 18);
  assert.equal(new Set(urls).size, urls.length);
  assert.ok(!urls.some(url => /\/(?:admin|reviews|api|seo-pages)(?:\/|$)/.test(new URL(url).pathname)));
  const required = ['/', '/work', '/services', '/about', '/client-reviews', '/process', '/contact', '/blog', '/infrastructure', '/privacy', '/terms', '/blog/website-project-brief-checklist'];
  for (const path of required) assert.ok(urls.includes(`https://arlotech.com.ng${path}`));

  for (const url of urls) {
    const path = new URL(url).pathname;
    const file = path === '/' ? 'index.html' : `seo-pages${path}.html`;
    const html = await readFile(join(repository, file), 'utf8');
    assert.ok(html.includes(`<link rel="canonical" href="${url}"`), file);
    assert.ok(html.includes('<meta name="robots" content="index,follow"'), file);
    assert.ok(html.includes('<script type="module" src="/src/main.jsx"'), file);
    assert.ok(html.includes(`<meta property="og:url" content="${url}"`), file);
    assert.match(html, /<meta name="description" content="[^"]+"/, file);
    assert.match(html, /<h1>[^<]+<\/h1>/, file);
    assert.doesNotMatch(html, /noindex|independent|one[- ]person|small by choice|sybphotographers|style-GNi_4ae0/i, file);
    for (const match of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
      const schema = JSON.parse(match[1]);
      assert.equal(schema['@context'], 'https://schema.org');
    }
    if (path.startsWith('/blog/')) {
      const match = html.match(/<script type="application\/ld\+json" id="article-schema">([\s\S]*?)<\/script>/);
      assert.ok(match, file);
      const article = JSON.parse(match[1]);
      assert.equal(article['@type'], 'BlogPosting');
      assert.equal(article.mainEntityOfPage, url);
      await access(join(repository, 'public', new URL(article.image).pathname));
    }
  }
});

test('/admin uses the source CMS and stays out of search indexing', async () => {
  const html = await readFile(join(repository, 'seo-pages/admin.html'), 'utf8');
  const htaccess = await readFile(join(repository, '.htaccess'), 'utf8');
  assert.ok(html.includes('<meta name="robots" content="noindex,nofollow"'));
  assert.ok(html.includes('<script type="module" src="/src/main.jsx"'));
  assert.ok(htaccess.includes('RewriteRule ^admin/?$ /seo-pages/admin.html [L]'));
  assert.doesNotMatch(htaccess, /RewriteRule \^admin.*legacy-admin/);
});

test('/reviews has a direct-entry public document for cPanel and local preview', async () => {
  const html = await readFile(join(repository, 'seo-pages/reviews.html'), 'utf8');
  const htaccess = await readFile(join(repository, '.htaccess'), 'utf8');
  const vite = await readFile(join(repository, 'vite.config.js'), 'utf8');
  assert.ok(html.includes('<title>Share a Review | Arlotech</title>'));
  assert.ok(html.includes('New submissions are checked before appearing on the website.'));
  assert.ok(html.includes('<meta name="robots" content="noindex,follow"'));
  assert.ok(htaccess.includes('RewriteRule ^reviews/?$ /seo-pages/reviews.html [L]'));
  assert.ok(vite.includes("['reviews', 'seo-pages/reviews.html']"));
  assert.ok(vite.includes("['/reviews', '/seo-pages/reviews.html']"));
});
