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
