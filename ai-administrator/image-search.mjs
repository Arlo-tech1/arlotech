// Real, reusable cover photos. Stock provider is optional; public sources are fallback.
// All image selections are reverified against their publisher before saving a draft.
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const OPENVERSE = 'https://api.openverse.org/v1/images/';
const PEXELS = 'https://api.pexels.com/v1/';
const AGENT = 'ArlotechBlogAssistant/1.1 (https://arlotech.com.ng)';
const permittedMime = new Set(['image/jpeg', 'image/png', 'image/webp']);
const permittedLicenses = /^(?:CC0(?: 1\.0)?|Public domain|CC BY(?:-SA)? (?:2\.0|2\.5|3\.0|4\.0))$/i;
const imageHosts = ['upload.wikimedia.org', 'live.staticflickr.com', 'cdn.stocksnap.io'];

function fail(status, message) { return Object.assign(new Error(message), { status }); }
function plainText(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/&(?:amp|quot|lt|gt|nbsp|#39);/g, entity => ({
    '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&#39;': "'"
  }[entity] || '')).replace(/\s+/g, ' ').trim().slice(0, 220);
}
function hostIs(value, hosts) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && hosts.includes(url.hostname) &&
      !url.username && !url.password && !url.port;
  } catch { return false; }
}
function photoSize(image) {
  return Number.isFinite(image.width) && image.width >= 750 &&
    Number.isFinite(image.height) && image.height >= 400 &&
    image.width / image.height >= 1.17;
}
function cleanQuery(query) {
  if (typeof query !== 'string' || query.trim().length < 3 || query.length > 100) {
    throw fail(400, 'Enter 3 to 100 characters describing the photograph you want.');
  }
  return query.trim();
}
async function getJson(url, fetchImpl, { headers = {}, timeout = 6500 } = {}) {
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { Accept: 'application/json', 'User-Agent': AGENT, ...headers },
      signal: AbortSignal.timeout(timeout)
    });
  } catch {
    throw fail(503, 'A photo provider is unavailable.');
  }
  if (!response.ok) throw fail(503, 'A photo provider did not respond successfully.');
  const data = await response.json().catch(() => null);
  if (!data || typeof data !== 'object') throw fail(503, 'A photo provider returned an invalid response.');
  return data;
}

export function normalizeCommonsPhoto(page) {
  const info = page?.imageinfo?.[0];
  const metadata = info?.extmetadata || {};
  const license = plainText(metadata.LicenseShortName?.value);
  const credit = plainText(metadata.Artist?.value);
  const url = info?.thumburl || info?.url;
  const originalUrl = info?.url;
  const sourceUrl = info?.descriptionurl;
  const fileTitle = page?.title;
  const licenseUrl = metadata.LicenseUrl?.value || '';
  if (!fileTitle?.startsWith('File:') || fileTitle.length > 300 ||
      !permittedMime.has(info?.mime) || !permittedLicenses.test(license) ||
      !hostIs(url, ['upload.wikimedia.org']) ||
      !hostIs(originalUrl, ['upload.wikimedia.org']) ||
      !hostIs(sourceUrl, ['commons.wikimedia.org']) ||
      (licenseUrl && !hostIs(licenseUrl, ['creativecommons.org'])) ||
      !photoSize({ width: info?.width, height: info?.height })) return null;
  const title = plainText(fileTitle.slice(5).replace(/\.\w{2,5}$/, '').replace(/_/g, ' '));
  return { fileTitle, title: title || 'Photo', url, thumbnail: url, sourceUrl,
    creator: credit || 'Creator not listed', license, licenseUrl,
    width: info.width, height: info.height, provider: 'Wikimedia Commons',
    alt: title || 'Photograph' };
}

export function normalizePexelsPhoto(image) {
  const id = image?.id;
  const url = image?.src?.large || image?.src?.large2x;
  const thumbnail = image?.src?.medium || url;
  if (!Number.isSafeInteger(id) || id < 1 || !photoSize(image) ||
      !hostIs(url, ['images.pexels.com']) ||
      !hostIs(thumbnail, ['images.pexels.com']) ||
      !hostIs(image.url, ['www.pexels.com']) ||
      !new URL(image.url).pathname.startsWith('/photo/')) return null;
  const title = plainText(image.alt) || 'Stock photograph';
  return {
    fileTitle: 'Pexels:' + id, title, alt: title, url, thumbnail,
    sourceUrl: image.url, creator: plainText(image.photographer) || 'Pexels photographer',
    license: 'Pexels License', licenseUrl: 'https://www.pexels.com/license/',
    width: image.width, height: image.height, provider: 'Pexels'
  };
}

export function normalizeOpenversePhoto(image) {
  const id = image?.id;
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id) ||
      image.mature === true || !photoSize(image) ||
      !hostIs(image.url, imageHosts) ||
      !hostIs(image.thumbnail, ['api.openverse.org', ...imageHosts]) ||
      !hostIs(image.foreign_landing_url, ['www.flickr.com', 'flickr.com', 'commons.wikimedia.org', 'stocksnap.io', 'www.stocksnap.io'])) return null;
  const licenseKey = String(image.license || '').toLowerCase();
  if (!['by', 'by-sa', 'cc0'].includes(licenseKey)) return null;
  const version = String(image.license_version || (licenseKey === 'cc0' ? '1.0' : '4.0'));
  if (!/^(?:1\.0|2\.0|2\.5|3\.0|4\.0)$/.test(version)) return null;
  const license = licenseKey === 'cc0' ? 'CC0 1.0' : 'CC ' + licenseKey.toUpperCase() + ' ' + version;
  const title = plainText(image.title) || 'Photograph';
  return {
    fileTitle: 'Openverse:' + id, title, alt: title, url: image.url,
    thumbnail: image.thumbnail, sourceUrl: image.foreign_landing_url,
    creator: plainText(image.creator) || 'Creator not listed',
    license, licenseUrl: image.license_url || '',
    width: image.width, height: image.height, provider: 'Openverse',
    tags: Array.isArray(image.tags) ? image.tags.slice(0, 12).map(tag => plainText(tag?.name || '')) : []
  };
}

async function queryCommons(parameters, fetchImpl, timeout = 6500) {
  const url = new URL(COMMONS);
  for (const [key, value] of Object.entries(parameters)) url.searchParams.set(key, String(value));
  url.searchParams.set('action', 'query');
  url.searchParams.set('format', 'json');
  url.searchParams.set('formatversion', '2');
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|size|mime|extmetadata');
  url.searchParams.set('iiurlwidth', '1280');
  url.searchParams.set('iiextmetadatafilter', 'Artist|LicenseShortName|LicenseUrl');
  const data = await getJson(url.href, fetchImpl, { timeout });
  if (data.error) throw fail(503, 'Wikimedia photo search was unavailable.');
  return Array.isArray(data.query?.pages) ? data.query.pages : [];
}
async function searchCommons(query, fetchImpl, fast) {
  const pages = await queryCommons({
    generator: 'search', gsrsearch: query, gsrnamespace: 6, gsrlimit: fast ? 30 : 50
  }, fetchImpl, fast ? 4300 : 6500);
  return pages.map(normalizeCommonsPhoto).filter(Boolean);
}
async function searchPexels(query, fetchImpl, apiKey, fast) {
  const url = new URL('search', PEXELS);
  url.searchParams.set('query', query);
  url.searchParams.set('orientation', 'landscape');
  url.searchParams.set('per_page', fast ? '12' : '24');
  const data = await getJson(url.href, fetchImpl, { headers: { Authorization: apiKey }, timeout: fast ? 4300 : 6500 });
  return (Array.isArray(data.photos) ? data.photos : []).map(normalizePexelsPhoto).filter(Boolean);
}
async function searchOpenverse(query, fetchImpl) {
  const url = new URL(OPENVERSE);
  url.searchParams.set('q', query);
  url.searchParams.set('page_size', '30');
  url.searchParams.set('category', 'photograph');
  url.searchParams.set('license_type', 'commercial,modification');
  const data = await getJson(url.href, fetchImpl, { timeout: 3800 });
  return (Array.isArray(data.results) ? data.results : []).map(normalizeOpenversePhoto).filter(Boolean);
}
function relevance(photo, query) {
  const terms = query.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter(word => !['the', 'and', 'for', 'with', 'from', 'that', 'your', 'design', 'photo', 'image'].includes(word)) || [];
  const text = [photo.title, photo.alt, ...(photo.tags || [])].join(' ').toLowerCase();
  const matched = terms.filter(word => text.includes(word)).length;
  const bad = /\b(?:logo|icon|diagram|illustration|poster|vector|chart|screenshot|banner|watermark)\b/i.test(photo.title) ? 8 : 0;
  const stock = photo.provider === 'Pexels' ? 8 : photo.provider === 'Openverse' ? 3 : 0;
  const size = Math.min(3, Math.floor((photo.width * photo.height) / 2_000_000));
  return matched * 4 + stock + size - bad;
}

export async function searchWebImages(query, { fetchImpl = fetch, pexelsApiKey = process.env.PEXELS_API_KEY, fast = false } = {}) {
  const phrase = cleanQuery(query);
  const tasks = [
    searchCommons(phrase, fetchImpl, fast),
    ...(pexelsApiKey ? [searchPexels(phrase, fetchImpl, pexelsApiKey, fast)] : []),
    ...(!fast ? [searchOpenverse(phrase, fetchImpl)] : [])
  ];
  const settled = await Promise.allSettled(tasks);
  const photos = settled.flatMap(item => item.status === 'fulfilled' ? item.value : []);
  if (!photos.length && settled.every(item => item.status === 'rejected')) {
    throw fail(503, 'Photo services are temporarily unavailable. Try again or use different keywords.');
  }
  const distinct = new Map();
  for (const photo of photos) if (!distinct.has(photo.sourceUrl)) distinct.set(photo.sourceUrl, photo);
  return [...distinct.values()].sort((a, b) => relevance(b, phrase) - relevance(a, phrase)).slice(0, 12);
}

export async function verifyWebImage(fileTitle, { fetchImpl = fetch, pexelsApiKey = process.env.PEXELS_API_KEY } = {}) {
  if (typeof fileTitle !== 'string') throw fail(400, 'Choose a photo from the search results.');
  let photo;
  if (/^File:[^#|?]{5,250}$/i.test(fileTitle)) {
    const pages = await queryCommons({ titles: fileTitle }, fetchImpl);
    photo = pages.map(normalizeCommonsPhoto).find(item => item?.fileTitle === fileTitle);
  } else if (/^Pexels:[1-9]\d{0,14}$/.test(fileTitle) && pexelsApiKey) {
    const url = new URL('photos/' + fileTitle.slice(7), PEXELS);
    const data = await getJson(url.href, fetchImpl, { headers: { Authorization: pexelsApiKey } });
    photo = normalizePexelsPhoto(data);
    if (photo?.fileTitle !== fileTitle) photo = null;
  } else if (/^Openverse:[a-f0-9-]{36}$/i.test(fileTitle)) {
    const url = new URL(fileTitle.slice(10) + '/', OPENVERSE);
    const data = await getJson(url.href, fetchImpl, { timeout: 6500 });
    photo = normalizeOpenversePhoto(data);
    if (photo?.fileTitle !== fileTitle) photo = null;
  } else throw fail(400, 'Select a photo returned by the search.');
  if (!photo) throw fail(409, 'This photo could not be verified for reuse. Choose another.');
  return photo;
}
