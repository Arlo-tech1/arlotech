import { cp, copyFile, mkdir, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const root = process.cwd();
const output = resolve(root, 'site-build');

async function copyDirectory(source, target) {
  await mkdir(target, { recursive: true });
  await cp(source, target, { recursive: true, force: true });
}

const ownerPhotoFiles = new Set(['christopher.jpg', 'grandtech.jpg', 'maya.jpg', 'hero-team.jpg']);

for (const folder of ['logos', 'previews', 'fonts', 'reviews', 'media']) {
  if (folder === 'logos') {
    await mkdir(join(output, folder), { recursive: true });
    for (const entry of await readdir(join(root, folder), { withFileTypes: true })) {
      if (entry.isFile() && !ownerPhotoFiles.has(entry.name.toLowerCase())) {
        await copyFile(join(root, folder, entry.name), join(output, folder, entry.name));
      }
    }
  } else {
    await copyDirectory(join(root, folder), join(output, folder));
  }
}

await copyFile(join(root, '.htaccess'), join(output, '.htaccess'));
await copyFile(join(root, 'robots.txt'), join(output, 'robots.txt'));
await copyFile(join(root, 'sitemap.xml'), join(output, 'sitemap.xml'));
await copyFile(join(root, 'legacy-admin.html'), join(output, 'legacy-admin.html'));
await copyFile(
  join(root, 'node_modules', '@fontsource-variable', 'bricolage-grotesque', 'LICENSE'),
  join(output, 'fonts', 'Bricolage-Grotesque-OFL.txt'),
);

// Keep PHP services, but never package server-only credentials or mutable data.
const apiOutput = join(output, 'api');
await mkdir(apiOutput, { recursive: true });
for (const entry of await readdir(join(root, 'api'), { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.php') && !['config.php', 'config.example.php', 'reviews-store.php'].includes(entry.name)) {
    await copyFile(join(root, 'api', entry.name), join(apiOutput, entry.name));
  } else if (entry.name === '.htaccess' && entry.isFile()) {
    await copyFile(join(root, 'api', entry.name), join(apiOutput, entry.name));
  }
}

// The legacy admin and legal pages still load the original compiled application.
// Keep its lazy chunks available while the public pages move to editable source.
const legacyAssets = join(output, 'assets');
await mkdir(legacyAssets, { recursive: true });
for (const entry of await readdir(join(root, 'assets'), { withFileTypes: true })) {
  if (entry.isFile() && !ownerPhotoFiles.has(entry.name.toLowerCase())) {
    await copyFile(join(root, 'assets', entry.name), join(legacyAssets, entry.name));
  }
}

for (const file of ['privacy.html', 'terms.html']) {
  const source = join(root, 'seo-pages', file);
  const target = join(output, 'seo-pages', file);
  await mkdir(join(output, 'seo-pages'), { recursive: true });
  await copyFile(source, target);
}

console.log('Static cPanel bundle prepared in site-build/. API secrets and mutable content were excluded.');
