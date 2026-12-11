import assert from 'node:assert/strict';
import { readFile, access, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { assertBundleSafe } from './prepare-site-build.mjs';
import { socialPreview } from '../src/data/social.js';

const output = resolve('site-build');
await assertBundleSafe(output);
const preview = await readFile(join(output, new URL(socialPreview.url).pathname));
assert.equal(preview.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
assert.equal(preview.readUInt32BE(16), socialPreview.width);
assert.equal(preview.readUInt32BE(20), socialPreview.height);
const sitemap = await readFile(join(output, 'sitemap.xml'), 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
assert.ok(urls.length > 0);
assert.equal(new Set(urls).size, urls.length);
for (const url of urls) {
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://arlotech.com.ng');
  assert.doesNotMatch(parsed.pathname, /^\/(?:admin|reviews|api|seo-pages)(?:\/|$)/);
  const file = parsed.pathname === '/' ? 'index.html' : `seo-pages${parsed.pathname}.html`;
  const html = await readFile(join(output, file), 'utf8');
  assert.ok(html.includes(`<link rel="canonical" href="${url}"`), file);
  assert.match(html, /<meta name="robots" content="index,follow"/);
  assert.doesNotMatch(html, /src="\/src\//);
  assert.ok(html.includes('href="/logos/favicon-96x96.png"'), file);
  assert.ok(!html.includes('https://arlotech.com.ng/logos/og-image.png'), `Outdated social artwork in ${file}`);
  if (parsed.pathname === '/') {
    assert.ok(html.includes(`<meta property="og:image" content="${socialPreview.url}"`));
    assert.ok(html.includes('<meta property="og:image:width" content="1200"'));
    assert.ok(html.includes('<meta property="og:image:height" content="630"'));
  }
  for (const match of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) JSON.parse(match[1]);
}
for (const path of ['seo-pages/admin.html','legacy-admin.html','seo-pages/reviews.html','seo-pages/not-found.html']) {
  assert.match(await readFile(join(output, path), 'utf8'), /<meta name="robots" content="noindex,/);
}
for (const file of ['favicon.ico','logos/favicon.svg','logos/favicon-48x48.png','logos/favicon-96x96.png','logos/apple-touch-icon.png','logos/arlotech-mark.png','logos/arlotech-mark-animated.svg']) await access(join(output,file));
assert.equal((await readFile(join(output,'favicon.ico'))).readUInt16LE(2), 1);
for (const entry of await readdir(output)) {
  assert.doesNotMatch(entry, /^(?:\.git|\.env|src|scripts|tests|node_modules|package(?:-lock)?\.json|.*\.(?:zip|log|sql))$/i);
}
const apache = await readFile(join(output,'.htaccess'), 'utf8');
assert.match(apache, /X-Robots-Tag/);
assert.match(apache, /ErrorDocument 404 \/seo-pages\/not-found.html/);
console.log(`Release verified: ${urls.length} canonical public URLs; admin, review form, APIs and errors excluded; favicon assets present; server data excluded.`);
