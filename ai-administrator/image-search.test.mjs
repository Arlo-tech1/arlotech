import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizePexelsPhoto, normalizePixabayPhoto, searchWebImages, verifyWebImage, persistPixabayImage } from './image-search.mjs';
import { mkdtemp, readFile, rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const pexels = {
  id: 12345, width: 1800, height: 1200,
  url: 'https://www.pexels.com/photo/modern-mobile-workspace-12345/',
  alt: 'Designer working on a smartphone', photographer: 'Test photographer',
  src: {
    large2x: 'https://images.pexels.com/photos/12345/pexels-photo-12345.jpeg',
    medium: 'https://images.pexels.com/photos/12345/pexels-photo-12345.jpeg?auto=compress'
  }
};
const pixabay = {
  id: 98765, type: 'photo', imageWidth: 1920, imageHeight: 1080,
  pageURL: 'https://pixabay.com/photos/office-smartphone-98765/',
  largeImageURL: 'https://pixabay.com/get/gabc_1920.jpg',
  webformatURL: 'https://cdn.pixabay.com/photo/2024/12/12/office.jpg',
  user: 'Sample creator', tags: 'smartphone, responsive website, office'
};
test('Pexels and Pixabay normalize real landscape photography with attribution', () => {
  const a = normalizePexelsPhoto(pexels);
  const b = normalizePixabayPhoto(pixabay);
  assert.equal(a.fileTitle, 'Pexels:12345');
  assert.equal(a.provider, 'Pexels');
  assert.equal(a.licenseUrl, 'https://www.pexels.com/license/');
  assert.equal(b.fileTitle, 'Pixabay:98765');
  assert.equal(b.provider, 'Pixabay');
  assert.equal(b.license, 'Pixabay Content License');
});
test('rejects invalid media URLs, non-photographs and portrait-sized candidates', () => {
  assert.equal(normalizePexelsPhoto({ ...pexels, src: { ...pexels.src, large2x: 'https://evil.example/image.jpg' } }), null);
  assert.equal(normalizePixabayPhoto({ ...pixabay, type: 'illustration' }), null);
  assert.equal(normalizePixabayPhoto({ ...pixabay, largeImageURL: 'https://evil.example/photo.jpg' }), null);
  assert.equal(normalizePixabayPhoto({ ...pixabay, imageWidth: 600 }), null);
});
test('search sends user edited keywords to both stock providers, and requires a key', async () => {
  const urls = [];
  const fetchImpl = async (value, options) => {
    const url = new URL(value);
    urls.push(url);
    assert.equal(options.headers.Accept, 'application/json');
    if (url.hostname === 'api.pexels.com') return { ok: true, async json() { return { photos: [pexels] }; } };
    if (url.hostname === 'pixabay.com') return { ok: true, async json() { return { hits: [pixabay] }; } };
    throw new Error('Unexpected photo source');
  };
  await assert.rejects(searchWebImages('x', { fetchImpl, pexelsApiKey: 'x', pixabayApiKey: 'y' }), error => error.status === 400);
  await assert.rejects(searchWebImages('smartphone office', { fetchImpl, pexelsApiKey: '', pixabayApiKey: '' }), error => error.status === 503);
  const results = await searchWebImages('smartphone responsive website', {
    fetchImpl, pexelsApiKey: 'pexels-test', pixabayApiKey: 'pixabay-test'
  });
  assert.equal(results.length, 2);
  assert.deepEqual(results.map(x => x.provider).sort(), ['Pexels', 'Pixabay']);
  assert.ok(urls.some(url => url.hostname === 'api.pexels.com' && url.searchParams.get('query') === 'smartphone responsive website'));
  assert.ok(urls.some(url => url.hostname === 'pixabay.com' && url.searchParams.get('q') === 'smartphone responsive website'));
});
test('selection verifies the provider and identifier against server-side stock API results', async () => {
  const fetchImpl = async value => {
    const url = new URL(value);
    if (url.hostname === 'api.pexels.com') return { ok: true, async json() { return pexels; } };
    if (url.hostname === 'pixabay.com') return { ok: true, async json() { return { hits: [pixabay] }; } };
    throw new Error('Unexpected photo host');
  };
  const a = await verifyWebImage('Pexels:12345', { fetchImpl, pexelsApiKey: 'key', pixabayApiKey: '' });
  const b = await verifyWebImage('Pixabay:98765', { fetchImpl, pexelsApiKey: '', pixabayApiKey: 'key' });
  assert.equal(a.fileTitle, 'Pexels:12345');
  assert.equal(b.fileTitle, 'Pixabay:98765');
  await assert.rejects(verifyWebImage('File:Wikipedia.jpg', { fetchImpl, pexelsApiKey: 'key' }), error => error.status === 400);
});

test('Pixabay selection is downloaded to site uploads instead of hotlinked', async t => {
  const siteRoot = await mkdtemp(join(tmpdir(), 'arlotech-pixabay-'));
  t.after(() => rm(siteRoot, { recursive: true, force: true }));
  const png = Buffer.from([137,80,78,71,13,10,26,10,1,2,3,4]);
  const requested = [];
  const fetchImpl = async url => {
    requested.push(url);
    return new Response(png, { status: 200, headers: { 'Content-Type': 'image/png' } });
  };
  const selected = await persistPixabayImage(normalizePixabayPhoto(pixabay), { siteRoot, fetchImpl });
  assert.match(selected.url, /^\/uploads\/arlotech-pixabay-98765-[a-f0-9]{16}[.]png$/);
  assert.deepEqual(await readFile(join(siteRoot, selected.url.slice(1))), png);
  assert.equal(selected.sourceUrl, pixabay.pageURL);
  assert.equal(requested.length, 1);
});

test('Pixabay download blocks unsafe redirects and oversized content', async t => {
  const siteRoot = await mkdtemp(join(tmpdir(), 'arlotech-pixabay-'));
  t.after(() => rm(siteRoot, { recursive: true, force: true }));
  const selected = normalizePixabayPhoto(pixabay);
  const redirected = async () => Response.redirect('https://untrusted.example/evil.jpg', 302);
  await assert.rejects(persistPixabayImage(selected, { siteRoot, fetchImpl: redirected }),
    error => error.status === 502);
  const oversized = async () => new Response(Buffer.from([137,80,78,71,13,10,26,10,1]), {
    headers: { 'Content-Type': 'image/png', 'Content-Length': '9000000' }
  });
  await assert.rejects(persistPixabayImage(selected, { siteRoot, fetchImpl: oversized }),
    error => error.status === 413);
});
