// Server-side search for real, reusable photos. No image generation or scraping.
const API_URL = 'https://commons.wikimedia.org/w/api.php';
const AGENT = 'ArlotechBlogAssistant/1.0 (https://arlotech.com.ng)';
const permittedMime = new Set(['image/jpeg', 'image/png', 'image/webp']);
const permittedLicenses = /^(?:CC0(?: 1\.0)?|Public domain|Public Domain|CC BY(?:-SA)? (?:2\.0|2\.5|3\.0|4\.0))$/i;

function fail(status, message) {
  return Object.assign(new Error(message), { status });
}

function plainText(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/&(?:amp|quot|lt|gt|nbsp|#39);/g, entity => ({
    '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&#39;': "'"
  }[entity] || '')).replace(/\s+/g, ' ').trim().slice(0, 220);
}

function exactHttpsHost(value, host) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === host && !url.username && !url.password;
  } catch {
    return false;
  }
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
      !permittedMime.has(info?.mime) ||
      !permittedLicenses.test(license) ||
      !exactHttpsHost(url, 'upload.wikimedia.org') ||
      !exactHttpsHost(originalUrl, 'upload.wikimedia.org') ||
      !exactHttpsHost(sourceUrl, 'commons.wikimedia.org') ||
      (licenseUrl && !exactHttpsHost(licenseUrl, 'creativecommons.org')) ||
      !Number.isFinite(info?.width) || info.width < 650 ||
      !Number.isFinite(info?.height) || info.height < 360) return null;
  const title = plainText(fileTitle.slice(5).replace(/\.\w{2,5}$/, '').replace(/_/g, ' '));
  return {
    fileTitle, title: title || 'Photo',
    url, thumbnail: url, sourceUrl,
    creator: credit || 'Creator not listed',
    license,
    licenseUrl: licenseUrl || '',
    width: info.width, height: info.height,
    provider: 'Wikimedia Commons',
    alt: title || 'Photograph'
  };
}

async function queryCommons(parameters, fetchImpl) {
  const url = new URL(API_URL);
  for (const [key, value] of Object.entries(parameters)) url.searchParams.set(key, String(value));
  url.searchParams.set('action', 'query');
  url.searchParams.set('format', 'json');
  url.searchParams.set('formatversion', '2');
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|size|mime|extmetadata');
  url.searchParams.set('iiurlwidth', '1280');
  url.searchParams.set('iiextmetadatafilter', 'Artist|LicenseShortName|LicenseUrl');
  const response = await fetchImpl(url.href, {
    headers: { Accept: 'application/json', 'User-Agent': AGENT },
    signal: AbortSignal.timeout(12000)
  }).catch(() => { throw fail(503, 'Photo search is temporarily unavailable. Please try again.'); });
  if (!response.ok) throw fail(503, 'The photo website is temporarily unavailable.');
  const data = await response.json().catch(() => null);
  if (!data || data.error || !Array.isArray(data.query?.pages)) {
    if (data?.query?.pages === undefined && !data?.error) return [];
    throw fail(503, 'The image source did not return valid results.');
  }
  return data.query.pages;
}

export async function searchWebImages(query, { fetchImpl = fetch } = {}) {
  if (typeof query !== 'string' || query.trim().length < 3 || query.length > 100) {
    throw fail(400, 'Enter a photo search of 3 to 100 characters.');
  }
  const pages = await queryCommons({
    generator: 'search',
    gsrsearch: query.trim(),
    gsrnamespace: 6,
    gsrlimit: 18
  }, fetchImpl);
  return pages.map(normalizeCommonsPhoto).filter(Boolean).slice(0, 8);
}

export async function verifyWebImage(fileTitle, { fetchImpl = fetch } = {}) {
  if (typeof fileTitle !== 'string' || !/^File:[^#|?]{5,250}$/i.test(fileTitle)) {
    throw fail(400, 'Choose a photo from the available search results.');
  }
  const pages = await queryCommons({ titles: fileTitle }, fetchImpl);
  const photo = pages.map(normalizeCommonsPhoto).find(item => item?.fileTitle === fileTitle);
  if (!photo) throw fail(409, 'This photo cannot be verified for reuse. Choose another.');
  return photo;
}
