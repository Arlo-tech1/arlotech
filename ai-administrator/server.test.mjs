import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createServer } from './server.mjs';

test('administrator excludes both its UI and API errors from indexing', async t => {
  const app = await testServer(t);
  const address = app.origin;
  for (const path of ['/', '/api/not-a-route']) {
    const response = await fetch(`${address}${path}`);
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow, nosnippet');
  }
});

const password = 'local-test-password-123';

async function testServer(t, { provider, diagnose, imageSearch } = {}) {
  const publicDir = await mkdtemp(join(tmpdir(), 'arlotech-server-'));
  const siteRoot = await mkdtemp(join(tmpdir(), 'arlotech-photo-site-'));
  t.after(() => rm(siteRoot, { recursive: true, force: true }));
  await writeFile(join(publicDir, 'index.html'), '<main>Admin</main>');
  const posts = [{ slug: 'existing-post', title: 'Existing', content: ['Original'] }];
  const proposals = [];
  const conversations = new Map();
  const store = {
    sessions: new Map(),
    memoryNotes: '',
    async saveSession(token, session) { this.sessions.set(token, session); },
    async getSession(token) { return this.sessions.get(token) ?? null; },
    async revokeSession(token) { this.sessions.delete(token); },
    async listConversations() { return [...conversations.entries()].map(([id,messages]) => ({id,title:messages[0]?.text||'Conversation',messageCount:messages.length})); },
    async getMemoryNotes() { return this.memoryNotes; },
    async saveMemoryNotes(notes) { this.memoryNotes = notes; return notes; },
    async createManualProposal(draft) { const record={id:randomUUID(),status:'pending',operation:draft.operation,slug:draft.slug,draft};proposals.push(record);return record; },
    async setProposalImage(id, image) {
      const proposal = proposals.find(item => item.id === id);
      if (!proposal) throw Object.assign(new Error('Draft not found.'), { status: 404 });
      if (proposal.status !== 'pending') throw Object.assign(new Error('Not pending.'), { status: 409 });
      proposal.draft.image = image?.url || '';
      return proposal;
    },
    async getArticles() { return posts; },
    async listProposals() { return proposals; },
    async listActivity() { return []; },
    async getUsage() { return { totalTokens: 40, trackedResponses: 2 }; },
    async getConversation(id) { return conversations.get(id) ?? []; },
    async createProposal({ proposal, prompt, message, conversationId }) {
      const record = { ...proposal, id: randomUUID(), status: 'pending', conversationId };
      proposals.push(record);
      conversations.set(conversationId, [
        ...(conversations.get(conversationId) ?? []),
        { role: 'user', text: prompt },
        { role: 'assistant', text: message }
      ]);
      return record;
    },
    async appendConversation(id, entries) {
      conversations.set(id, [...(conversations.get(id) ?? []), ...entries]);
    },
    async approveProposal(id) {
      const record = proposals.find(item => item.id === id);
      if (!record) throw Object.assign(new Error('Proposal not found.'), { status: 404 });
      record.status = 'approved';
      return record;
    },
    async rejectProposal(id) {
      const record = proposals.find(item => item.id === id);
      if (!record) throw Object.assign(new Error('Proposal not found.'), { status: 404 });
      record.status = 'rejected';
      return record;
    }
  };
  const server = createServer({ store, provider, diagnose, imageSearch, adminPassword: password, publicDir, siteRoot });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, { headers = {} } = {}) => fetch(origin + path, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body ?? {})
  });
  return { origin, post, store, posts, proposals, siteRoot };
}

test('requires a session and CSRF token for blog actions', async t => {
  const { origin, post } = await testServer(t);
  const hidden = await fetch(origin + '/.env');
  assert.equal(hidden.status, 404);
  let response = await fetch(origin + '/api/articles');
  assert.equal(response.status, 401);
  response = await post('/api/login', { password });
  assert.equal(response.status, 200);
  const cookie = response.headers.get('set-cookie').split(';')[0];
  const { csrfToken } = await response.json();
  const usage = await fetch(origin + '/api/usage', { headers: { Cookie: cookie } });
  assert.equal(usage.status, 200);
  assert.deepEqual(await usage.json(), { totalTokens: 40, trackedResponses: 2 });
  response = await post('/api/proposals/' + randomUUID() + '/approve', {}, { headers: { Cookie: cookie } });
  assert.equal(response.status, 403);
  response = await fetch(origin + '/api/articles', { headers: { Cookie: cookie } });
  assert.equal(response.status, 200);
  assert.equal((await response.json())[0].slug, 'existing-post');
  response = await post('/api/logout', {}, { headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken } });
  assert.equal(response.status, 200);
  response = await fetch(origin + '/api/articles', { headers: { Cookie: cookie } });
  assert.equal(response.status, 401);
});

test('rejects a cross-origin login and limits password attempts', async t => {
  const { origin, post } = await testServer(t);
  const crossOrigin = await fetch(origin + '/api/login', {
    method: 'POST',
    headers: { Origin: 'https://untrusted.example', 'Content-Type': 'application/json' },
    body: JSON.stringify({ password })
  });
  assert.equal(crossOrigin.status, 403);
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await post('/api/login', { password: 'incorrect' });
    assert.equal(response.status, 401);
  }
  const limited = await post('/api/login', { password });
  assert.equal(limited.status, 429);
});

test('diagnostics are available only to an authenticated administrator', async t => {
  const report = {
    checkedAt: '2026-12-02T00:00:00Z',
    summary: { pagesChecked: 2, findingsBySeverity: { warning: 1 }, assetsChecked: 3 },
    findings: [{ severity: 'warning', code: 'missing-alt', path: '/', evidence: '<img>', message: 'Missing alt text.' }]
  };
  const { origin, post } = await testServer(t, { diagnose: async () => report });
  let response = await fetch(origin + '/api/diagnostics');
  assert.equal(response.status, 401);
  const login = await post('/api/login', { password });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await login.json()).providerConfigured, false);
  response = await fetch(origin + '/api/diagnostics', { headers: { Cookie: cookie } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), report);
});

test('stores an AI article proposal, then requires explicit approval', async t => {
  const draft = {
    operation: 'create',
    slug: 'new-article',
    title: 'New article',
    excerpt: 'A short summary',
    category: 'Web Design',
    content: ['First paragraph']
  };
  const provider = { async generate() {
    return { parts: [{ functionCall: { name: 'propose_post', args: draft } }], tokens: 9 };
  } };
  const { origin, post, posts } = await testServer(t, { provider });
  const login = await post('/api/login', { password });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const { csrfToken } = await login.json();
  const headers = { Cookie: cookie, 'X-CSRF-Token': csrfToken };
  const answer = await post('/api/chat', { message: 'Draft an article' }, { headers });
  assert.equal(answer.status, 200);
  const result = await answer.json();
  assert.equal(result.proposal.status, 'pending');
  assert.equal(result.tokens, 9);
  assert.equal(posts.length, 1);
  const history = await fetch(origin + '/api/conversations/' + result.conversationId, { headers: { Cookie: cookie } });
  assert.equal(history.status, 200);
  assert.deepEqual((await history.json()).map(entry => entry.role), ['user', 'assistant']);
  const approval = await post(`/api/proposals/${result.proposal.id}/approve`, {}, { headers });
  assert.equal(approval.status, 200);
  assert.equal((await approval.json()).status, 'approved');
});

test('returns a safe Gemini failure with a request ID while hiding unexpected failures', async t => {
  const provider = { async generate() {
    throw Object.assign(new Error('Gemini could not find the configured model.'), {
      status: 502,
      code: 'gemini_model',
      upstreamStatus: 404
    });
  } };
  const { post } = await testServer(t, { provider });
  const login = await post('/api/login', { password });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const { csrfToken } = await login.json();
  const headers = { Cookie: cookie, 'X-CSRF-Token': csrfToken };
  const answer = await post('/api/chat', { message: 'Hello' }, { headers });
  assert.equal(answer.status, 502);
  const body = await answer.json();
  assert.equal(body.error, 'Gemini could not find the configured model.');
  assert.match(body.requestId, /^[a-f0-9-]{36}$/);
  assert.equal(answer.headers.get('x-request-id'), body.requestId);

  provider.generate = async () => { throw new Error('private-path-or-secret'); };
  const unexpected = await post('/api/chat', { message: 'Hello again' }, { headers });
  assert.equal(unexpected.status, 500);
  assert.equal((await unexpected.json()).error, 'The request could not be completed.');
});

test('session survives a fresh server instance sharing the persistent store', async t => {
  const app = await testServer(t);
  const login = await app.post('/api/login', { password });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const first = await fetch(app.origin + '/api/session', { headers: { Cookie: cookie } });
  assert.equal((await first.json()).authenticated, true);
  const appAfterRestart = await testServer(t);
  appAfterRestart.store.sessions = app.store.sessions;
  const second = await fetch(appAfterRestart.origin + '/api/session', { headers: { Cookie: cookie } });
  assert.equal((await second.json()).authenticated, true);
});

test('saved chat list, memory notes, and manual blog drafts require signed-in access', async t => {
  const app = await testServer(t);
  assert.equal((await fetch(app.origin + '/api/conversations')).status, 401);
  assert.equal((await app.post('/api/memory',{notes:'private'})).status, 401);
  assert.equal((await app.post('/api/manual-proposals',{title:'test'})).status, 401);
  const login = await app.post('/api/login', { password });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const { csrfToken } = await login.json();
  const headers = { Cookie: cookie, 'X-CSRF-Token': csrfToken };
  const conversations = await fetch(app.origin + '/api/conversations', { headers: { Cookie: cookie } });
  assert.equal(conversations.status, 200);
  assert.deepEqual(await conversations.json(), []);
  const memory = await app.post('/api/memory', { notes: 'Use simple writing with verified facts.' }, { headers });
  assert.equal(memory.status, 200);
  assert.deepEqual(await memory.json(), { notes: 'Use simple writing with verified facts.' });
  const restored = await fetch(app.origin + '/api/memory', { headers: { Cookie: cookie } });
  assert.equal((await restored.json()).notes, 'Use simple writing with verified facts.');
  const unauthorized = await app.post('/api/manual-proposals', { operation: 'edit' }, { headers: { Cookie: cookie } });
  assert.equal(unauthorized.status, 403);
  const draft = {
    operation: 'create', slug: 'private-test-draft', title: 'Private test draft',
    excerpt: 'A short article', category: 'Web Design', content: ['First paragraph.']
  };
  const created = await app.post('/api/manual-proposals', draft, { headers });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).status, 'pending');
});

test('Gemini-suggested query automatically searches real photographs but does not choose a cover', async t => {
  const queries = [];
  const provider = { async generate() {
    return {
      parts: [{ functionCall: { name: 'propose_post', args: {
        operation: 'create', slug: 'mobile-first-photos',
        title: 'Mobile-first web development',
        category: 'Web Design', excerpt: 'A practical guide',
        content: '<h2>Navigation</h2><p>Keep it simple.</p>',
        photoSearchQuery: 'responsive website displayed on smartphone'
      } } }],
      tokens: 10
    };
  } };
  const realPhotos = [{ fileTitle: 'File:Responsive.jpg', sourceUrl: 'https://commons.wikimedia.org/wiki/File:Responsive.jpg', license: 'CC BY 4.0' }];
  const app = await testServer(t, { provider, imageSearch: async query => { queries.push(query); return realPhotos; } });
  const login = await app.post('/api/login', { password });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const { csrfToken } = await login.json();
  const response = await app.post('/api/chat', { message: 'Draft an article about mobile-first design' }, {
    headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken }
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(queries, ['responsive website displayed on smartphone']);
  assert.equal(result.suggestedImages[0].fileTitle, 'File:Responsive.jpg');
  assert.equal(result.proposal.status, 'pending');
  assert.equal(result.proposal.image, undefined);
  assert.equal(result.proposal.photoSearchQuery, 'responsive website displayed on smartphone');
});

test('an unavailable photo source does not discard Gemini article drafts', async t => {
  const provider = { async generate() {
    return { parts: [{ functionCall: { name: 'propose_post', args: {
      operation: 'create', slug: 'safe-blog-draft', title: 'Safe blog draft',
      excerpt: 'An article', category: 'Web Design', content: '<h2>Details</h2><p>Original copy.</p>',
      photoSearchQuery: 'smartphone website'
    } } }] };
  } };
  const app = await testServer(t, { provider, imageSearch: async () => { throw new Error('External image service offline'); } });
  const login = await app.post('/api/login', { password });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const { csrfToken } = await login.json();
  const response = await app.post('/api/chat', { message: 'Draft something' }, {
    headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken }
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.proposal.status, 'pending');
  assert.deepEqual(result.suggestedImages, []);
});

test('manual upload requires authentication and CSRF, then attaches a real photo to pending draft', async t => {
  const app = await testServer(t);
  const created = await app.post('/api/manual-proposals', {});
  assert.equal(created.status, 401);
  const signedIn = await app.post('/api/login', { password });
  assert.equal(signedIn.status, 200);
  const cookie = signedIn.headers.get('set-cookie').split(';')[0];
  const { csrfToken } = await signedIn.json();
  const newDraft = await app.post('/api/manual-proposals', {
    operation: 'create', slug: 'upload-example', title: 'Manual photo draft',
    excerpt: 'A test draft', category: 'Design', content: ['Test article body']
  }, { headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken } });
  assert.equal(newDraft.status, 201);
  const draft = await newDraft.json();
  const path = '/api/proposals/' + draft.id + '/manual-image';
  const data = Buffer.concat([
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO1BOVsAAAAASUVORK5CYII=', 'base64'),
    Buffer.alloc(64)
  ]);
  const headers = {
    Origin: app.origin, Cookie: cookie, 'Content-Type': 'image/png',
    'X-Photo-Provider': 'pixabay',
    'X-Photo-Source': encodeURIComponent('https://pixabay.com/photos/flowers-123/'),
    'X-Photo-Creator': 'Photographer',
    'X-Photo-Alt': 'Flowers'
  };
  const blocked = await fetch(app.origin + path, { method: 'POST', headers, body: data });
  assert.equal(blocked.status, 403);
  const result = await fetch(app.origin + path, {
    method: 'POST', headers: { ...headers, 'X-CSRF-Token': csrfToken }, body: data
  });
  assert.equal(result.status, 200);
  const selection = await result.json();
  assert.match(selection.draft.image, /^\/uploads\/arlotech-manual-[a-f0-9-]{36}[.]png$/);
  assert.deepEqual(await readFile(join(app.siteRoot, selection.draft.image.slice(1))), data);
  const invalid = await fetch(app.origin + path, {
    method: 'POST', headers: { ...headers, 'X-CSRF-Token': csrfToken }, body: Buffer.from('<html>not an image</html>')
  });
  assert.equal(invalid.status, 415);
});
