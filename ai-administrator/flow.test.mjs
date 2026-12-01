import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from './server.mjs';
import { createStore } from './store.mjs';

test('authenticated chat creates a reviewable draft and approval updates the published blog', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'arlotech-flow-'));
  const publicDir = join(directory, 'public');
  const postsFile = join(directory, 'posts.json');
  await mkdir(publicDir);
  await writeFile(join(publicDir, 'index.html'), '<main>Arlotech</main>');
  await writeFile(postsFile, '[]\n');
  t.after(() => rm(directory, { recursive: true, force: true }));

  const draft = {
    operation: 'create',
    slug: 'web-development-guide',
    title: 'A web development guide',
    excerpt: 'A practical introduction',
    category: 'Web Design',
    content: ['First paragraph', 'Second paragraph']
  };
  const provider = { async generate() {
    return { parts: [{ functionCall: { name: 'propose_post', args: draft } }], tokens: 17 };
  } };
  const store = createStore({ postsFile, dataDir: join(directory, 'private') });
  const server = createServer({
    store,
    provider,
    adminPassword: 'local-test-password-123',
    publicDir
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));

  const origin = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, headers = {}) => fetch(origin + path, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
  const login = await post('/api/login', { password: 'local-test-password-123' });
  assert.equal(login.status, 200);
  const { csrfToken } = await login.json();
  const headers = {
    Cookie: login.headers.get('set-cookie').split(';')[0],
    'X-CSRF-Token': csrfToken
  };
  const answer = await post('/api/chat', { message: 'Draft a web development guide' }, headers);
  assert.equal(answer.status, 200);
  const { proposal, conversationId, tokens } = await answer.json();
  assert.equal(tokens, 17);
  assert.equal(proposal.status, 'pending');
  assert.deepEqual(JSON.parse(await readFile(postsFile, 'utf8')), []);

  const history = await fetch(origin + '/api/conversations/' + conversationId, { headers });
  assert.equal(history.status, 200);
  assert.deepEqual((await history.json()).map(entry => entry.role), ['user', 'assistant']);

  const approval = await post(`/api/proposals/${proposal.id}/approve`, {}, headers);
  assert.equal(approval.status, 200);
  assert.equal((await approval.json()).status, 'approved');
  const published = JSON.parse(await readFile(postsFile, 'utf8'));
  assert.equal(published[0].slug, draft.slug);
  assert.deepEqual(published[0].content, draft.content);

  const rollback = await post(`/api/proposals/${proposal.id}/rollback`, {}, headers);
  assert.equal(rollback.status, 200);
  assert.deepEqual(JSON.parse(await readFile(postsFile, 'utf8')), []);
});
