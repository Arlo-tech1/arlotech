import assert from 'node:assert/strict';
import test from 'node:test';
import { runBlogAssistant } from './blog-assistant.mjs';
import { createGeminiProvider } from './gemini.mjs';

const post = { slug: 'web-design', title: 'Web design', excerpt: 'Guide', category: 'Design', content: ['Published text'] };
const listPosts = async () => [post];
const call = (name, args) => ({ parts: [{ functionCall: { name, args } }], tokens: 5 });

test('reads an existing article and produces an edit proposal without mutating it', async () => {
  const provider = {
    async generate({ messages }) {
      if (messages.length === 1) return call('read_post', { slug: post.slug });
      assert.deepEqual(messages.at(-1).parts[0].functionResponse.response.article.content, post.content);
      return call('propose_post', { ...post, operation: 'edit', content: ['New draft'] });
    }
  };
  const result = await runBlogAssistant({ provider, listPosts, prompt: 'Rewrite web design' });
  assert.deepEqual(result.proposal.content, ['New draft']);
  assert.equal(result.tokens, 10);
  assert.deepEqual(post.content, ['Published text']);
});

test('refuses unavailable tools and duplicate slugs', async () => {
  let turn = 0;
  const provider = {
    async generate({ messages }) {
      if (turn++ === 0) return call('publish_post', {});
      const result = messages.at(-1).parts[0].functionResponse.response;
      if (turn === 2) {
        assert.equal(result.error, 'Tool unavailable.');
        return call('propose_post', { ...post, operation: 'create' });
      }
      assert.equal(result.error, 'Slug is already in use.');
      return { parts: [{ text: 'Choose another slug.' }] };
    }
  };
  const result = await runBlogAssistant({ provider, listPosts, prompt: 'Publish a post' });
  assert.equal(result.proposal, null);
});

test('the Gemini adapter retries temporary failures and reports usage', async () => {
  let requests = 0;
  const client = { models: { async generateContent({ model, config }) {
    requests++;
    assert.equal(model, 'configured-model');
    assert.ok(config.abortSignal instanceof AbortSignal);
    if (requests === 1) throw Object.assign(new Error('temporary'), { status: 503 });
    return { candidates: [{ content: { parts: [{ text: 'OK' }] } }], usageMetadata: { totalTokenCount: 12 } };
  } } };
  const provider = createGeminiProvider({ model: 'configured-model', client });
  const result = await provider.generate({ messages: [{ role: 'user', parts: [{ text: 'Hello' }] }], tools: [] });
  assert.deepEqual(result, { parts: [{ text: 'OK' }], tokens: 12 });
  assert.equal(requests, 2);
});

test('Gemini failures expose a safe reason without returning upstream error text', async () => {
  const cases = [
    [429, 'gemini_quota', 503],
    [403, 'gemini_access', 502],
    [404, 'gemini_model', 502],
    [400, 'gemini_request', 502],
    [500, 'gemini_unavailable', 503]
  ];
  for (const [upstreamStatus, code, status] of cases) {
    const client = { models: { async generateContent() {
      throw Object.assign(new Error('private-api-key-and-prompt'), { status: upstreamStatus });
    } } };
    const provider = createGeminiProvider({ model: 'configured-model', client });
    await assert.rejects(
      provider.generate({ messages: [{ role: 'user', parts: [{ text: 'Hello' }] }], tools: [] }),
      error => error.code === code && error.status === status &&
        error.upstreamStatus === upstreamStatus && !error.message.includes('private-api-key-and-prompt')
    );
  }
});

test('Gemini reports an empty model response without exposing internal data', async () => {
  const client = { models: { async generateContent() { return { candidates: [] }; } } };
  const provider = createGeminiProvider({ model: 'configured-model', client });
  await assert.rejects(
    provider.generate({ messages: [{ role: 'user', parts: [{ text: 'Hello' }] }], tools: [] }),
    error => error.code === 'gemini_empty' && error.status === 502
  );
});

test('answers structure questions through the public site inspection tool', async () => {
  let requestCount = 0;
  const provider = {
    async generate({ messages, tools }) {
      assert.ok(tools.some(tool => tool.name === 'inspect_site'));
      if (requestCount++ === 0) return call('inspect_site', {});
      assert.equal(messages.at(-1).parts[0].functionResponse.response.pages[0].route, '/');
      return { parts: [{ text: 'The homepage is at /.' }] };
    }
  };
  const result = await runBlogAssistant({
    provider,
    listPosts,
    inspectSite: async () => ({ pages: [{ route: '/' }] }),
    prompt: 'What pages are on the site?'
  });
  assert.equal(result.message, 'The homepage is at /.');
});
