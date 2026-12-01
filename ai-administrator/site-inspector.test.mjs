import assert from 'node:assert/strict';
import test from 'node:test';
import { createSiteInspector } from './site-inspector.mjs';
import { defaultSiteRoot } from './site-paths.mjs';

test('site inspector returns public routes and excludes API configuration', async () => {
  const siteRoot = defaultSiteRoot();
  const result = await createSiteInspector({ siteRoot })();
  assert.ok(result.pages.some(page => page.route === '/' && page.title.includes('Arlotech')));
  assert.ok(result.pages.some(page => page.route === '/blog'));
  assert.ok(result.pages.every(page => !page.route.includes('/api/')));
  assert.ok(result.pages.every(page => page.title));
});
