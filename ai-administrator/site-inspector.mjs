import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

function textOf(html, pattern) {
  return html.match(pattern)?.[1]?.replace(/\s+/g, ' ').trim() ?? '';
}

export function createSiteInspector({ siteRoot }) {
  return async function inspectSite() {
    const pageFiles = ['index.html'];
    const seoRoot = join(siteRoot, 'seo-pages');
    for (const name of await readdir(seoRoot)) {
      if (name.endsWith('.html')) pageFiles.push(join('seo-pages', name));
    }
    const blogRoot = join(seoRoot, 'blog');
    for (const name of await readdir(blogRoot)) {
      if (name.endsWith('.html')) pageFiles.push(join('seo-pages', 'blog', name));
    }
    const pages = await Promise.all(pageFiles.map(async file => {
      const html = await readFile(join(siteRoot, file), 'utf8');
      return {
        route: file === 'index.html' ? '/' : new URL(
          textOf(html, /<link\s+rel=["']canonical["']\s+href=["']([^"']+)/i) || '/',
          'https://arlotech.com.ng'
        ).pathname,
        title: textOf(html, /<title>([^<]*)<\/title>/i),
        description: textOf(html, /<meta\s+name=["']description["']\s+content=["']([^"']*)/i)
      };
    }));
    return { pages, frontend: 'compiled React assets', blogStorage: 'api/posts.json via PHP API' };
  };
}
