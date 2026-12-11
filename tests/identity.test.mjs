import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { identityGraph, founderId, businessId, articleAuthor } from '../src/data/identity.js';

test('the founder profile connects Christopher Segun, Arlo, the studio and his personal profile', () => {
  const graph = identityGraph('/about')['@graph'];
  const person = graph.find(node => node['@type'] === 'Person');
  const profile = graph.find(node => node['@type'] === 'ProfilePage');
  const business = graph.find(node => node['@type'] === 'ProfessionalService');
  assert.equal(person.name, 'Christopher Segun');
  assert.ok(person.alternateName.includes('Arlo'));
  assert.equal(profile.mainEntity['@id'], person['@id']);
  assert.equal(business.founder['@id'], person['@id']);
  assert.equal(person.worksFor['@id'], business['@id']);
  assert.match(person.sameAs[0], /linkedin\.com\/in\/christopher-segun/);
  assert.equal(person.alumniOf, undefined, 'A current student must not be presented as a graduate');
  assert.ok(!identityGraph('/work')['@graph'].some(node => node['@type'] === 'ProfilePage'));
});

test('article authors distinguish the founder from the studio and guest authors', () => {
  for (const name of ['Christopher Segun', 'Christopher Segun Ekundayo', 'Arlo']) {
    assert.equal(articleAuthor(name)['@type'], 'Person');
    assert.equal(articleAuthor(name)['@id'], founderId);
  }
  assert.equal(articleAuthor('Arlotech')['@id'], businessId);
  assert.equal(articleAuthor('A guest writer')['@id'], undefined);
});

test('direct-entry profile metadata and the public reviews route are available without running the SPA', async () => {
  const read = name => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
  const about = await read('seo-pages/about.html');
  assert.match(about, /<title>Christopher Segun, known as Arlo/);
  const identity = JSON.parse(about.match(/id="identity-schema">([\s\S]*?)<\/script>/)[1]);
  assert.equal(identity['@graph'].find(node => node['@type'] === 'ProfilePage').mainEntity['@id'], founderId);
  const reviews = await read('seo-pages/client-reviews.html');
  assert.match(reviews, /<link rel="canonical" href="https:\/\/arlotech\.com\.ng\/client-reviews"/);
  assert.match(reviews, /name="robots" content="index,follow"/);
  assert.match(await read('sitemap.xml'), /<loc>https:\/\/arlotech\.com\.ng\/client-reviews<\/loc>/);
});
