const cleanText = value => typeof value === 'string' ? value.trim() : '';
const characterCount = value => Array.from(value).length;

export class ReviewSubmissionError extends Error {
  constructor(message, { status = 0, fields = {} } = {}) {
    super(message);
    this.name = 'ReviewSubmissionError';
    this.status = status;
    this.fields = fields;
  }
}

/** Whitelist public fields: visitors cannot choose a moderation status. */
export function validateReviewInput(input = {}) {
  const name = cleanText(input.name);
  const business = cleanText(input.business);
  const quote = cleanText(input.quote);
  const rating = !['string', 'number'].includes(typeof input.rating) || input.rating === '' ? NaN : Number(input.rating);
  const fields = {};
  if (!name) fields.name = 'Please enter your name.';
  else if (characterCount(name) > 100 || new TextEncoder().encode(name).length > 100) fields.name = 'Please use a shorter name.';
  if (characterCount(business) > 120 || new TextEncoder().encode(business).length > 120) fields.business = 'Please use a shorter business name.';
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) fields.rating = 'Please choose a rating from 1 to 5 stars.';
  if (characterCount(quote) < 10) fields.quote = 'Please write at least 10 characters about your experience.';
  else if (characterCount(quote) > 1200) fields.quote = 'Please keep your review within 1,200 characters.';
  return { fields, payload: { name, business, quote, rating, website: cleanText(input.website) } };
}

export async function submitClientReview(input, { fetchImpl = globalThis.fetch, signal, timeoutMs = 12000 } = {}) {
  const { fields, payload } = validateReviewInput(input);
  if (Object.keys(fields).length) throw new ReviewSubmissionError('Please check the highlighted fields.', { fields });
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort(signal?.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const response = await fetchImpl('/api/reviews.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'omit',
      cache: 'no-store',
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    let data;
    try { data = await response.json(); } catch { data = null; }
    if (response.status === 429) throw new ReviewSubmissionError('Too many reviews have been sent recently. Please wait a little while and try again.', { status: 429 });
    if (!response.ok) {
      const message = response.status === 400 && typeof data?.error === 'string'
        ? data.error.slice(0, 300)
        : 'Your review could not be sent. Please try again in a moment.';
      throw new ReviewSubmissionError(message, { status: response.status });
    }
    if (data?.success !== true) throw new ReviewSubmissionError('We couldn’t confirm that your review was received. Please try again in a moment.');
    return { success: true };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (timedOut) throw new ReviewSubmissionError('The request took too long. Please check your connection and try again.');
    if (error instanceof ReviewSubmissionError) throw error;
    throw new ReviewSubmissionError('Your review could not be sent. Please check your connection and try again.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
