import { access, cp, copyFile, mkdir, readdir, rm } from 'node:fs/promises';
import { resolve, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// These belong to the running server and must never be replaced by a release.
export const serverOwnedPaths = Object.freeze([
  'api/config.php',
  'api/config.example.php',
  'api/posts.json',
  'api/reviews-store.php',
  'uploads',
  '.well-known',
  'ai-administrator',
]);

const removedLegacyAssets = new Set([
  'logos/christopher.jpg',
  'logos/grandtech.jpg',
  'logos/maya.jpg',
  'assets/hero-team.jpg',
  'previews/sybphotographers.png',
  'previews/sybphotographers.webp',
]);

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function assertBundleSafe(output) {
  for (const path of serverOwnedPaths) {
    if (await exists(join(output, path))) {
      throw new Error(`Refusing to package server-owned path: ${path}`);
    }
  }
  if (await exists(output)) {
    for (const entry of await readdir(output)) {
      if (/^(?:\.git(?:hub)?|\.env(?:\..*)?|\.codex|\.agents|src|scripts|tests|node_modules|package(?:-lock)?\.json|.*\.(?:zip|sql|log))$/i.test(entry)) {
        throw new Error(`Refusing to package private/source path: ${entry}`);
      }
    }
  }
}

export async function prepareSiteBuild({ root = process.cwd(), output = resolve(root, 'site-build') } = {}) {
  await mkdir(output, { recursive: true });
  // Vite copies public/ before this script runs. Fail if private or mutable files
  // were accidentally placed there, rather than publishing them with the site.
  await assertBundleSafe(output);

  for (const folder of ['logos', 'previews', 'fonts', 'reviews', 'media', 'assets']) {
    const source = join(root, folder);
    if (!(await exists(source))) continue;
    await cp(source, join(output, folder), {
      recursive: true,
      force: false,
      errorOnExist: false,
      // Fresh public/ assets and Vite chunks take precedence over legacy files.
      filter: file => !removedLegacyAssets.has(relative(root, file).split('\\').join('/')),
    });
  }

  // Also remove obsolete assets if they arrived through public/.
  for (const path of removedLegacyAssets) await rm(join(output, path), { force: true });

  for (const file of ['.htaccess', 'robots.txt', 'sitemap.xml', 'seo-router.php', 'legacy-admin.html']) {
    await copyFile(join(root, file), join(output, file));
  }

  await mkdir(join(output, 'fonts'), { recursive: true });
  await copyFile(
    join(root, 'node_modules', '@fontsource-variable', 'bricolage-grotesque', 'LICENSE'),
    join(output, 'fonts', 'Bricolage-Grotesque-OFL.txt'),
  );

  // Keep PHP services; configuration, CMS records, reviews and uploads stay live.
  const apiOutput = join(output, 'api');
  await mkdir(apiOutput, { recursive: true });
  for (const entry of await readdir(join(root, 'api'), { withFileTypes: true })) {
    if (!entry.isFile() || serverOwnedPaths.includes(`api/${entry.name}`)) continue;
    if (entry.name.endsWith('.php') || entry.name === '.htaccess') {
      await copyFile(join(root, 'api', entry.name), join(apiOutput, entry.name));
    }
  }

  // All modern route documents, including /admin and legal pages, are compiled
  // by Vite. The separate legacy document and chunks remain for old direct links.
  await assertBundleSafe(output);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await prepareSiteBuild();
  console.log('Static cPanel bundle prepared in site-build/. API secrets and mutable content were excluded.');
}
