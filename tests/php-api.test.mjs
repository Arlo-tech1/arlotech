import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, rm } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { createPhpApiFixture, FIXTURE_PASSWORD } from './helpers/php-api-fixture.mjs';

function delay(milliseconds) { return new Promise((resolve) => setTimeout(resolve, milliseconds)); }

async function freePort() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function startFixtureServer() {
  if (process.env.API_TEST_BASE_URL) {
    const url = new URL(process.env.API_TEST_BASE_URL);
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
      throw new Error('API_TEST_BASE_URL must be a loopback URL for an isolated fixture. Live API tests are forbidden.');
    }
    const base = url.href.replace(/\/$/, '');
    const health = await fetch(`${base}/fixture-health.php`).then((response) => response.json());
    assert.equal(health.fixture, 'arlotech-api-test', 'External test server must identify itself as the disposable fixture.');
    return { base, stop: async () => {} };
  }
  const php = process.env.PHP_BIN || 'php';
  const available = spawnSync(php, ['-v'], { encoding: 'utf8' });
  if (available.error || available.status !== 0) {
    if (process.env.CI) throw new Error('PHP is required for the API contract tests in CI.');
    return null;
  }
  const fixture = await createPhpApiFixture();
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const processGroup = process.platform !== 'win32';
  const child = spawn(php, ['-S', `127.0.0.1:${port}`, '-t', fixture.root], {
    stdio: ['ignore', 'ignore', 'pipe'],
    // Native CI needs separate workers to exercise overlapping store updates.
    env: { ...process.env, ...(processGroup ? { PHP_CLI_SERVER_WORKERS: '4' } : {}) },
    detached: processGroup,
  });
  let serverError = '';
  child.stderr.on('data', (chunk) => { serverError = `${serverError}${chunk}`.slice(-1500); });
  const stop = async () => {
    const signal = value => {
      try {
        if (processGroup) process.kill(-child.pid, value);
        else child.kill(value);
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    };
    if (child.exitCode === null || processGroup) {
      signal('SIGTERM');
      await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(1500)]);
      signal('SIGKILL');
    }
    await rm(fixture.root, { recursive: true, force: true });
  };
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const health = await fetch(`${base}/fixture-health.php`).then((response) => response.json());
      if (health.fixture === 'arlotech-api-test') return { base, stop };
    } catch { /* Wait for PHP to bind its local listener. */ }
    if (child.exitCode !== null) break;
    await delay(100);
  }
  await stop();
  throw new Error(`PHP fixture did not start. ${serverError}`);
}

test('Apache denies direct access to the JSON file containing private drafts', async () => {
  const rules = await readFile(new URL('../api/.htaccess', import.meta.url), 'utf8');
  const matches = [...rules.matchAll(/<FilesMatch "([^"]+)">([\s\S]*?)<\/FilesMatch>/g)];
  assert.ok(matches.some((match) => new RegExp(match[1]).test('posts.json') && /Require all denied/.test(match[2])));
  assert.ok(matches.some((match) => new RegExp(match[1]).test('.posts.lock') && /Require all denied/.test(match[2])));
});

test('Apache denies review data, persistent locks and atomic-write temporary files', async () => {
  const rules = await readFile(new URL('../api/.htaccess', import.meta.url), 'utf8');
  const matches = [...rules.matchAll(/<FilesMatch "([^"]+)">([\s\S]*?)<\/FilesMatch>/g)];
  for (const name of ['reviews-store.php', 'reviews-store.php.tmp', 'reviews-store.php.a1b2c3d4e5f60718.tmp', '.reviews.lock']) {
    assert.ok(matches.some(match => new RegExp(match[1]).test(name) && /Require all denied/.test(match[2])), `${name} must not be downloadable`);
  }
});

test('PHP admin API preserves existing data contracts and protects drafts', async (t) => {
  const server = await startFixtureServer();
  if (!server) {
    t.skip('PHP is not installed; set PHP_BIN or API_TEST_BASE_URL to run isolated API contracts.');
    return;
  }
  t.after(server.stop);
  const authorization = `Bearer ${FIXTURE_PASSWORD}`;
  async function call(path, { method = 'GET', body, admin = false, rawBody, extraHeaders = {} } = {}) {
    const response = await fetch(`${server.base}/api/${path}`, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(admin ? { Authorization: authorization } : {}), ...extraHeaders },
      ...(rawBody !== undefined ? { body: rawBody } : body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json();
    return { response, payload };
  }
  await t.test('public requests never expose draft content, including direct slug access', async () => {
    const list = await call('posts.php');
    assert.equal(list.response.status, 200);
    assert.deepEqual(list.payload.map((post) => post.slug), ['legacy-published', 'already-published']);
    assert.match(list.response.headers.get('cache-control'), /no-store/);
    assert.equal(JSON.stringify(list.payload).includes('DRAFT_CONTENT_MUST_STAY_PRIVATE'), false);
    for (const slug of ['private-draft', 'hidden-false', 'hidden-zero', 'hidden-string']) {
      const result = await call(`posts.php?slug=${slug}`);
      assert.equal(result.response.status, 404);
      assert.deepEqual(result.payload, { error: 'Post not found' });
    }
  });
  await t.test('requesting all articles requires the existing authentication', async () => {
    assert.equal((await call('posts.php?admin=1')).response.status, 401);
    assert.equal((await call('posts.php?admin=1', { extraHeaders: { Authorization: 'Bearer incorrect-fixture-password' } })).response.status, 401);
    const result = await call('posts.php?admin=1', { admin: true });
    assert.equal(result.payload.length, 6);
    assert.ok(result.payload.some((post) => post.slug === 'private-draft'));
    assert.equal((await call('posts.php?admin=1&slug=private-draft', { admin: true })).response.status, 200);
    assert.equal((await call('posts.php?include_drafts=1')).payload.length, 2);
  });
  await t.test('password login retains the existing server contract', async () => {
    assert.deepEqual((await call('auth.php', { method: 'POST', body: { password: FIXTURE_PASSWORD } })).payload, { success: true });
    assert.equal((await call('auth.php')).response.status, 405);
  });
  await t.test('draft create, publish, unpublish and deletion work through protected endpoints', async () => {
    const post = { slug: 'contract-new-article', title: 'Synthetic contract article', content: ['Test fixture only.'], status: 'draft' };
    assert.equal((await call('posts.php', { method: 'POST', body: post })).response.status, 401);
    const created = await call('posts.php', { method: 'POST', admin: true, body: post });
    assert.equal(created.response.status, 201);
    assert.equal(created.payload.status, 'draft');
    assert.equal((await call(`posts.php?slug=${post.slug}`)).response.status, 404);
    assert.equal((await call('posts.php', { method: 'PUT', admin: true, body: { slug: post.slug, status: 'published', title: 'Updated article' } })).response.status, 200);
    assert.equal((await call(`posts.php?slug=${post.slug}`)).payload.title, 'Updated article');
    assert.equal((await call('posts.php', { method: 'PUT', admin: true, body: { slug: post.slug, status: 'draft' } })).response.status, 200);
    assert.equal((await call(`posts.php?slug=${post.slug}`)).response.status, 404);
    assert.equal((await call('posts.php', { method: 'DELETE', admin: true, body: { slug: post.slug } })).response.status, 200);
    assert.equal((await call(`posts.php?admin=1&slug=${post.slug}`, { admin: true })).response.status, 404);
  });
  await t.test('legacy creates remain published and status validation cannot corrupt existing records', async () => {
    const created = await call('posts.php', { method: 'POST', admin: true, body: { slug: 'legacy-create', title: 'Old client article', content: ['Legacy client.'] } });
    assert.equal(created.response.status, 201);
    assert.equal(created.payload.status, 'published');
    const duplicate = await call('posts.php', { method: 'POST', admin: true, body: { slug: 'legacy-create', title: 'Another article', content: ['Unique slug check.'], status: 'draft' } });
    assert.equal(duplicate.payload.slug, 'legacy-create-1');
    assert.equal((await call('posts.php', { method: 'PUT', admin: true, body: { slug: 'legacy-create', status: 'secret' } })).response.status, 400);
    assert.equal((await call('posts.php?slug=legacy-create')).payload.status, 'published');
    assert.equal((await call('posts.php', { method: 'POST', admin: true, rawBody: '{broken', extraHeaders: { 'Content-Type': 'application/json' } })).response.status, 400);
    await call('posts.php', { method: 'DELETE', admin: true, body: { slug: 'legacy-create' } });
    await call('posts.php', { method: 'DELETE', admin: true, body: { slug: 'legacy-create-1' } });
  });
  await t.test('review moderation is protected and controls the public review collection', async () => {
    assert.equal((await call('reviews.php')).payload.length, 1);
    assert.equal((await call('reviews.php', { admin: true })).payload.length, 2);
    assert.equal((await call('reviews.php', { method: 'PUT', body: { id: 'fixture-pending', status: 'approved' } })).response.status, 401);
    assert.equal((await call('reviews.php', { method: 'PUT', admin: true, body: { id: 'fixture-pending', status: 'approved' } })).response.status, 200);
    assert.equal((await call('reviews.php')).payload.length, 2);
    await call('reviews.php', { method: 'PUT', admin: true, body: { id: 'fixture-pending', status: 'rejected' } });
    assert.equal((await call('reviews.php')).payload.length, 1);
  });
  await t.test('the third cPanel authorization header exposes admin reviews only after authentication', async () => {
    const admin = await call('reviews.php', { extraHeaders: { 'X-Fixture-Redirect-Auth': authorization } });
    assert.equal(admin.response.status, 200);
    assert.equal(admin.payload.length, 2);
    assert.ok(admin.payload.some(review => review.id === 'fixture-pending'));
    assert.match(admin.response.headers.get('cache-control'), /no-store/);
    assert.equal((await call('reviews.php', { extraHeaders: { 'X-Fixture-Redirect-Auth': 'Bearer incorrect-fixture-password' } })).response.status, 401);
    assert.equal((await call('reviews.php')).payload.length, 1);
  });
  await t.test('public review submissions stay pending until an administrator approves them', async () => {
    const existing = (await call('reviews.php', { admin: true })).payload;
    const existingIds = new Set(existing.map((review) => review.id));
    const publicBefore = (await call('reviews.php')).payload;
    const submitted = await call('reviews.php', {
      method: 'POST',
      body: {
        name: ' Contract Review Client ',
        business: ' Isolated Fixture Business ',
        rating: 5,
        quote: 'A synthetic client submission that must wait for administrator approval.',
        // Public clients cannot choose their own moderation status.
        status: 'approved',
      },
    });
    assert.equal(submitted.response.status, 201);
    assert.deepEqual(submitted.payload, { success: true });
    const added = (await call('reviews.php', { admin: true })).payload.filter((review) => !existingIds.has(review.id));
    assert.equal(added.length, 1);
    const review = added[0];
    assert.equal(review.name, 'Contract Review Client');
    assert.equal(review.business, 'Isolated Fixture Business');
    assert.equal(review.rating, 5);
    assert.equal(review.status, 'pending');
    assert.deepEqual((await call('reviews.php')).payload, publicBefore);
    assert.equal((await call('reviews.php', { method: 'PUT', body: { id: review.id, status: 'approved' } })).response.status, 401);
    assert.equal((await call('reviews.php', { method: 'PUT', admin: true, body: { id: review.id, status: 'approved' } })).response.status, 200);
    const approved = (await call('reviews.php')).payload.find((item) => item.id === review.id);
    assert.equal(approved?.status, 'approved');
    assert.equal(approved.quote, review.quote);
    await call('reviews.php', { method: 'PUT', admin: true, body: { id: review.id, status: 'rejected' } });
    assert.deepEqual((await call('reviews.php')).payload, publicBefore);
  });
  await t.test('invalid and honeypot review submissions never add records', async () => {
    const before = (await call('reviews.php', { admin: true })).payload;
    const valid = { name: 'Fixture Client', business: 'Fixture Company', rating: 4, quote: 'A sufficiently detailed synthetic review for validation checks.' };
    for (const invalid of [
      { ...valid, name: '' },
      { ...valid, name: 'x'.repeat(101) },
      { ...valid, rating: 6 },
      { ...valid, quote: 'Too short' },
      { ...valid, quote: 'x'.repeat(1201) },
    ]) {
      assert.equal((await call('reviews.php', { method: 'POST', body: invalid })).response.status, 400);
    }
    assert.equal((await call('reviews.php', { method: 'POST', rawBody: '{broken', extraHeaders: { 'Content-Type': 'application/json' } })).response.status, 400);
    const honeypot = await call('reviews.php', { method: 'POST', body: { ...valid, website: 'https://bot.example.test' } });
    assert.equal(honeypot.response.status, 201);
    assert.deepEqual(honeypot.payload, { success: true });
    assert.deepEqual((await call('reviews.php', { admin: true })).payload, before);
  });
  await t.test('overlapping review submissions and approvals preserve every record and moderation decision', async () => {
    const before = (await call('reviews.php', { admin: true })).payload;
    const ids = new Set(before.map(review => review.id));
    const additions = ['Concurrent fixture client A', 'Concurrent fixture client B'];
    const results = await Promise.all([
      ...additions.map(name => call('reviews.php', { method: 'POST', body: { name, business: 'Isolated test fixture', rating: 4, quote: 'A synthetic concurrent review that must remain pending until approval.' } })),
      call('reviews.php', { method: 'PUT', admin: true, body: { id: 'fixture-pending', status: 'approved' } }),
    ]);
    assert.deepEqual(results.map(result => result.response.status), [201, 201, 200]);
    const after = (await call('reviews.php', { admin: true })).payload;
    assert.equal(after.length, before.length + 2);
    for (const original of before) assert.ok(after.some(review => review.id === original.id));
    assert.deepEqual(after.filter(review => !ids.has(review.id)).map(review => review.name).sort(), additions);
    assert.ok(after.filter(review => !ids.has(review.id)).every(review => review.status === 'pending'));
    assert.equal(after.find(review => review.id === 'fixture-pending').status, 'approved');

    // Multiple overlapping moderation rounds exercise read/modify/write races
    // in native PHP workers without consuming public submission rate limits.
    for (let round = 0; round < 4; round++) {
      for (const id of ['fixture-pending', 'fixture-approved']) await call('reviews.php', { method: 'PUT', admin: true, body: { id, status: 'rejected' } });
      const updates = await Promise.all(['fixture-pending', 'fixture-approved'].map(id => call('reviews.php', { method: 'PUT', admin: true, body: { id, status: 'approved' } })));
      assert.ok(updates.every(result => result.response.status === 200));
      const approved = (await call('reviews.php')).payload;
      assert.ok(approved.some(review => review.id === 'fixture-pending'));
      assert.ok(approved.some(review => review.id === 'fixture-approved'));
    }
    await call('reviews.php', { method: 'PUT', admin: true, body: { id: 'fixture-pending', status: 'rejected' } });
  });
  await t.test('image upload requires authorization and enforces the existing file extension contract', async () => {
    const unauthenticated = new FormData();
    unauthenticated.set('image', new File(['fixture'], 'cover.png', { type: 'image/png' }));
    assert.equal((await call('upload.php', { method: 'POST', rawBody: unauthenticated })).response.status, 401);
    const wrongType = new FormData();
    wrongType.set('_token', FIXTURE_PASSWORD);
    wrongType.set('image', new File(['fixture'], 'cover.svg', { type: 'image/svg+xml' }));
    assert.equal((await call('upload.php', { method: 'POST', rawBody: wrongType })).response.status, 400);
    const image = new FormData();
    image.set('_token', FIXTURE_PASSWORD);
    image.set('image', new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jvfcAAAAASUVORK5CYII=', 'base64')], 'cover.png', { type: 'image/png' }));
    const uploaded = await call('upload.php', { method: 'POST', rawBody: image });
    assert.equal(uploaded.response.status, 200);
    assert.match(uploaded.payload.url, /^\/uploads\/[a-zA-Z0-9.-]+\.png$/);
  });
});
