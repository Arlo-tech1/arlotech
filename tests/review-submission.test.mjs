import test from 'node:test';
import assert from 'node:assert/strict';
import { ReviewSubmissionError, submitClientReview, validateReviewInput } from '../src/services/reviewSubmission.js';

const validReview = { name: 'Client name', business: 'Example business', quote: 'The project was clear and well delivered.', rating: '4', website: '' };
const response = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('a client must actively choose an integer rating from 1 to 5', () => {
  for (const rating of ['', undefined, null, 0, 6, 2.5, true, [], 'excellent']) {
    assert.ok(validateReviewInput({ ...validReview, rating }).fields.rating);
  }
  for (const rating of [1, 2, 3, 4, 5, '1', '5']) {
    assert.equal(validateReviewInput({ ...validReview, rating }).fields.rating, undefined);
  }
});

test('validation trims text and enforces the public endpoint limits', () => {
  assert.ok(validateReviewInput({ ...validReview, name: '   ' }).fields.name);
  assert.ok(validateReviewInput({ ...validReview, name: 'n'.repeat(101) }).fields.name);
  assert.ok(validateReviewInput({ ...validReview, business: 'b'.repeat(121) }).fields.business);
  assert.ok(validateReviewInput({ ...validReview, quote: 'Too short' }).fields.quote);
  assert.ok(validateReviewInput({ ...validReview, quote: 'q'.repeat(1201) }).fields.quote);
  const result = validateReviewInput({ ...validReview, name: '  Client name  ', business: '', quote: '  A thoughtful, useful project.  ' });
  assert.deepEqual(result.fields, {});
  assert.equal(result.payload.name, 'Client name');
  assert.equal(result.payload.quote, 'A thoughtful, useful project.');
  assert.equal(result.payload.business, '');
});

test('the request uses no credentials and never accepts a client moderation status', async () => {
  let request;
  const result = await submitClientReview({ ...validReview, status: 'approved', id: 'client-selected-id' }, {
    fetchImpl: async (url, options) => { request = { url, options }; return response(201, { success: true }); },
  });
  assert.deepEqual(result, { success: true });
  assert.equal(request.url, '/api/reviews.php');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.credentials, 'omit');
  assert.equal(request.options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(request.options.body), { ...validReview, rating: 4 });
});

test('invalid local input is rejected before sending a request', async () => {
  let sent = false;
  await assert.rejects(submitClientReview({ ...validReview, rating: '' }, {
    fetchImpl: async () => { sent = true; return response(201, { success: true }); },
  }), error => error instanceof ReviewSubmissionError && Boolean(error.fields.rating));
  assert.equal(sent, false);
});

test('rate limits and server errors are shown without automatic retries', async () => {
  let requests = 0;
  await assert.rejects(submitClientReview(validReview, {
    fetchImpl: async () => { requests++; return response(429, { error: 'Rate limited' }); },
  }), error => error.status === 429 && /wait/.test(error.message));
  assert.equal(requests, 1);
  await assert.rejects(submitClientReview(validReview, { fetchImpl: async () => response(400, { error: 'Please check your review.' }) }), /Please check your review/);
  await assert.rejects(submitClientReview(validReview, { fetchImpl: async () => response(500, { error: 'Internal server information' }) }), /could not be sent/);
});

test('success requires an explicit API confirmation and network failures remain recoverable', async () => {
  await assert.rejects(submitClientReview(validReview, { fetchImpl: async () => response(200, {}) }), /couldn’t confirm/);
  await assert.rejects(submitClientReview(validReview, { fetchImpl: async () => { throw new TypeError('Offline'); } }), /check your connection/);
});

test('requests time out and component cancellation remains distinct', async () => {
  const stalledFetch = async (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });
  await assert.rejects(submitClientReview(validReview, { fetchImpl: stalledFetch, timeoutMs: 2 }), /took too long/);
  const controller = new AbortController();
  const pending = submitClientReview(validReview, { fetchImpl: stalledFetch, signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});

test('the honeypot is sent to the existing server without creating publish controls', async () => {
  let body;
  await submitClientReview({ ...validReview, website: 'bot-filled' }, {
    fetchImpl: async (_url, options) => { body = JSON.parse(options.body); return response(201, { success: true }); },
  });
  assert.equal(body.website, 'bot-filled');
  assert.equal(Object.hasOwn(body, 'status'), false);
});
