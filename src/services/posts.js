const SITE_ORIGIN = 'https://arlotech.com.ng';

const text = value => typeof value === 'string' ? value.trim() : '';

/** Only ordinary web URLs can be used as article images. */
export function safeImageUrl(value) {
  const candidate = text(value);
  if (!candidate || /[\u0000-\u001f\u007f\\]/.test(candidate) || candidate.startsWith('//')) return '';
  try {
    const url = new URL(candidate, SITE_ORIGIN);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
    if (candidate.startsWith('/') || !/^[a-z][a-z\d+.-]*:/i.test(candidate)) {
      return url.origin === SITE_ORIGIN ? `${url.pathname}${url.search}${url.hash}` : '';
    }
    return url.href;
  } catch {
    return '';
  }
}

/** Links may also use mail and telephone schemes, but never executable URLs. */
export function safeArticleLink(value) {
  const candidate = text(value);
  if (!candidate || /[\u0000-\u001f\u007f\\]/.test(candidate) || candidate.startsWith('//')) return '';
  if (candidate.startsWith('#')) return candidate;
  if (/^(mailto|tel):/i.test(candidate)) return candidate;
  return safeImageUrl(candidate);
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character]));
}

/** The legacy CMS stores paragraph arrays; its newer editor can retain HTML. */
export function articleContentToHtml(content) {
  if (Array.isArray(content)) {
    return content.filter(paragraph => typeof paragraph === 'string' && paragraph.trim())
      .map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('\n');
  }
  return typeof content === 'string' ? content : '';
}

export function isPublishedPost(post) {
  if (!post || typeof post !== 'object' || Array.isArray(post)) return false;
  if (post.published === false || post.published === 0 || post.published === 'false') return false;
  if (Object.hasOwn(post, 'status')) return text(post.status).toLowerCase() === 'published';
  // Content saved before the status field was introduced was already public.
  return true;
}

function isValidSlug(slug) {
  return Boolean(slug) && slug !== '.' && slug !== '..' && !/[\/\\?#\u0000-\u001f\u007f]/.test(slug);
}

export function normalizePublishedPosts(payload, fallbackPosts = []) {
  if (!Array.isArray(payload)) throw new TypeError('The journal response was not a list.');
  const knownPosts = new Map(fallbackPosts.map(post => [post.slug, post]));
  const seen = new Set();
  return payload.flatMap(item => {
    if (!isPublishedPost(item)) return [];
    const slug = text(item.slug);
    const title = text(item.title);
    if (!isValidSlug(slug) || !title || seen.has(slug)) return [];
    seen.add(slug);
    const known = knownPosts.get(slug);
    // Existing articles without an image field keep their decorative cover.
    // An explicit empty image is an editor's decision and must remain empty.
    const image = Object.hasOwn(item, 'image') ? item.image : item.cover ?? known?.cover;
    const cover = safeImageUrl(image);
    const excerpt = text(item.excerpt);
    const content = Array.isArray(item.content)
      ? item.content.filter(paragraph => typeof paragraph === 'string')
      : text(item.content);
    const rawText = Array.isArray(content) ? content.join(' ') : content.replace(/<[^>]*>/g, ' ');
    const words = rawText.trim().split(/\s+/).filter(Boolean).length;
    return [{
      slug,
      title,
      excerpt,
      category: text(item.category) || 'Journal',
      readTime: text(item.readTime) || `${Math.max(1, Math.ceil(words / 200))} min read`,
      author: text(item.author) || 'Arlotech',
      date: text(item.date),
      updatedDate: text(item.updatedDate) || text(item.updated_at) || text(item.date),
      featured: item.featured === true || item.featured === 1 || item.featured === 'true',
      cover,
      coverAlt: cover ? text(item.imageAlt) || text(item.coverAlt) || (image === known?.cover ? known?.coverAlt : '') || `${title} — article cover` : '',
      introduction: text(item.introduction) || excerpt,
      takeaway: text(item.takeaway),
      content,
      sections: [],
      source: 'api',
    }];
  });
}

export function getPostUrl(postOrSlug) {
  const slug = typeof postOrSlug === 'string' ? postOrSlug : postOrSlug.slug;
  return `/blog/${encodeURIComponent(slug)}`;
}

/**
 * A valid empty response is authoritative. Fallback articles are only used when
 * PHP is unavailable (for example in the static development preview).
 */
export async function loadPublishedPosts({ fetchImpl = globalThis.fetch, fallbackPosts = [], allowFallback = true, signal, timeoutMs = 10000 } = {}) {
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl('/api/posts.php', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`The journal returned HTTP ${response.status}.`);
    const payload = await response.json();
    return { posts: normalizePublishedPosts(payload, fallbackPosts), source: 'api', error: null };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { posts: allowFallback ? fallbackPosts : [], source: allowFallback ? 'fallback' : 'unavailable', error: 'The latest journal articles could not be loaded.' };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
