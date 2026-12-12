import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createStore } from './store.mjs';

const existing = {
  slug: 'existing-article', title: 'Original title', excerpt: 'Original summary',
  category: 'Design', content: ['Original paragraph'], date: 'June 1, 2026',
  readTime: '4 min read', author: 'Original author', featured: true, image: '/existing.jpg'
};

async function fixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'arlotech-store-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const postsFile = path.join(directory, 'posts.json');
  const dataDir = path.join(directory, 'private-data');
  await writeFile(postsFile, JSON.stringify([existing]));
  return { store: createStore({ postsFile, dataDir }), postsFile, dataDir };
}

function draft(overrides = {}) {
  return {
    operation: 'edit', slug: existing.slug, title: 'Updated title',
    excerpt: 'Updated summary', category: 'Design', content: ['New paragraph'], ...overrides
  };
}

async function makeProposal(store, proposal = draft()) {
  return store.createProposal({
    proposal, prompt: 'Improve this article', message: 'Draft ready for review.', tokens: 23
  });
}

test('editing publishes only on approval, preserves metadata, and rolls back', async t => {
  const { store, postsFile } = await fixture(t);
  const proposal = await makeProposal(store);
  assert.equal((await store.getArticles())[0].title, existing.title);
  assert.equal((await store.listProposals())[0].status, 'pending');
  assert.equal((await store.getConversation(proposal.conversationId))[0].text, 'Improve this article');

  const approved = await store.approveProposal(proposal.id);
  assert.equal(approved.status, 'approved');
  const article = (await store.getArticles())[0];
  assert.equal(article.title, 'Updated title');
  assert.deepEqual(article.content, ['New paragraph']);
  assert.equal(article.author, existing.author);
  assert.equal(article.date, existing.date);
  assert.equal(article.image, existing.image);

  const rolledBack = await store.rollbackApproval(proposal.id);
  assert.equal(rolledBack.status, 'rolled_back');
  assert.deepEqual(JSON.parse(await readFile(postsFile, 'utf8')), [existing]);
  assert.ok((await store.listActivity()).some(event => event.type === 'approval_rolled_back'));
});

test('stale edits, duplicate creates, and changed articles cannot be published', async t => {
  const { store, postsFile } = await fixture(t);
  const proposal = await makeProposal(store);
  await writeFile(postsFile, JSON.stringify([{ ...existing, title: 'Edited elsewhere' }]));
  await assert.rejects(store.approveProposal(proposal.id), error => error.status === 409);

  const create = await makeProposal(store, draft({ operation: 'create', slug: 'new-article' }));
  await writeFile(postsFile, JSON.stringify([{ ...existing, slug: 'new-article' }]));
  await assert.rejects(store.approveProposal(create.id), error => error.status === 409);
});

test('approval waits for the shared PHP lock and rechecks the article afterward', async t => {
  const { store, postsFile } = await fixture(t);
  const proposal = await makeProposal(store);
  const lockPath = path.join(path.dirname(postsFile), '.posts.lock');
  await writeFile(lockPath, 'php-process', { flag: 'wx' });
  const approval = store.approveProposal(proposal.id);
  await new Promise(resolve => setTimeout(resolve, 100));
  await writeFile(postsFile, JSON.stringify([{ ...existing, title: 'Changed by PHP' }]));
  await unlink(lockPath);
  await assert.rejects(approval, error => error.status === 409);
  assert.equal((await store.getArticles())[0].title, 'Changed by PHP');
});

test('parallel approvals serialize and only one can publish', async t => {
  const { store, dataDir } = await fixture(t);
  const proposal = await makeProposal(store);
  const otherProcess = createStore({ postsFile: path.join(path.dirname(dataDir), 'posts.json'), dataDir });
  const results = await Promise.allSettled([
    store.approveProposal(proposal.id), otherProcess.approveProposal(proposal.id)
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter(result => result.status === 'rejected' && result.reason.status === 409).length, 1);
  assert.equal((await store.getArticles())[0].title, 'Updated title');
});

test('recovery finalizes publication after a state write interruption', async t => {
  const { store, postsFile, dataDir } = await fixture(t);
  const proposal = await makeProposal(store);
  const statePath = path.join(dataDir, 'state.json');
  const state = JSON.parse(await readFile(statePath, 'utf8'));
  const before = [existing];
  const article = { ...existing, ...draft() };
  delete article.operation;
  const after = [article];
  const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  state.proposals[0].status = 'publishing';
  state.proposals[0].article = article;
  state.proposals[0].articleHash = hash(article);
  state.proposals[0].transaction = {
    beforeHash: hash(before), afterHash: hash(after), previousStatus: 'pending', resultStatus: 'approved'
  };
  await writeFile(statePath, JSON.stringify(state));
  await writeFile(postsFile, JSON.stringify(after));
  const recovered = await store.listProposals();
  assert.equal(recovered[0].status, 'approved');
  assert.equal(recovered[0].id, proposal.id);
  assert.ok((await store.listActivity()).some(event => event.recovered === true));
});

test('rejecting a draft leaves published content untouched', async t => {
  const { store } = await fixture(t);
  const proposal = await makeProposal(store);
  assert.equal((await store.rejectProposal(proposal.id)).status, 'rejected');
  await assert.rejects(store.approveProposal(proposal.id), error => error.status === 409);
  assert.deepEqual(await store.getArticles(), [existing]);
});

test('usage totals persist and count each assistant response once', async t => {
  const { store, postsFile, dataDir } = await fixture(t);
  assert.deepEqual(await store.getUsage(), { totalTokens: 0, trackedResponses: 0 });
  const proposal = await makeProposal(store);
  await store.appendConversation(proposal.conversationId, [
    { role: 'user', text: 'Another question', tokens: 99 },
    { role: 'assistant', text: 'Answer', tokens: 17 }
  ]);
  await store.appendConversation(proposal.conversationId, [
    { role: 'user', text: 'One more question' },
    { role: 'assistant', text: 'Answer without usage' }
  ]);
  const reopened = createStore({ postsFile, dataDir });
  assert.deepEqual(await reopened.getUsage(), { totalTokens: 40, trackedResponses: 2 });
  await reopened.rejectProposal(proposal.id);
  assert.deepEqual(await reopened.getUsage(), { totalTokens: 40, trackedResponses: 2 });
});


test('conversation history is listed and can resume from a separate store instance', async t => {
  const { store, postsFile, dataDir } = await fixture(t);
  const id = '85f82a41-1a7f-4c77-a934-6a5ef9d89fd3';
  await store.appendConversation(id, [
    { role: 'user', text: 'Remember my portfolio launch plan' },
    { role: 'assistant', text: 'We were reviewing the hero and portfolio.' }
  ]);
  const second = createStore({ postsFile, dataDir });
  const chats = await second.listConversations();
  assert.equal(chats[0].id, id);
  assert.match(chats[0].title, /portfolio launch/);
  await second.appendConversation(id, [
    { role: 'user', text: 'Continue from the hero review' },
    { role: 'assistant', text: 'The next step is mobile layout checks.' }
  ]);
  const resumed = await store.getConversation(id);
  assert.deepEqual(resumed.map(item => item.role), ['user', 'assistant', 'user', 'assistant']);
});

test('session tokens persist as hashes and are removed on logout', async t => {
  const { store, postsFile, dataDir } = await fixture(t);
  const token = 'test_token_' + 'X'.repeat(38);
  const session = { csrfToken: 'test-csrf-1', expiresAt: Date.now() + 60_000 };
  await store.saveSession(token, session);
  const reopened = createStore({ postsFile, dataDir });
  assert.equal((await reopened.getSession(token)).csrfToken, session.csrfToken);
  const persisted = await readFile(path.join(dataDir, 'state.json'), 'utf8');
  assert.equal(persisted.includes(token), false);
  await reopened.revokeSession(token);
  assert.equal(await store.getSession(token), null);
});

test('memory notes persist and manual blog edits await explicit approval', async t => {
  const { store, postsFile, dataDir } = await fixture(t);
  await store.saveMemoryNotes('Use clear paragraphs; do not invent figures or add markdown stars.');
  const second = createStore({ postsFile, dataDir });
  assert.equal(await second.getMemoryNotes(), 'Use clear paragraphs; do not invent figures or add markdown stars.');
  await assert.rejects(second.saveMemoryNotes('x'.repeat(4001)), error => error.status === 400);
  const record = await second.createManualProposal({
    operation: 'edit',
    slug: existing.slug,
    title: 'Revised introduction to web design',
    excerpt: 'A new, clear excerpt for the same article',
    category: 'Design',
    content: ['The first clean paragraph.', 'A second paragraph without odd symbols.']
  });
  assert.equal(record.status, 'pending');
  assert.equal((await store.getArticles())[0].title, existing.title);
  await second.approveProposal(record.id);
  const article = (await store.getArticles())[0];
  assert.equal(article.title, 'Revised introduction to web design');
  assert.equal(article.image, existing.image);
  assert.equal(article.date, existing.date);
});
