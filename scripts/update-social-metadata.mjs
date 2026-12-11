import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { socialPreview } from '../src/data/social.js';

async function documents(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory() ? documents(join(directory, entry.name)) : entry.name.endsWith('.html') ? [join(directory, entry.name)] : []))).flat();
}

const root = resolve(import.meta.dirname, '..');
for (const file of [join(root, 'index.html'), ...await documents(join(root, 'seo-pages'))]) {
  let html = await readFile(file, 'utf8');
  html = html.replaceAll('https://arlotech.com.ng/logos/og-image.png', socialPreview.url);
  const image = html.match(/<meta property="og:image" content="([^"]+)"\s*\/?>/);
  if (image?.[1] === socialPreview.url) {
    html = html.replace(/\s*<meta (?:property="og:image:(?:secure_url|type|width|height|alt)"|name="twitter:image:alt") content="[^"]*"\s*\/>/g, '');
    const extras = [
      ['property', 'og:image:secure_url', socialPreview.url],
      ['property', 'og:image:type', socialPreview.type],
      ['property', 'og:image:width', socialPreview.width],
      ['property', 'og:image:height', socialPreview.height],
      ['property', 'og:image:alt', socialPreview.alt],
      ['name', 'twitter:image:alt', socialPreview.alt],
    ].map(([attr, key, value]) => `    <meta ${attr}="${key}" content="${value}" />`).join('\n');
    html = html.replace(image[0], `${image[0]}\n${extras}`);
  }
  await writeFile(file, html);
}
console.log('Updated social preview URLs, dimensions, image type and descriptions.');
