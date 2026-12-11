import DOMPurify from 'dompurify';
import { articleContentToHtml, escapeHtml, safeArticleLink, safeImageUrl } from './posts.js';

const articleTags = [
  'p', 'br', 'strong', 'em', 'b', 'i', 'u', 's', 'del', 'mark', 'small', 'sub', 'sup',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'img', 'blockquote', 'pre', 'code',
  'ul', 'ol', 'li', 'hr', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tfoot',
  'tr', 'th', 'td', 'caption', 'div', 'span', 'section',
];
const articleAttributes = ['href', 'title', 'src', 'alt', 'width', 'height', 'colspan', 'rowspan', 'scope', 'start', 'reversed', 'id', 'loading', 'decoding', 'rel', 'target'];

const headingSlug = (value, index) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 72) || `section-${index + 1}`;

/** Shared by the public article and CMS preview. No untrusted HTML is rendered. */
export function prepareArticleContent(content) {
  const raw = articleContentToHtml(content);
  if (typeof document === 'undefined' || !DOMPurify.isSupported) {
    return { html: `<p>${escapeHtml(raw)}</p>`, sections: [] };
  }
  const fragment = DOMPurify.sanitize(raw, {
    ALLOWED_TAGS: articleTags,
    ALLOWED_ATTR: articleAttributes,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });
  const container = document.createElement('div');
  container.append(fragment);

  // A post already has its page title. Retain authored heading hierarchy below it.
  for (const heading of container.querySelectorAll('h1')) {
    const replacement = document.createElement('h2');
    if (heading.id) replacement.id = heading.id;
    replacement.append(...heading.childNodes);
    heading.replaceWith(replacement);
  }

  const usedIds = new Set();
  const originalIds = new Map();
  const generatedHeadings = new Set();
  const sections = [];
  for (const [index, heading] of [...container.querySelectorAll('h2, h3')].entries()) {
    const title = heading.textContent.trim();
    if (!title) continue;
    const base = headingSlug(title, index);
    let id = base;
    let duplicate = 2;
    while (usedIds.has(id)) id = `${base}-${duplicate++}`;
    usedIds.add(id);
    if (heading.id) originalIds.set(`#${heading.id}`, `#article-${id}`);
    heading.id = `article-${id}`;
    generatedHeadings.add(heading);
    sections.push({ id, title, level: heading.tagName === 'H3' ? 3 : 2 });
  }
  for (const element of container.querySelectorAll('[id]')) {
    if (!generatedHeadings.has(element)) element.removeAttribute('id');
  }
  for (const link of container.querySelectorAll('a')) {
    const href = safeArticleLink(link.getAttribute('href'));
    if (!href) {
      link.removeAttribute('href');
      link.removeAttribute('target');
      link.removeAttribute('rel');
    } else {
      link.setAttribute('href', originalIds.get(href) || href);
      link.removeAttribute('target');
      link.setAttribute('rel', 'noopener noreferrer');
    }
  }
  for (const image of container.querySelectorAll('img')) {
    const src = safeImageUrl(image.getAttribute('src'));
    if (!src) image.remove();
    else {
      image.setAttribute('src', src);
      image.setAttribute('loading', 'lazy');
      image.setAttribute('decoding', 'async');
      if (!image.hasAttribute('alt')) image.setAttribute('alt', '');
    }
  }

  // Only safe attributes are added above. Sanitize once more after DOM changes
  // so both the public page and admin preview consume a final safe string.
  const html = DOMPurify.sanitize(container.innerHTML, {
    ALLOWED_TAGS: articleTags.filter(tag => tag !== 'h1'),
    ALLOWED_ATTR: articleAttributes,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
  return { html, sections };
}

export const sanitizeArticleHtml = html => prepareArticleContent(html).html;
