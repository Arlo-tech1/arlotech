import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { diagnoseSite } from './diagnostics.mjs';

async function fixture(t) {
  const siteRoot = await mkdtemp(path.join(os.tmpdir(), 'arlotech-diagnostics-'));
  t.after(() => rm(siteRoot, { recursive: true, force: true }));
  return siteRoot;
}

test('reports missing metadata, image alt text, assets, robots, and sitemap', async t => {
  const siteRoot = await fixture(t);
  await writeFile(path.join(siteRoot, 'index.html'), `
    <!doctype html><html><head></head><body>
    <img src="/images/missing.png"><script src="/assets/missing.js"></script>
    <link rel="stylesheet" href="/assets/missing.css">
    <img src="../outside.png" alt="Example">
    <!-- <img src="/commented.png"> -->
    </body></html>`);
  const result = await diagnoseSite({ siteRoot });
  assert.equal(result.summary.pagesChecked, 1);
  assert.equal(result.summary.assetsChecked, 4);
  const codes = result.findings.map(finding => finding.code);
  for (const code of [
    'missing_title', 'missing_description', 'missing_canonical', 'missing_image_alt',
    'missing_asset', 'asset_outside_site', 'missing_robots', 'missing_sitemap'
  ]) assert.ok(codes.includes(code), code);
  assert.ok(result.findings.every(finding => finding.severity === 'confirmed'));
  assert.equal(result.findings.some(finding => finding.evidence.includes('commented.png')), false);
});

test('checks metadata, sitemap entries, and existing local assets', async t => {
  const siteRoot = await fixture(t);
  await mkdir(path.join(siteRoot, 'images'));
  await writeFile(path.join(siteRoot, 'images', 'photo.png'), 'image');
  await writeFile(path.join(siteRoot, 'index.html'), `
    <html><head><title>Arlotech</title><meta name="description" content="A website">
    <link rel="canonical" href="https://example.com/"></head>
    <body><img src="/images/photo.png?v=1" alt="A photo"></body></html>`);
  await writeFile(path.join(siteRoot, 'robots.txt'), 'User-agent: *\nSitemap: https://example.com/sitemap.xml\n');
  await writeFile(path.join(siteRoot, 'sitemap.xml'),
    '<urlset><url><loc>https://example.com/</loc></url></urlset>');
  const result = await diagnoseSite({ siteRoot });
  assert.deepEqual(result.summary.findingsBySeverity, { confirmed: 0, suspected: 0, info: 0 });
  assert.equal(result.summary.assetsChecked, 1);
});

test('classifies canonical sitemap omissions and duplicate URLs', async t => {
  const siteRoot = await fixture(t);
  await writeFile(path.join(siteRoot, 'index.html'), `
    <html><head><title>Arlotech</title><meta name="description" content="A website">
    <link rel="canonical" href="https://example.com/about"></head></html>`);
  await writeFile(path.join(siteRoot, 'robots.txt'), 'User-agent: *\n');
  await writeFile(path.join(siteRoot, 'sitemap.xml'),
    '<urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/</loc></url></urlset>');
  const result = await diagnoseSite({ siteRoot });
  assert.ok(result.findings.some(finding => finding.code === 'canonical_not_in_sitemap' && finding.severity === 'suspected'));
  assert.ok(result.findings.some(finding => finding.code === 'duplicate_sitemap_url' && finding.severity === 'confirmed'));
  assert.ok(result.findings.some(finding => finding.code === 'robots_sitemap_missing' && finding.severity === 'suspected'));
});

test('flags unverified internal routes and accepts scanned routes and external links', async t => {
  const siteRoot = await fixture(t);
  await mkdir(path.join(siteRoot, 'seo-pages'));
  await writeFile(path.join(siteRoot, 'index.html'), `
    <html><head><title>Home</title><meta name="description" content="Home">
    <link rel="canonical" href="https://example.com/"></head><body>
    <a href="/about">About</a><a href="/missing">Missing page</a>
    <a href="https://outside.example/">External</a><a href="mailto:hello@example.com">Email</a>
    </body></html>`);
  await writeFile(path.join(siteRoot, 'seo-pages', 'about.html'), `
    <html><head><title>About</title><meta name="description" content="About">
    <link rel="canonical" href="https://example.com/about"></head></html>`);
  await writeFile(path.join(siteRoot, 'robots.txt'), 'Sitemap: https://example.com/sitemap.xml');
  await writeFile(path.join(siteRoot, 'sitemap.xml'),
    '<urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/about</loc></url></urlset>');

  const result = await diagnoseSite({ siteRoot });
  const linkFindings = result.findings.filter(finding => finding.code === 'unverified_internal_link');
  assert.equal(linkFindings.length, 1);
  assert.equal(linkFindings[0].evidence, '/missing');
  assert.equal(linkFindings[0].severity, 'suspected');
});

test('limits page inspection to the site homepage and SEO pages', async t => {
  const siteRoot = await fixture(t);
  await mkdir(path.join(siteRoot, 'ai-administrator', 'public'), { recursive: true });
  await mkdir(path.join(siteRoot, 'seo-pages'));
  await writeFile(path.join(siteRoot, 'index.html'), '<html><head></head></html>');
  await writeFile(path.join(siteRoot, 'seo-pages', 'about.html'), '<html><head></head></html>');
  await writeFile(path.join(siteRoot, 'ai-administrator', 'public', 'index.html'), '<html><head></head></html>');
  const result = await diagnoseSite({ siteRoot });
  assert.equal(result.summary.pagesChecked, 2);
  assert.equal(result.findings.some(finding => finding.path.includes('ai-administrator')), false);
});
