import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeCommonsPhoto, searchWebImages, verifyWebImage } from './image-search.mjs';

const fileTitle = 'File:Responsive_web_design_example.jpg';
const photo = {
  title: fileTitle,
  imageinfo: [{
    mime: 'image/jpeg', width: 1800, height: 1200,
    url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Responsive_web_design_example.jpg',
    thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Responsive_web_design_example.jpg/1280px-Responsive_web_design_example.jpg',
    descriptionurl: 'https://commons.wikimedia.org/wiki/File:Responsive_web_design_example.jpg',
    extmetadata: {
      LicenseShortName: { value: 'CC BY-SA 4.0' },
      Artist: { value: '<a href="https://example.test">Sample Photographer</a>' },
      LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0/' }
    }
  }]
};

test('normalizes properly credited photographs from Wikimedia Commons', () => {
  const result = normalizeCommonsPhoto(photo);
  assert.equal(result.provider, 'Wikimedia Commons');
  assert.equal(result.creator, 'Sample Photographer');
  assert.equal(result.license, 'CC BY-SA 4.0');
  assert.equal(result.fileTitle, fileTitle);
  assert.equal(result.sourceUrl, photo.imageinfo[0].descriptionurl);
});

test('rejects unrelated, unsupported, unlicensed and untrusted images', () => {
  assert.equal(normalizeCommonsPhoto({ ...photo, imageinfo: [{ ...photo.imageinfo[0], mime: 'image/svg+xml' }] }), null);
  assert.equal(normalizeCommonsPhoto({ ...photo, imageinfo: [{ ...photo.imageinfo[0], thumburl: 'https://evil.example/file.jpg' }] }), null);
  assert.equal(normalizeCommonsPhoto({ ...photo, imageinfo: [{ ...photo.imageinfo[0], extmetadata: { LicenseShortName: { value: 'All rights reserved' } } }] }), null);
  assert.equal(normalizeCommonsPhoto({ ...photo, imageinfo: [{ ...photo.imageinfo[0], width: 180 }] }), null);
});

test('search returns real image suggestions with source and licence and validates queries', async () => {
  const called = [];
  const fetchImpl = async (url, options) => {
    called.push(new URL(url));
    assert.equal(options.headers.Accept, 'application/json');
    return { ok: true, async json() { return { query: { pages: [photo] } }; } };
  };
  await assert.rejects(searchWebImages('x', { fetchImpl }), error => error.status === 400);
  const items = await searchWebImages('responsive mobile website', { fetchImpl });
  assert.equal(called.length, 1);
  assert.equal(called[0].host, 'commons.wikimedia.org');
  assert.equal(called[0].searchParams.get('gsrnamespace'), '6');
  assert.equal(items.length, 1);
  assert.equal(items[0].license, 'CC BY-SA 4.0');
});

test('selection rechecks Wikimedia metadata instead of trusting browser-supplied URLs', async () => {
  const fetchImpl = async () => ({ ok: true, async json() { return { query: { pages: [photo] } }; } });
  const selected = await verifyWebImage(fileTitle, { fetchImpl });
  assert.equal(selected.fileTitle, fileTitle);
  await assert.rejects(verifyWebImage('https://evil.example/malware.jpg', { fetchImpl }), error => error.status === 400);
  await assert.rejects(verifyWebImage('File:Missing_file.jpg', { fetchImpl }), error => error.status === 409);
});
