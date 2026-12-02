import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { defaultSiteRoot } from './site-paths.mjs';

function inside(root, candidate) {
  return candidate === root || candidate.startsWith(root + path.sep);
}

function attributes(tag) {
  const result = {};
  const opening = tag.match(/^<\s*\S+/)?.[0].length ?? 0;
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g;
  pattern.lastIndex = opening;
  for (const match of tag.matchAll(pattern)) {
    const name = match[1].toLowerCase();
    result[name] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return result;
}

function tags(html, name) {
  const pattern = new RegExp(`<\\s*${name}\\b(?:[^>"']|"[^"]*"|'[^']*')*>`, 'gi');
  return [...html.matchAll(pattern)].map(match => ({
    tag: match[0], attributes: attributes(match[0]), line: html.slice(0, match.index).split('\n').length
  }));
}

function add(findings, severity, code, file, evidence, message, line) {
  findings.push({ severity, code, path: file, ...(line ? { line } : {}), evidence, message });
}

async function htmlFiles(root) {
  const files = [];
  const index = path.join(root, 'index.html');
  try {
    if ((await lstat(index)).isFile()) files.push(index);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const seoPages = path.join(root, 'seo-pages');
  const pending = [];
  try {
    if ((await lstat(seoPages)).isDirectory()) pending.push(seoPages);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  while (pending.length) {
    const directory = pending.pop();
    for (const item of await readdir(directory, { withFileTypes: true })) {
      if (item.isSymbolicLink()) continue;
      const absolute = path.join(directory, item.name);
      if (item.isDirectory()) pending.push(absolute);
      else if (item.isFile() && item.name.toLowerCase().endsWith('.html')) files.push(absolute);
    }
  }
  return files.sort();
}

async function optionalText(root, file) {
  try {
    const actual = await realpath(file);
    if (!inside(root, actual)) return undefined;
    return await readFile(actual, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function localReference(value) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//') ||
      /^[a-z][a-z\d+.-]*:/i.test(trimmed)) return null;
  try {
    return decodeURIComponent(trimmed.split(/[?#]/, 1)[0]);
  } catch {
    return trimmed.split(/[?#]/, 1)[0];
  }
}

function assetReferences(html) {
  const references = [];
  for (const name of ['img', 'script', 'source']) {
    for (const element of tags(html, name)) {
      if (element.attributes.src) references.push({ value: element.attributes.src, line: element.line });
      if (name !== 'script' && element.attributes.srcset) {
        for (const candidate of element.attributes.srcset.split(',')) {
          const value = candidate.trim().split(/\s+/, 1)[0];
          if (value) references.push({ value, line: element.line });
        }
      }
    }
  }
  for (const element of tags(html, 'link')) {
    const relation = (element.attributes.rel ?? '').toLowerCase().split(/\s+/);
    if (relation.some(value => ['stylesheet', 'icon', 'apple-touch-icon', 'mask-icon', 'preload', 'modulepreload'].includes(value)) &&
        element.attributes.href) {
      references.push({ value: element.attributes.href, line: element.line });
    }
  }
  return references;
}

function normalizeRoute(route) {
  const normalized = route.replace(/\/{2,}/g, '/').replace(/\/$/, '');
  return normalized || '/';
}

function internalLinks(html) {
  return tags(html, 'a')
    .filter(element => element.attributes.href)
    .map(element => ({ value: element.attributes.href, line: element.line }));
}

export async function diagnoseSite({ siteRoot = defaultSiteRoot() } = {}) {
  const root = await realpath(siteRoot);
  const findings = [];
  const canonicalUrls = [];
  const pages = await htmlFiles(root);
  const pageRecords = [];
  const knownRoutes = new Set(['/']);
  const siteHosts = new Set();
  for (const page of pages) {
    const actual = await realpath(page);
    if (!inside(root, actual)) continue;
    const relative = path.relative(root, page).replaceAll(path.sep, '/');
    const html = (await readFile(actual, 'utf8')).replace(/<!--[\s\S]*?-->/g, comment =>
      comment.replace(/[^\n]/g, ' '));
    const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i)?.[1] ?? '';
    const canonicals = tags(head, 'link')
      .filter(item => item.attributes.rel?.toLowerCase().split(/\s+/).includes('canonical'))
      .map(item => item.attributes.href?.trim() ?? '');
    let route = relative === 'index.html' ? '/' : '';
    for (const canonical of canonicals) {
      try {
        const url = new URL(canonical);
        if (!['http:', 'https:'].includes(url.protocol)) continue;
        route ||= url.pathname;
        siteHosts.add(url.hostname.toLowerCase());
        knownRoutes.add(normalizeRoute(url.pathname));
      } catch {}
    }
    if (route) knownRoutes.add(normalizeRoute(route));
    pageRecords.push({ page, actual, relative, html, head, canonicals, route });
  }
  let assetsChecked = 0;

  for (const { actual, relative, html, head, canonicals, route } of pageRecords) {
    const titles = [...head.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/gi)]
      .map(match => match[1].replace(/\s+/g, ' ').trim());
    const descriptions = tags(head, 'meta')
      .filter(item => item.attributes.name?.toLowerCase() === 'description')
      .map(item => item.attributes.content?.trim() ?? '');
    if (!titles.length || !titles[0]) add(findings, 'confirmed', 'missing_title', relative,
      'No nonempty <title> in <head>.', 'Add a descriptive page title.');
    if (titles.length > 1) add(findings, 'confirmed', 'multiple_titles', relative,
      titles.join(' | '), 'Keep one page title.');
    if (!descriptions.length || !descriptions[0]) add(findings, 'confirmed', 'missing_description', relative,
      'No nonempty meta description in <head>.', 'Add a page description.');
    if (descriptions.length > 1) add(findings, 'suspected', 'multiple_descriptions', relative,
      `${descriptions.length} meta descriptions`, 'Review duplicate descriptions.');
    if (!canonicals.length || !canonicals[0]) add(findings, 'confirmed', 'missing_canonical', relative,
      'No canonical link in <head>.', 'Add the intended canonical URL.');
    if (canonicals.length > 1) add(findings, 'suspected', 'multiple_canonicals', relative,
      canonicals.join(' | '), 'Review canonical links.');
    for (const canonical of canonicals) {
      try {
        const url = new URL(canonical);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('invalid protocol');
        canonicalUrls.push({ url: url.href, file: relative });
      } catch {
        add(findings, 'confirmed', 'invalid_canonical', relative, canonical,
          'Use an absolute HTTP or HTTPS canonical URL.');
      }
    }

    for (const image of tags(html, 'img')) {
      if (!Object.hasOwn(image.attributes, 'alt')) add(findings, 'confirmed', 'missing_image_alt', relative,
        image.attributes.src ?? image.tag.slice(0, 100), 'Add alternative text or an empty alt value for a decorative image.', image.line);
    }

    const baseUrl = canonicals.find(canonical => {
      try {
        return ['http:', 'https:'].includes(new URL(canonical).protocol);
      } catch {
        return false;
      }
    }) ?? new URL(route || '/', 'https://arlotech.local').href;
    for (const link of internalLinks(html)) {
      if (link.value.startsWith('#') || /^(?:mailto|tel|javascript|data):/i.test(link.value.trim())) continue;
      let url;
      try {
        url = new URL(link.value, baseUrl);
      } catch {
        add(findings, 'suspected', 'invalid_internal_link', relative, link.value,
          'Review this link because its URL could not be resolved.', link.line);
        continue;
      }
      if (!['http:', 'https:'].includes(url.protocol)) continue;
      const isInternal = url.hostname.toLowerCase() === 'arlotech.local' ||
        siteHosts.has(url.hostname.toLowerCase());
      if (!isInternal) continue;
      const normalized = normalizeRoute(url.pathname);
      if (!knownRoutes.has(normalized)) {
        add(findings, 'suspected', 'unverified_internal_link', relative, link.value,
          'This internal route is not present in the scanned public pages. Confirm that it resolves on the website.', link.line);
      }
    }

    for (const reference of assetReferences(html)) {
      const local = localReference(reference.value);
      if (!local) continue;
      assetsChecked++;
      const target = local.startsWith('/') ? path.resolve(root, '.' + local) : path.resolve(path.dirname(actual), local);
      if (!inside(root, target)) {
        add(findings, 'confirmed', 'asset_outside_site', relative, reference.value,
          'This asset path escapes the site root.', reference.line);
        continue;
      }
      try {
        const resolved = await realpath(target);
        if (!inside(root, resolved)) {
          add(findings, 'confirmed', 'asset_outside_site', relative, reference.value,
            'This asset resolves outside the site root.', reference.line);
        } else if (!(await lstat(resolved)).isFile()) {
          add(findings, 'confirmed', 'missing_asset', relative, reference.value,
            'This local asset does not resolve to a file.', reference.line);
        }
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        add(findings, 'confirmed', 'missing_asset', relative, reference.value,
          'This local asset file is missing.', reference.line);
      }
    }
  }

  const robots = await optionalText(root, path.join(root, 'robots.txt'));
  if (robots === null) add(findings, 'confirmed', 'missing_robots', 'robots.txt',
    'robots.txt is absent.', 'Add a robots.txt file.');
  else if (robots === undefined) add(findings, 'confirmed', 'robots_outside_site', 'robots.txt',
    'robots.txt resolves outside the site root.', 'Keep robots.txt inside the site root.');
  else if (!/^\s*Sitemap:\s*https?:\/\/\S+/im.test(robots)) {
    add(findings, 'suspected', 'robots_sitemap_missing', 'robots.txt',
      'No absolute Sitemap directive.', 'Review sitemap discovery in robots.txt.');
  }

  const sitemap = await optionalText(root, path.join(root, 'sitemap.xml'));
  if (sitemap === null) add(findings, 'confirmed', 'missing_sitemap', 'sitemap.xml',
    'sitemap.xml is absent.', 'Add a sitemap.xml file.');
  else if (sitemap === undefined) add(findings, 'confirmed', 'sitemap_outside_site', 'sitemap.xml',
    'sitemap.xml resolves outside the site root.', 'Keep sitemap.xml inside the site root.');
  else {
    const locations = [...sitemap.matchAll(/<loc\b[^>]*>([\s\S]*?)<\/loc\s*>/gi)]
      .map(match => match[1].trim().replaceAll('&amp;', '&'));
    if (!/<urlset\b/i.test(sitemap) || !/<\/urlset\s*>/i.test(sitemap) || !locations.length) {
      add(findings, 'confirmed', 'invalid_sitemap', 'sitemap.xml',
        'Missing urlset or loc entries.', 'Review the XML sitemap.');
    }
    const seen = new Set();
    for (const location of locations) {
      try {
        const url = new URL(location);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('invalid protocol');
        if (seen.has(url.href)) add(findings, 'confirmed', 'duplicate_sitemap_url', 'sitemap.xml',
          location, 'Remove the duplicate sitemap URL.');
        seen.add(url.href);
      } catch {
        add(findings, 'confirmed', 'invalid_sitemap_url', 'sitemap.xml',
          location, 'Use an absolute HTTP or HTTPS URL in the sitemap.');
      }
    }
    for (const canonical of canonicalUrls) {
      if (!seen.has(canonical.url)) add(findings, 'suspected', 'canonical_not_in_sitemap', canonical.file,
        canonical.url, 'Review whether this canonical page belongs in the sitemap.');
    }
  }

  return {
    checkedAt: new Date().toISOString(),
    summary: {
      pagesChecked: pageRecords.length,
      assetsChecked,
      findingsBySeverity: Object.fromEntries(['confirmed', 'suspected', 'info'].map(severity => [
        severity, findings.filter(finding => finding.severity === severity).length
      ]))
    },
    findings
  };
}
