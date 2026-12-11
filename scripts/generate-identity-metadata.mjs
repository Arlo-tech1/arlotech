import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { identityGraph, articleAuthor, founderDescription } from '../src/data/identity.js';
import { socialPreview } from '../src/data/social.js';

async function documents(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory() ? documents(join(directory, entry.name)) : entry.name.endsWith('.html') ? [join(directory, entry.name)] : []))).flat();
}

const root = resolve(import.meta.dirname, '..');
const reviewsPage = (await readFile(join(root, 'seo-pages/about.html'), 'utf8'))
  .replaceAll('https://arlotech.com.ng/about', 'https://arlotech.com.ng/client-reviews')
  .replace(/<title>[^<]*<\/title>/, '<title>Client reviews | Arlotech</title>')
  .replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]*("\s*\/>)/g, '$1Client reviews | Arlotech$2')
  .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*("\s*\/>)/g, '$1Read approved client reviews of Arlotech web design, development and digital product work.$2')
  .replace(/(<meta (?:name|property)="(?:og:image|twitter:image)" content=")[^"]*("\s*\/>)/g, `$1${socialPreview.url}$2`)
  .replace(/<noscript>[\s\S]*?<\/noscript>/, '<noscript><main style="max-width:760px;margin:48px auto;padding:24px;font-family:sans-serif;line-height:1.7"><h1>Client reviews</h1><p>Read approved reviews from clients who have built with Arlotech. Enable JavaScript to load the current reviews.</p><nav><a href="/">Home</a> · <a href="/work">Our work</a> · <a href="/reviews">Leave a review</a></nav></main></noscript>');
await writeFile(join(root, 'seo-pages/client-reviews.html'), reviewsPage);
for (const file of [join(root, 'index.html'), ...await documents(join(root, 'seo-pages'))]) {
  let html = await readFile(file, 'utf8');
  if (!/<meta name="robots" content="index,follow"/.test(html)) continue;
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)[1];
  const path = new URL(canonical).pathname;
  if (path === '/' && !html.includes('<p>Founded by <a href="/about">Christopher Segun, known as Arlo</a>.')) {
    html = html.replace('<nav aria-label="Explore Arlotech">', '<p>Founded by <a href="/about">Christopher Segun, known as Arlo</a>.</p>\n        <nav aria-label="Explore Arlotech">');
  }
  if (path === '/about') {
    const title = 'Christopher Segun, known as Arlo | Arlotech';
    const description = founderDescription;
    html = html.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
      .replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]*("\s*\/>)/g, `$1${title}$2`)
      .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*("\s*\/>)/g, `$1${description}$2`)
      .replace(/(<meta (?:name|property)="(?:og:image|twitter:image)" content=")[^"]*("\s*\/>)/g, '$1https://arlotech.com.ng/portraits/arlo-christopher-20261211.jpg$2')
      .replace('<h1>Meet Arlo.</h1>', '<h1>Christopher Segun, known as Arlo.</h1>')
      .replace('My name is Christopher Segun.', 'My name is Christopher Segun, known as Arlo.');
  }
  html = html.replace(/\s*<script type="application\/ld\+json" id="identity-schema">[\s\S]*?<\/script>/g, '');
  html = html.replace(/(<script type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g, (all, start, json, end) => {
    const data = JSON.parse(json);
    if (data['@type'] !== 'BlogPosting') return all;
    data.author = articleAuthor(data.author?.name);
    return start + '\n' + JSON.stringify(data, null, 2) + '\n    ' + end;
  });
  const schema = JSON.stringify(identityGraph(path)).replaceAll('<', '\\u003c');
  html = html.replace('    <script type="module"', `    <script type="application/ld+json" id="identity-schema">${schema}</script>\n    <script type="module"`);
  await writeFile(file, html);
}
console.log('Updated public founder identity and profile metadata.');
await import('./update-social-metadata.mjs');
