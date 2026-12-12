import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const phpReady = spawnSync('php', ['-v'], { encoding: 'utf8' }).status === 0;
function render(root, mode, uri, slug) {
  const data = JSON.stringify({ mode, ...(slug ? { slug } : {}) }).replaceAll("'", "\\'");
  const args = "$_GET=json_decode('" + data + "',true); $_SERVER['REQUEST_URI']='" + uri
    + "'; require '" + join(root, 'seo-router.php') + "';";
  const result = spawnSync('php', ['-d', 'display_errors=1', '-r', args], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.doesNotMatch(result.stdout, /Warning:|Fatal error:|Parse error:/);
  return result.stdout;
}

test('SEO sitemap and initial article HTML reflect only published CMS posts', { skip: !phpReady }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'arlotech-seo-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'api'), { recursive: true });
  await mkdir(join(root, 'seo-pages/blog'), { recursive: true });
  await cp(resolve('seo-router.php'), join(root, 'seo-router.php'));
  await writeFile(join(root, 'sitemap.xml'), '<?xml version="1.0"?><urlset><url><loc>https://arlotech.com.ng/</loc><lastmod>2026-12-11</lastmod></url><url><loc>https://arlotech.com.ng/blog/draft-post</loc><lastmod>2026-12-11</lastmod></url></urlset>');
  const template = '<!doctype html><html><head><title>Home | Arlotech</title><meta name="description" content="Home"><meta property="og:type" content="website"><meta property="og:title" content="Home"><meta property="og:description" content="Home"><meta property="og:url" content="https://arlotech.com.ng/"><meta property="og:image" content="https://arlotech.com.ng/logos/arlotech-social-20261211.png"><link rel="canonical" href="https://arlotech.com.ng/"></head><body><div id="root"></div><noscript><p>Starter</p></noscript></body></html>';
  await writeFile(join(root, 'index.html'), template);
  await writeFile(join(root, 'seo-pages/blog.html'), template);
  const staticArticle = template
    .replace('<title>Home | Arlotech</title>', '<title>Restored public article | Arlotech</title>')
    .replace('href="https://arlotech.com.ng/"', 'href="https://arlotech.com.ng/blog/restored-public-article"')
    .replace('https://arlotech.com.ng/', 'https://arlotech.com.ng/blog/restored-public-article')
    .replace('Home', 'Restored article')
    .replace('<div id="root"></div>', '<div id="root"><main><h1>Restored public article</h1><p>Public static content.</p></main></div>');
  await writeFile(join(root, 'seo-pages/blog/restored-public-article.html'), staticArticle);
  await writeFile(join(root, 'api/posts.json'), JSON.stringify([
    { slug: 'fresh-post', title: 'Fresh & Useful', status: 'published', date: 'December 11, 2026', updated_at: '2026-12-12T09:00:00Z', excerpt: 'Read this & learn', author: 'Christopher Segun', category: 'SEO', content: '<h2>Useful steps</h2><p>A practical plan.</p><script>alert(1)</script>' },
    { slug: 'draft-post', title: 'Private draft', status: 'draft', content: '<p>Confidential</p>' },
    { slug: 'another-post', title: 'Another published post', content: ['Legacy publication'] },
  ]));
  const sitemap = render(root, 'sitemap', '/sitemap.xml');
  assert.match(sitemap, /<loc>https:\/\/arlotech\.com\.ng\/blog\/fresh-post<\/loc><lastmod>2026-12-12<\/lastmod>/);
  assert.match(sitemap, /blog\/another-post/);
  assert.match(sitemap, /blog\/restored-public-article/);
  assert.doesNotMatch(sitemap, /draft-post|Private draft|Confidential/);
  const index = render(root, 'index', '/blog');
  assert.match(index, /href="\/blog\/fresh-post"/);
  assert.match(index, /href="\/blog\/another-post"/);
  assert.doesNotMatch(index, /Private draft/);
  const article = render(root, 'article', '/blog/fresh-post', 'fresh-post');
  assert.match(article, /<title>Fresh &amp; Useful \| Arlotech<\/title>/);
  assert.match(article, /rel="canonical" href="https:\/\/arlotech.com.ng\/blog\/fresh-post"/);
  assert.match(article, /"@type":"BlogPosting"/);
  assert.match(article, /"dateModified":"2026-12-12"/);
  assert.match(article, /<h1>Fresh &amp; Useful<\/h1>/);
  assert.match(article, /href="\/blog\/another-post"/);
  assert.doesNotMatch(article, /<script>alert\(1\)<\/script>/);
  const draft = render(root, 'article', '/blog/draft-post', 'draft-post');
  assert.match(draft, /Article not found/);
  assert.doesNotMatch(draft, /Private draft|Confidential/);
  const restored = render(root, 'article', '/blog/restored-public-article', 'restored-public-article');
  assert.ok(restored.includes('<title>Restored public article | Arlotech</title>'));
  assert.match(restored, /Public static content/);
});
