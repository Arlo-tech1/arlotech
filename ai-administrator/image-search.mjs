// Real blog-cover photography from Pexels and Pixabay only.
// Keys are server-side. Pixabay previews are transient; selected photos are copied
// to the website uploads directory because Pixabay disallows permanent hotlinking.
import { createHash } from 'node:crypto';
import { lstat, mkdir, realpath, stat, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

const PEXELS = 'https://api.pexels.com/v1/';
const PIXABAY = 'https://pixabay.com/api/';
const AGENT = 'ArlotechBlogAssistant/2.0 (https://arlotech.com.ng)';
const PIXABAY_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const pixabayCache = new Map();

function fail(status, message) { return Object.assign(new Error(message), { status }); }
function plainText(value) {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/&(?:amp|quot|lt|gt|nbsp|#39);/g, entity => ({
    '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&#39;': "'"
  }[entity] || '')).replace(/\s+/g, ' ').trim().slice(0, 220);
}
function hostAllowed(value, hosts, prefix = '/') {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && hosts.includes(url.hostname) &&
      !url.username && !url.password && !url.port && url.pathname.startsWith(prefix);
  } catch { return false; }
}
function cleanQuery(query) {
  if (typeof query !== 'string' || query.trim().length < 3 || query.length > 100) {
    throw fail(400, 'Enter 3 to 100 characters describing the photo you want.');
  }
  return query.trim();
}
function validDimensions(image) {
  return Number.isFinite(image?.width) && image.width >= 750 &&
    Number.isFinite(image?.height) && image.height >= 400 &&
    image.width / image.height >= 1.12;
}
function validId(id) { return Number.isSafeInteger(id) && id > 0; }

export function normalizePexelsPhoto(image) {
  const url = image?.src?.large2x || image?.src?.large;
  const thumbnail = image?.src?.medium || url;
  if (!validId(image?.id) || !validDimensions(image) ||
      !hostAllowed(url, ['images.pexels.com'], '/photos/') ||
      !hostAllowed(thumbnail, ['images.pexels.com'], '/photos/') ||
      !hostAllowed(image.url, ['www.pexels.com'], '/photo/')) return null;
  const title = plainText(image.alt) || 'Stock photograph';
  return { fileTitle: 'Pexels:' + image.id, title, alt: title,
    url, thumbnail, sourceUrl: image.url,
    creator: plainText(image.photographer) || 'Pexels photographer',
    license: 'Pexels License', licenseUrl: 'https://www.pexels.com/license/',
    width: image.width, height: image.height, provider: 'Pexels',
    tags: [] };
}
export function normalizePixabayPhoto(image) {
  const url = image?.largeImageURL || image?.webformatURL;
  const thumbnail = image?.webformatURL || image?.previewURL;
  if (!validId(image?.id) || image.type !== 'photo' ||
      !validDimensions({ width: image.imageWidth, height: image.imageHeight }) ||
      !hostAllowed(url, ['pixabay.com'], '/get/') &&
        !hostAllowed(url, ['cdn.pixabay.com'], '/photo/') ||
      !hostAllowed(thumbnail, ['pixabay.com'], '/get/') &&
        !hostAllowed(thumbnail, ['cdn.pixabay.com'], '/photo/') ||
      !hostAllowed(image.pageURL, ['pixabay.com'])) return null;
  const title = plainText(image.tags) || 'Stock photograph';
  return { fileTitle: 'Pixabay:' + image.id, title, alt: title,
    url, thumbnail, sourceUrl: image.pageURL,
    creator: plainText(image.user) || 'Pixabay contributor',
    license: 'Pixabay Content License', licenseUrl: 'https://pixabay.com/service/license-summary/',
    width: image.imageWidth, height: image.imageHeight, provider: 'Pixabay',
    tags: String(image.tags || '').split(',').slice(0, 12).map(tag => plainText(tag)) };
}
async function getJson(url, fetchImpl, { headers = {}, timeout = 7000 } = {}) {
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { Accept: 'application/json', 'User-Agent': AGENT, ...headers },
      signal: AbortSignal.timeout(timeout)
    });
  } catch { throw fail(503, 'The photo provider could not be reached. Try again.'); }
  if (response.status === 429) throw fail(503, 'The photo provider rate limit was reached.');
  if (!response.ok) throw fail(503, 'The photo provider returned an error.');
  const data = await response.json().catch(() => null);
  if (!data || typeof data !== 'object') throw fail(503, 'The photo provider returned an invalid response.');
  return data;
}
async function searchPexels(query, fetchImpl, apiKey, fast) {
  const url = new URL('search', PEXELS);
  url.searchParams.set('query', query);
  url.searchParams.set('orientation', 'landscape');
  url.searchParams.set('per_page', fast ? '14' : '30');
  const data = await getJson(url.href, fetchImpl, {
    headers: { Authorization: apiKey }, timeout: fast ? 4700 : 7000
  });
  return (Array.isArray(data.photos) ? data.photos : []).map(normalizePexelsPhoto).filter(Boolean);
}
async function searchPixabay(query, fetchImpl, apiKey, fast) {
  const key = (fast ? 'fast:' : 'full:') + query.toLowerCase();
  const cached = pixabayCache.get(key);
  if (cached && Date.now() - cached.at < PIXABAY_TTL_MS) return cached.photos;
  const url = new URL(PIXABAY);
  url.searchParams.set('key', apiKey);
  url.searchParams.set('q', query);
  url.searchParams.set('image_type', 'photo');
  url.searchParams.set('orientation', 'horizontal');
  url.searchParams.set('safesearch', 'true');
  url.searchParams.set('per_page', fast ? '20' : '40');
  const data = await getJson(url.href, fetchImpl, { timeout: fast ? 4700 : 7000 });
  const photos = (Array.isArray(data.hits) ? data.hits : []).map(normalizePixabayPhoto).filter(Boolean);
  if (pixabayCache.size >= 120) pixabayCache.delete(pixabayCache.keys().next().value);
  pixabayCache.set(key, { at: Date.now(), photos });
  return photos;
}
function relevance(photo, query) {
  const terms = query.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter(word =>
    !['the', 'and', 'for', 'with', 'from', 'that', 'your', 'photo', 'picture', 'image'].includes(word)) || [];
  const label = [photo.title, photo.alt, ...(photo.tags || [])].join(' ').toLowerCase();
  const matches = terms.filter(word => label.includes(word)).length;
  const unrelated = /\b(?:watermark|logo|icon|diagram|poster|vector|chart|screenshot|clipart)\b/i.test(label) ? 9 : 0;
  const resolution = Math.min(4, Math.floor((photo.width * photo.height) / 2_000_000));
  return matches * 5 + resolution - unrelated;
}
export async function searchWebImages(query, {
  fetchImpl = fetch, pexelsApiKey = process.env.PEXELS_API_KEY,
  pixabayApiKey = process.env.PIXABAY_API_KEY, fast = false
} = {}) {
  const phrase = cleanQuery(query);
  const services = [
    ...(pexelsApiKey ? [searchPexels(phrase, fetchImpl, pexelsApiKey, fast)] : []),
    ...(pixabayApiKey ? [searchPixabay(phrase, fetchImpl, pixabayApiKey, fast)] : [])
  ];
  if (!services.length) throw fail(503, 'Configure PEXELS_API_KEY or PIXABAY_API_KEY on the server to search photos.');
  const responses = await Promise.allSettled(services);
  const photos = responses.flatMap(result => result.status === 'fulfilled' ? result.value : []);
  if (!photos.length && responses.every(result => result.status === 'rejected')) {
    throw fail(503, 'Pexels and Pixabay are unavailable. Check the API keys, limits and connection.');
  }
  const unique = new Map();
  for (const photo of photos) if (!unique.has(photo.fileTitle)) unique.set(photo.fileTitle, photo);
  return [...unique.values()].sort((a, b) => relevance(b, phrase) - relevance(a, phrase)).slice(0, 16);
}

export async function verifyWebImage(fileTitle, {
  fetchImpl = fetch, pexelsApiKey = process.env.PEXELS_API_KEY,
  pixabayApiKey = process.env.PIXABAY_API_KEY
} = {}) {
  let photo = null;
  if (/^Pexels:[1-9]\d{0,14}$/.test(fileTitle) && pexelsApiKey) {
    const url = new URL('photos/' + fileTitle.slice(7), PEXELS);
    const data = await getJson(url.href, fetchImpl, { headers: { Authorization: pexelsApiKey } });
    photo = normalizePexelsPhoto(data);
  } else if (/^Pixabay:[1-9]\d{0,14}$/.test(fileTitle) && pixabayApiKey) {
    const url = new URL(PIXABAY);
    url.searchParams.set('key', pixabayApiKey);
    url.searchParams.set('id', fileTitle.slice(8));
    const data = await getJson(url.href, fetchImpl);
    photo = (Array.isArray(data.hits) ? data.hits : []).map(normalizePixabayPhoto)
      .find(item => item?.fileTitle === fileTitle);
  } else throw fail(400, 'Choose a photo from Pexels or Pixabay. Check the configured API keys.');
  if (!photo || photo.fileTitle !== fileTitle) throw fail(409, 'This photo cannot be verified. Choose another image.');
  return photo;
}

function imageExtension(bytes) {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (bytes.length > 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}
async function downloadPixabayImage(url, fetchImpl) {
  for (let hop = 0; hop < 3; hop++) {
    if (!hostAllowed(url, ['pixabay.com'], '/get/') &&
        !hostAllowed(url, ['cdn.pixabay.com'], '/photo/')) throw fail(502, 'Photo source redirect was not trusted.');
    let response;
    try {
      response = await fetchImpl(url, {
        redirect: 'manual', headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(12000)
      });
    } catch { throw fail(503, 'Could not download the selected Pixabay image.'); }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers?.get('location');
      if (!location) throw fail(502, 'The image provider gave an invalid redirect.');
      url = new URL(location, url).href;
      continue;
    }
    if (!response.ok || !String(response.headers?.get('content-type') || '').toLowerCase().startsWith('image/')) {
      throw fail(502, 'The image provider did not return an image.');
    }
    const declaredLength = Number(response.headers?.get('content-length') || 0);
    if (declaredLength > MAX_IMAGE_BYTES) throw fail(413, 'The selected photo is too large.');
    if (!response.body?.getReader) throw fail(502, 'The photo provider did not return a readable image.');
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_IMAGE_BYTES) {
          await reader.cancel();
          throw fail(413, 'The selected photo is too large.');
        }
        chunks.push(Buffer.from(value));
      }
    } finally { reader.releaseLock(); }
    const bytes = Buffer.concat(chunks);
    const extension = imageExtension(bytes);
    if (!extension) throw fail(415, 'The downloaded photo format is unsupported.');
    return { bytes, extension };
  }
  throw fail(502, 'Too many redirects while downloading the selected image.');
}
export async function persistPixabayImage(photo, { siteRoot, fetchImpl = fetch } = {}) {
  if (photo?.provider !== 'Pixabay' || !/^Pixabay:[1-9]\d{0,14}$/.test(photo.fileTitle || '')) {
    throw fail(400, 'Only a verified Pixabay photograph can be saved.');
  }
  if (typeof siteRoot !== 'string' || !siteRoot) throw fail(500, 'Image storage is not configured.');
  const directory = resolve(siteRoot, 'uploads');
  await mkdir(directory, { recursive: true });
  const directoryStat = await lstat(directory);
  const realSiteRoot = await realpath(siteRoot);
  const realUploads = await realpath(directory);
  if (directoryStat.isSymbolicLink() || !directoryStat.isDirectory() ||
      !realUploads.startsWith(realSiteRoot + sep)) throw fail(500, 'Upload directory is not safe.');
  const { bytes, extension } = await downloadPixabayImage(photo.url, fetchImpl);
  const digest = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const filename = 'arlotech-pixabay-' + photo.fileTitle.slice(8) + '-' + digest + '.' + extension;
  const filePath = resolve(directory, filename);
  try {
    await writeFile(filePath, bytes, { flag: 'wx', mode: 0o644 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const existing = await stat(filePath);
    if (!existing.isFile() || existing.size !== bytes.length) throw fail(500, 'Existing photo file is not valid.');
  }
  return { ...photo, url: '/uploads/' + filename };
}
