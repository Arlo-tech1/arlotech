import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const read = p => readFile(resolve(root, p), 'utf8');

test('noindex pages remain crawlable so crawlers can read their exclusion', async () => {
  const robots = await read('robots.txt');
  const denied = [...robots.matchAll(/^Disallow:\s*(\S+)/gm)].map(m => m[1]);
  for (const url of ['/admin','/admin/','/legacy-admin.html','/reviews','/api/posts.php']) {
    assert.ok(!denied.some(prefix => url.startsWith(prefix)), url);
  }
  assert.match(robots, /^Sitemap: https:\/\/arlotech\.com\.ng\/sitemap\.xml$/m);
  for (const path of ['seo-pages/admin.html','legacy-admin.html','seo-pages/not-found.html']) {
    assert.match(await read(path), /<meta name="robots" content="noindex,\s*nofollow"/);
  }
});

test('Apache excludes private/source paths, canonicalises metadata documents, and returns real missing-page errors', async () => {
  const apache = await read('.htaccess');
  assert.match(apache, /Options -Indexes -MultiViews/);
  assert.match(apache, /X-Robots-Tag "noindex, nofollow, nosnippet"/);
  assert.match(apache, /req\('Host'\) !~/);
  assert.match(apache, /RewriteRule \^\(\?:src\|scripts\|tests\|node_modules\|site-build\|ai-administrator\)/);
  assert.match(apache, /THE_REQUEST.*seo-pages/);
  assert.match(apache, /ErrorDocument 404 \/seo-pages\/not-found.html/);
  assert.match(apache, /RewriteRule \. - \[R=404,L\]/);
  assert.match(await read('api/.htaccess'), /config\(\?:\\.example\)\?\\.php/);
});

test('PHP endpoints and the separate administrator prevent indexing independently of Apache', async () => {
  for (const path of ['api/auth.php','api/posts.php','api/reviews.php','api/upload.php']) {
    assert.match(await read(path), /^<\?php\s+header\('X-Robots-Tag: noindex, nofollow, nosnippet'\);/);
  }
  assert.match(await read('ai-administrator/server.mjs'), /setHeader\('X-Robots-Tag', 'noindex, nofollow, nosnippet'\)/);
});

test('favicon assets are genuine images at the declared sizes and ICO contains multiple sizes', async () => {
  for (const size of [32,48,96,192]) {
    const data = await readFile(resolve(root, `public/logos/favicon-${size}x${size}.png`));
    assert.equal(data.subarray(0,8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(data.readUInt32BE(16), size);
    assert.equal(data.readUInt32BE(20), size);
  }
  const ico = await readFile(resolve(root, 'public/favicon.ico'));
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 3);
  assert.deepEqual([ico[6],ico[22],ico[38]], [32,48,96]);
  assert.match(await read('index.html'), /sizes="96x96" href="\/logos\/favicon-96x96.png"/);
});
