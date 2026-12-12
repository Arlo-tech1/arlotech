// A private, authenticated-only path for user-downloaded stock photography.
// This intentionally does not fetch arbitrary URLs or require image API keys.
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, realpath, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

export const MAX_MANUAL_PHOTO_BYTES = 8 * 1024 * 1024;
const supportedTypes = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

function bad(status, message) { return Object.assign(new Error(message), { status }); }

export function normalizeManualPhotoMetadata({ provider, sourceUrl = '', creator = '', alt = '' } = {}) {
  if (!['pexels', 'pixabay'].includes(provider)) {
    throw bad(400, 'Choose Pexels or Pixabay as the photo source.');
  }
  const urlText = String(sourceUrl).trim();
  if (urlText.length > 400) throw bad(400, 'Photo page URL is too long.');
  if (urlText) {
    let parsed;
    try { parsed = new URL(urlText); } catch { throw bad(400, 'Enter a valid photo page URL.'); }
    const allowed = provider === 'pexels'
      ? parsed.hostname === 'www.pexels.com' && parsed.pathname.startsWith('/photo/')
      : parsed.hostname === 'pixabay.com' && parsed.pathname.startsWith('/photos/');
    if (!allowed || parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) {
      throw bad(400, 'Use the original Pexels or Pixabay photo page URL, not an image link.');
    }
  }
  if (typeof creator !== 'string' || creator.length > 120 ||
      typeof alt !== 'string' || alt.length > 160) {
    throw bad(400, 'Photographer and image description are too long.');
  }
  const clean = value => value.replace(/[<>\r\n]/g, ' ').replace(/\s+/g, ' ').trim();
  const label = provider === 'pexels' ? 'Pexels' : 'Pixabay';
  return {
    provider: 'Manual upload',
    creator: clean(creator) || label + ' contributor',
    sourceUrl: urlText,
    license: provider === 'pexels' ? 'Pexels License' : 'Pixabay Content License',
    alt: clean(alt) || 'Article cover photograph'
  };
}

export function imageTypeFromBytes(bytes) {
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 &&
      bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
      bytes.toString('ascii', 12, 16) === 'IHDR' &&
      bytes.readUInt32BE(16) > 0 && bytes.readUInt32BE(20) > 0) return 'image/png';
  if (bytes.length >= 16 && bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export async function saveManualPhoto(req, { siteRoot, provider, sourceUrl, creator, alt } = {}) {
  const metadata = normalizeManualPhotoMetadata({ provider, sourceUrl, creator, alt });
  const mime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!supportedTypes[mime]) throw bad(415, 'Upload a JPEG, PNG or WebP photograph.');
  if (Number(req.headers['content-length']) > MAX_MANUAL_PHOTO_BYTES) {
    throw bad(413, 'Photo exceeds the 8 MB upload limit.');
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_MANUAL_PHOTO_BYTES) throw bad(413, 'Photo exceeds the 8 MB upload limit.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  if (!bytes.length || bytes.length < 64 || imageTypeFromBytes(bytes) !== mime) {
    throw bad(415, 'The file is not a valid JPEG, PNG or WebP image.');
  }
  if (typeof siteRoot !== 'string' || !siteRoot) throw bad(500, 'Upload storage is not configured.');
  const directory = resolve(siteRoot, 'uploads');
  await mkdir(directory, { recursive: true });
  const realRoot = await realpath(siteRoot);
  const realUploads = await realpath(directory);
  const directoryInfo = await lstat(directory);
  if (!directoryInfo.isDirectory() || directoryInfo.isSymbolicLink() ||
      !realUploads.startsWith(realRoot + sep)) throw bad(500, 'Upload storage is not safe.');
  const filename = 'arlotech-manual-' + randomUUID() + '.' + supportedTypes[mime];
  await writeFile(resolve(directory, filename), bytes, { flag: 'wx', mode: 0o644 });
  return { ...metadata, url: '/uploads/' + filename, title: metadata.alt };
}
