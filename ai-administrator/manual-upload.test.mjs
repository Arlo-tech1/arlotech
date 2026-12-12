import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { imageTypeFromBytes, normalizeManualPhotoMetadata, saveManualPhoto } from './manual-upload.mjs';

const image = Buffer.concat([
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO1BOVsAAAAASUVORK5CYII=', 'base64'),
  Buffer.alloc(64)
]);
function request(bytes = image, headers = {}) {
  const stream = Readable.from([bytes]);
  stream.headers = { 'content-type': 'image/png', 'content-length': String(bytes.length), ...headers };
  return stream;
}
test('accepts JPEG/PNG/WebP signatures without trusting filenames', () => {
  assert.equal(imageTypeFromBytes(image), 'image/png');
  assert.equal(imageTypeFromBytes(Buffer.from('<script>alert(1)</script>')), null);
});
test('allows only stock-photo page URLs without redirecting or fetching them', () => {
  const photo = normalizeManualPhotoMetadata({ provider: 'pexels', sourceUrl: 'https://www.pexels.com/photo/sample-123/', creator: 'Photographer', alt: 'A sample photo' });
  assert.equal(photo.sourceUrl, 'https://www.pexels.com/photo/sample-123/');
  assert.equal(photo.creator, 'Photographer');
  assert.equal(normalizeManualPhotoMetadata({ provider: 'pixabay' }).license, 'Pixabay Content License');
  for (const sourceUrl of ['http://www.pexels.com/photo/x/', 'https://www.pexels.com.evil.example/photo/x/', 'https://www.pexels.com@evil.example/photo/x/']) {
    assert.throws(() => normalizeManualPhotoMetadata({ provider: 'pexels', sourceUrl }), error => error.status === 400);
  }
  assert.throws(() => normalizeManualPhotoMetadata({ provider: 'wikimedia' }), error => error.status === 400);
});
test('saves a manual image only to private-selected public uploads with a random file name', async t => {
  const siteRoot = await mkdtemp(join(tmpdir(), 'arlotech-manual-cover-'));
  t.after(() => rm(siteRoot, { recursive: true, force: true }));
  const selection = await saveManualPhoto(request(), {
    siteRoot, provider: 'pixabay', sourceUrl: 'https://pixabay.com/photos/flowers-123/', creator: 'Pixabay photographer'
  });
  assert.match(selection.url, /^\/uploads\/arlotech-manual-[a-f0-9-]{36}\.png$/);
  assert.deepEqual(await readFile(join(siteRoot, selection.url.slice(1))), image);
  assert.equal(selection.provider, 'Manual upload');
  assert.equal(selection.sourceUrl, 'https://pixabay.com/photos/flowers-123/');
  assert.equal((await readdir(join(siteRoot, 'uploads'))).length, 1);
});
test('rejects unsupported or oversized uploads and mismatched MIME signatures', async t => {
  const siteRoot = await mkdtemp(join(tmpdir(), 'arlotech-manual-cover-'));
  t.after(() => rm(siteRoot, { recursive: true, force: true }));
  await assert.rejects(saveManualPhoto(request(Buffer.from('<html></html>'), { 'content-type': 'image/png' }), { siteRoot, provider: 'pixabay' }), error => error.status === 415);
  await assert.rejects(saveManualPhoto(request(image, { 'content-type': 'image/svg+xml' }), { siteRoot, provider: 'pexels' }), error => error.status === 415);
  await assert.rejects(saveManualPhoto(request(image, { 'content-length': String(9 * 1024 * 1024) }), { siteRoot, provider: 'pexels' }), error => error.status === 413);
});
