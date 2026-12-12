import assert from 'node:assert/strict';
const base = (process.env.SITE_URL || 'https://arlotech.com.ng').replace(/\/$/, '');
const get = path => fetch(base + path, { redirect:'manual', signal:AbortSignal.timeout(15000) });
const home = await get('/');
assert.equal(home.status, 200, 'Homepage must return 200');
assert.doesNotMatch(home.headers.get('x-robots-tag') || '', /noindex/i, 'Production homepage must be indexable');
const html = await home.text();
assert.match(html, /<meta name="robots" content="index,follow"/);
assert.ok(html.includes('href="/logos/favicon-96x96.png"'));
for (const path of ['/favicon.ico','/logos/favicon-96x96.png']) {
 const response = await get(path);
 assert.equal(response.status, 200, path);
 assert.match(response.headers.get('content-type') || '', /image\//, `${path} must return image bytes, not the SPA HTML`);
}
for (const path of ['/admin','/reviews','/api/posts.php']) {
 const response = await get(path);
 assert.equal(response.status, 200, path);
 assert.match(response.headers.get('x-robots-tag') || '', /noindex/i, path);
}
for (const path of ['/api/config.php','/api/posts.json','/.git/config','/src/main.jsx']) {
 const response = await get(path);
 assert.ok([403,404].includes(response.status), `${path} must be inaccessible (received ${response.status})`);
}
const missing = await get('/__missing_indexing_check__');
assert.equal(missing.status, 404);
assert.match(missing.headers.get('x-robots-tag') || '', /noindex/i);
for (const path of ['/index.html','/seo-pages/about.html','/legacy-admin.html']) {
 assert.equal((await get(path)).status, 301, path);
}
const sitemap = await get('/sitemap.xml');
assert.equal(sitemap.status, 200);
const xml = await sitemap.text();
assert.doesNotMatch(xml, /<loc>[^<]*\/(?:admin|reviews|api|seo-pages)(?:[\/<])/);
assert.match(await (await get('/robots.txt')).text(), /Sitemap: https:\/\/arlotech\.com\.ng\/sitemap\.xml/);
// SEO publication checks: sitemap entries must resolve to actual indexable HTML.
const discovered = [...xml.matchAll(/<loc>(https:\/\/arlotech\.com\.ng\/blog\/[^<]+)<\/loc>/g)].map(match => match[1]);
for (const articleUrl of discovered.slice(0, 3)) {
  const pathname = new URL(articleUrl).pathname;
  const page = await get(pathname);
  assert.equal(page.status, 200, pathname + ' must return 200');
  const markup = await page.text();
  assert.match(markup, /<meta name="robots" content="index,follow"/);
  assert.ok(markup.includes('rel="canonical" href="' + articleUrl + '"'), 'Article canonical must match sitemap');
  assert.match(markup, /"@type":"BlogPosting"|\\"@type\\":\\"BlogPosting\\"|\s*"@type"\s*:\s*"BlogPosting"/);
}
const restoredArticleUrl = base + '/blog/mistakes-to-avoid-launching-online-store';
assert.ok(xml.includes('<loc>' + restoredArticleUrl + '</loc>'), 'The restored December article must be listed in the sitemap');
const restoredArticle = await get('/blog/mistakes-to-avoid-launching-online-store');
assert.equal(restoredArticle.status, 200, 'The December 11 article must resolve');
const restoredMarkup = await restoredArticle.text();
assert.ok(restoredMarkup.includes('rel="canonical" href="' + restoredArticleUrl + '"'));
assert.match(restoredMarkup, /Common Mistakes to Avoid When Launching an Online Store/);
const blogIndex = await get('/blog');
assert.equal(blogIndex.status, 200);
assert.match(await blogIndex.text(), /href="\/blog\//);
console.log('Live indexing checks passed: public homepage, favicons, canonical redirects, noindex pages, blocked private files and real 404 responses.');
