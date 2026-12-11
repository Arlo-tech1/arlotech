import assert from 'node:assert/strict';
import test from 'node:test';
import { AdminApiError, createAdminApi, isPublishedPost, MAX_IMAGE_BYTES, validateImageFile } from '../src/services/adminApi.js';

function response(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function setup(handler = () => response({ success: true }), options = {}) {
  const calls = [];
  const api = createAdminApi({
    ...options,
    fetchImpl: async (url, init) => {
      calls.push({ url, ...init });
      return handler(url, init);
    },
  });
  return { api, calls };
}

test('admin login uses the existing password contract without returning the credential', async () => {
  const { api, calls } = setup();
  const session = await api.login('fixture-password');
  assert.equal(calls[0].url, '/api/auth.php');
  assert.equal(calls[0].method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].body), { password: 'fixture-password' });
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.deepEqual(Object.keys(session).sort(), ['authenticated', 'expiresAt']);
  assert.equal(session.authenticated, true);
  assert.equal(JSON.stringify(session).includes('fixture-password'), false);
  api.logout();
  assert.equal(api.getSession().authenticated, false);
});

test('protected calls require login and admin listing opts into authenticated drafts', async () => {
  const { api, calls } = setup((url) => url.includes('auth') ? response({ success: true }) : response([]));
  await assert.rejects(api.listPosts(), (error) => error.status === 401);
  assert.equal(calls.length, 0);
  await api.login('fixture-password');
  assert.deepEqual(await api.listPosts(), []);
  assert.equal(calls[1].url, '/api/posts.php?admin=1');
  assert.equal(calls[1].headers.Authorization, 'Bearer fixture-password');
  assert.equal(calls[1].cache, 'no-store');
  api.logout();
  await assert.rejects(api.listPosts(), (error) => error.status === 401);
  assert.equal(calls.length, 2);
});

test('post writes preserve publication choice and use the existing slug for edits', async () => {
  const { api, calls } = setup();
  await api.login('fixture-password');
  await api.createPost({ title: 'Article', slug: 'article', status: 'draft', content: ['Some words.'] });
  await api.updatePost('article', { slug: 'unwanted-url-change', status: 'published', title: 'Updated' });
  await api.deletePost('article');
  assert.deepEqual(calls.slice(1).map((call) => call.method), ['POST', 'PUT', 'DELETE']);
  assert.equal(JSON.parse(calls[1].body).status, 'draft');
  assert.deepEqual(JSON.parse(calls[2].body), { slug: 'article', status: 'published', title: 'Updated' });
  assert.deepEqual(JSON.parse(calls[3].body), { slug: 'article' });
});

test('unauthorized responses clear the memory session and notify subscribers', async () => {
  const events = [];
  const { api } = setup((url) => url.includes('auth') ? response({ success: true }) : response({ error: 'Unauthorized' }, 401));
  const unsubscribe = api.subscribe((event) => events.push(event));
  await api.login('fixture-password');
  await assert.rejects(api.listReviews(), (error) => error.status === 401);
  assert.equal(api.getSession().authenticated, false);
  assert.equal(events.at(-1).reason, 'unauthorized');
  assert.equal(JSON.stringify(events).includes('fixture-password'), false);
  unsubscribe();
});

test('idle expiry cannot be revived by later activity or a protected request', async () => {
  let time = 1000;
  const { api, calls } = setup(undefined, { now: () => time, idleMs: 100 });
  await api.login('fixture-password');
  time = 1050;
  api.touch();
  assert.equal(api.getSession().expiresAt, 1150);
  time = 1151;
  api.touch();
  assert.equal(api.getSession().authenticated, false);
  await assert.rejects(api.listPosts(), (error) => error.status === 401);
  assert.equal(calls.length, 1);
});

test('server validation and rate-limit messages reach the UI without creating a session', async () => {
  const { api } = setup(() => response({ error: 'Try again in 15 minutes.' }, 429));
  await assert.rejects(api.login('fixture-password'), (error) => error instanceof AdminApiError && error.status === 429 && error.message === 'Try again in 15 minutes.');
  assert.equal(api.getSession().authenticated, false);
});

test('HTML error responses fail clearly, and unauthorized HTML still logs out', async () => {
  let call = 0;
  const { api } = setup(() => ++call === 1 ? response({ success: true }) : new Response('<html>Host error</html>', { status: 401 }));
  await api.login('fixture-password');
  await assert.rejects(api.listReviews(), (error) => error.status === 401 && error.message.includes('PHP API'));
  assert.equal(api.getSession().authenticated, false);
});

test('upload uses the real multipart fields and rejects unsafe upload responses', async () => {
  let malicious = false;
  const { api, calls } = setup((url) => url.includes('auth') ? response({ success: true }) : response({ url: malicious ? 'javascript:alert(1)' : '/uploads/test-image.png' }));
  await api.login('fixture-password');
  const file = new File(['fixture'], 'cover.png', { type: 'image/png' });
  assert.equal(await api.uploadImage(file), '/uploads/test-image.png');
  assert.equal(calls[1].headers['Content-Type'], undefined);
  assert.equal(calls[1].body.get('_token'), 'fixture-password');
  assert.equal(calls[1].body.get('image').name, 'cover.png');
  malicious = true;
  await assert.rejects(api.uploadImage(file), /valid image URL/);
});

test('unsupported or oversized images are stopped before making a request', async () => {
  assert.throws(() => validateImageFile({ name: 'payload.svg', size: 100 }), /JPG, PNG, WebP or GIF/);
  assert.throws(() => validateImageFile({ name: 'photo.jpg', size: MAX_IMAGE_BYTES + 1 }), /smaller than 5 MB/);
  assert.throws(() => validateImageFile({ name: 'empty.png', size: 0 }), /empty/);
  const { api, calls } = setup();
  await api.login('fixture-password');
  await assert.rejects(api.uploadImage(new File(['x'], 'payload.svg')), /JPG, PNG, WebP or GIF/);
  assert.equal(calls.length, 1);
});

test('moderation only sends statuses supported by the PHP review API', async () => {
  const { api, calls } = setup((url) => url.includes('reviews') && calls.at(-1)?.method === 'GET' ? response([]) : response({ success: true }));
  await api.login('fixture-password');
  await api.moderateReview('review-1', 'approved');
  assert.deepEqual(JSON.parse(calls[1].body), { id: 'review-1', status: 'approved' });
  assert.throws(() => api.moderateReview('review-1', 'pending'), /approved or rejected/);
  assert.equal(calls.length, 2);
});

test('legacy publication detection agrees with the public API', () => {
  assert.equal(isPublishedPost({}), true);
  assert.equal(isPublishedPost({ status: 'published' }), true);
  for (const post of [{ status: 'draft' }, { status: 'private' }, { published: false }, { published: 0 }, { published: 'false' }]) {
    assert.equal(isPublishedPost(post), false);
  }
});

test('logout prevents an in-flight sign-in from re-establishing the session', async () => {
  let complete;
  const { api } = setup(() => new Promise((resolve) => { complete = resolve; }));
  const signIn = api.login('fixture-password');
  api.logout();
  complete(response({ success: true }));
  await assert.rejects(signIn, (error) => error.status === 401);
  assert.equal(api.getSession().authenticated, false);
});
