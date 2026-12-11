import test from 'node:test';
import assert from 'node:assert/strict';
import { blogPosts } from '../src/data/blog.js';
import {
  articleContentToHtml,
  getPostUrl,
  loadPublishedPosts,
  normalizePublishedPosts,
  safeArticleLink,
  safeImageUrl,
} from '../src/services/posts.js';

const seed = {
  slug: 'existing-article', title: 'Old preview title', excerpt: 'Old preview summary',
  cover: '/previews/hof.webp', coverAlt: 'The saved website cover',
  sections: [{ title: 'Old preview section' }],
};
const serverPost = { slug: 'existing-article', title: 'The edited title', content: ['A newly saved paragraph.'] };
const response = data => ({ ok: true, status: 200, json: async () => data });

test('all six existing journal routes remain available in the offline collection', () => {
  const originalSlugs = [
    'professional-website-doubles-credibility',
    'why-small-business-needs-website-2026',
    '10-seo-tips-that-work',
    'choosing-right-domain-name',
    'website-speed-matters',
    'ai-tools-every-entrepreneur-should-know',
  ];
  const currentSlugs = blogPosts.map(post => post.slug);
  for (const slug of originalSlugs) assert.ok(currentSlugs.includes(slug), slug);
  assert.equal(new Set(currentSlugs).size, currentSlugs.length);
  assert.ok(blogPosts.every(post => post.source === 'fallback' && post.sections.length > 0));
});

test('a successful empty CMS response never restores starter articles', async () => {
  let requested;
  const result = await loadPublishedPosts({
    fallbackPosts: [seed],
    fetchImpl: async (url, options) => { requested = { url, options }; return response([]); },
  });
  assert.equal(result.source, 'api');
  assert.deepEqual(result.posts, []);
  assert.equal(result.error, null);
  assert.equal(requested.url, '/api/posts.php');
  assert.equal(requested.options.cache, 'no-store');
  assert.equal(requested.options.credentials, 'same-origin');
});

test('server edits replace seed content and new slugs appear without a code change', () => {
  const posts = normalizePublishedPosts([
    serverPost,
    { slug: 'a-brand-new-post', title: 'A new article', content: '<h2>Fresh content</h2><p>New copy</p>', category: 'Studio notes', featured: true },
  ], [seed]);
  assert.equal(posts.length, 2);
  assert.equal(posts[0].title, serverPost.title);
  assert.equal(posts[0].excerpt, '');
  assert.deepEqual(posts[0].content, serverPost.content);
  assert.deepEqual(posts[0].sections, []);
  assert.equal(posts[0].source, 'api');
  assert.equal(posts[1].slug, 'a-brand-new-post');
  assert.equal(posts[1].category, 'Studio notes');
  assert.equal(posts[1].featured, true);
});

test('drafts are excluded while legacy posts without a status remain published', () => {
  const payload = [
    serverPost,
    { ...serverPost, slug: 'live', status: 'published' },
    { ...serverPost, slug: 'draft', status: 'draft' },
    { ...serverPost, slug: 'private', status: 'private' },
    { ...serverPost, slug: 'unpublished', published: false },
    { ...serverPost, slug: 'unpublished-string', published: 'false' },
  ];
  assert.deepEqual(normalizePublishedPosts(payload).map(post => post.slug), ['existing-article', 'live']);
});

test('missing images can use a known cover but explicitly clearing an image is respected', () => {
  const preserved = normalizePublishedPosts([serverPost], [seed])[0];
  const cleared = normalizePublishedPosts([{ ...serverPost, image: '' }], [seed])[0];
  const edited = normalizePublishedPosts([{ ...serverPost, image: 'uploads/new-cover.png', imageAlt: 'The updated cover' }], [seed])[0];
  assert.equal(preserved.cover, seed.cover);
  assert.equal(preserved.coverAlt, seed.coverAlt);
  assert.equal(cleared.cover, '');
  assert.equal(cleared.coverAlt, '');
  assert.equal(edited.cover, '/uploads/new-cover.png');
  assert.equal(edited.coverAlt, 'The updated cover');
});

test('images and links reject executable URLs, control characters, and protocol-relative URLs', () => {
  for (const candidate of ['javascript:alert(1)', 'data:image/svg+xml,<svg/onload=alert(1)>', 'vbscript:run()', 'java\nscript:alert(1)', '//example.com/photo.jpg', '\\example.com\\photo.jpg', 'https://name:password@example.com/photo.jpg']) {
    assert.equal(safeImageUrl(candidate), '', candidate);
    assert.equal(safeArticleLink(candidate), '', candidate);
  }
  assert.equal(safeImageUrl('/uploads/photo.png'), '/uploads/photo.png');
  assert.equal(safeImageUrl('https://images.example.com/photo.jpg'), 'https://images.example.com/photo.jpg');
  assert.equal(safeArticleLink('/work'), '/work');
  assert.equal(safeArticleLink('#next-section'), '#next-section');
  assert.equal(safeArticleLink('mailto:hello@example.com'), 'mailto:hello@example.com');
  assert.equal(safeArticleLink('tel:+2348000000000'), 'tel:+2348000000000');
});

test('legacy paragraph arrays are escaped as text, while HTML strings are passed to the shared sanitizer', () => {
  assert.equal(articleContentToHtml(['<img src=x onerror=alert(1)>', 'A & B', null]), '<p>&lt;img src=x onerror=alert(1)&gt;</p>\n<p>A &amp; B</p>');
  assert.equal(articleContentToHtml('<h2>Heading</h2><p>Article</p>'), '<h2>Heading</h2><p>Article</p>');
  assert.equal(articleContentToHtml({ unexpected: true }), '');
});

test('malformed or duplicate records cannot produce unsafe or ambiguous article routes', () => {
  const posts = normalizePublishedPosts([
    null, {}, { slug: '../admin', title: 'Bad route' }, { slug: 'article?admin=1', title: 'Bad query' },
    serverPost, { ...serverPost, title: 'Duplicate' },
    { slug: 'custom topic', title: 'An encoded route', content: [] },
  ]);
  assert.deepEqual(posts.map(post => post.slug), ['existing-article', 'custom topic']);
  assert.equal(getPostUrl(posts[1]), '/blog/custom%20topic');
});

test('network, non-JSON, and failed HTTP responses fall back without discarding supplied seed routes', async () => {
  const fallbacks = [seed];
  const failures = [
    async () => { throw new TypeError('Offline'); },
    async () => ({ ok: false, status: 503 }),
    async () => ({ ok: true, json: async () => { throw new SyntaxError('HTML development server'); } }),
    async () => response({ error: 'Invalid response' }),
  ];
  for (const fetchImpl of failures) {
    const result = await loadPublishedPosts({ fetchImpl, fallbackPosts: fallbacks });
    assert.equal(result.source, 'fallback');
    assert.strictEqual(result.posts, fallbacks);
    assert.ok(result.error);
  }
});

test('a stalled request times out into fallback, but caller cancellation does not publish fallback state', async () => {
  const waitingFetch = async (_url, { signal }) => new Promise((_resolve, reject) => {
    if (signal.aborted) reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });
  const timedOut = await loadPublishedPosts({ fetchImpl: waitingFetch, fallbackPosts: [seed], timeoutMs: 2 });
  assert.equal(timedOut.source, 'fallback');
  const caller = new AbortController();
  const promise = loadPublishedPosts({ fetchImpl: waitingFetch, fallbackPosts: [seed], signal: caller.signal });
  caller.abort();
  await assert.rejects(promise, { name: 'AbortError' });
});

test('production failures cannot restore starter content that may have been unpublished', async () => {
  const result = await loadPublishedPosts({
    fetchImpl: async () => { throw new TypeError('Offline'); },
    fallbackPosts: [seed],
    allowFallback: false,
  });
  assert.equal(result.source, 'unavailable');
  assert.deepEqual(result.posts, []);
  assert.ok(result.error);
});
