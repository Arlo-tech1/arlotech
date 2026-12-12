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
// Audit every current sitemap URL, not just a sample. No production writes.
const discovered = xml.split('<loc>').slice(1).map(part => part.split('</loc>')[0]).filter(url => url.startsWith(base + '/'));
assert.ok(discovered.length >= 10, 'Expected current production sitemap URLs');
const failures = [];
for (const url of discovered) {
  const pathname = new URL(url).pathname;
  try {
    const response = await get(pathname);
    const markup = await response.text();
    const canonical = markup.match(/<link rel="canonical" href="([^"]+)"/)?.[1] || '';
    const robots = markup.match(/<meta name="robots" content="([^"]+)"/)?.[1] || '';
    const result = { pathname, status: response.status, canonical, robots, contentType: response.headers.get('content-type') };
    console.log('SITE_AUDIT ' + JSON.stringify(result));
    if (response.status !== 200 || canonical !== url || /noindex/i.test(robots) || /noindex/i.test(response.headers.get('x-robots-tag') || '')) failures.push(result);
    if (pathname.startsWith('/blog/') && !markup.includes('"@type":"BlogPosting"') && !/"@type"\\s*:\\s*"BlogPosting"/.test(markup)) failures.push({ ...result, issue: 'Missing BlogPosting schema' });
  } catch (error) { failures.push({ pathname, error: String(error) }); }
}
for (const pathname of ['/', '/about', '/process', '/blog']) {
  const url = 'https://www.arlotech.com.ng' + pathname;
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
  const location = response.headers.get('location') || '';
  console.log('WWW_REDIRECT ' + JSON.stringify({ pathname, status: response.status, location }));
  if (![301, 308].includes(response.status) || location !== base + pathname) failures.push({ url, status: response.status, location, issue: 'Incorrect www canonical redirect' });
}
assert.equal(failures.length, 0, 'Live SEO audit failures: ' + JSON.stringify(failures));
console.log('SITE_AUDIT_TOTAL ' + discovered.length);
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
