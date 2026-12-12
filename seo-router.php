<?php
declare(strict_types=1);

/**
 * Public SEO entry points for the PHP CMS.
 * GET /sitemap.xml  -> current canonical URLs (including newly published posts)
 * GET /blog          -> crawlable article links before JavaScript
 * GET /blog/{slug}   -> article HTML, metadata and structured data before JavaScript
 *
 * This file reads server-owned api/posts.json; it never writes or deletes content.
 * Direct requests to /seo-router.php are denied by the root .htaccess.
 */
const SEO_ORIGIN = 'https://arlotech.com.ng';
const SEO_DEFAULT_IMAGE = SEO_ORIGIN . '/logos/arlotech-social-20261211.png';

function seoEscape(string $value): string {
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE | ENT_XML1, 'UTF-8');
}

function seoPlain($value): string {
    if (!is_string($value)) return '';
    $value = html_entity_decode(strip_tags($value), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    return trim(preg_replace('/\s+/u', ' ', $value) ?? $value);
}

function seoSlug($value): bool {
    return is_string($value) && strlen($value) <= 160
        && (bool) preg_match('/^[a-z0-9][a-z0-9 _-]*$/iD', $value);
}

function seoPublished(array $post): bool {
    if (array_key_exists('status', $post) && $post['status'] !== 'published') return false;
    if (array_key_exists('published', $post) && in_array($post['published'], [false, 0, 'false'], true)) return false;
    return true; // Legacy CMS articles had no status and were published.
}

function seoReadPosts(): array {
    $file = __DIR__ . '/api/posts.json';
    if (!file_exists($file)) return [];
    $raw = @file_get_contents($file);
    if ($raw === false) throw new RuntimeException('Could not read the blog data.');
    $posts = json_decode($raw, true);
    if (!is_array($posts) || json_last_error() !== JSON_ERROR_NONE) {
        throw new RuntimeException('The blog data is invalid.');
    }
    return array_values(array_filter($posts, static function ($post): bool {
        return is_array($post) && seoSlug($post['slug'] ?? null)
            && seoPlain($post['title'] ?? '') !== '';
    }));
}

function seoDate($value): ?string {
    if (!is_string($value) || trim($value) === '') return null;
    $time = strtotime($value);
    return $time === false ? null : gmdate('Y-m-d', $time);
}

function seoPostDate(array $post): ?string {
    return seoDate($post['updated_at'] ?? null)
        ?? seoDate($post['updatedDate'] ?? null)
        ?? seoDate($post['date'] ?? null);
}

function seoPostUrl(string $slug): string {
    return SEO_ORIGIN . '/blog/' . rawurlencode($slug);
}

function seoImage($candidate): ?string {
    if (!is_string($candidate) || $candidate === ''
        || preg_match('/[\x00-\x1f\x7f\\\\]/', $candidate)
        || str_starts_with($candidate, '//')) return null;
    if (preg_match('~^https?://~i', $candidate)) {
        $parts = parse_url($candidate);
        if (!$parts || isset($parts['user']) || isset($parts['pass'])
            || !isset($parts['host']) || !filter_var($candidate, FILTER_VALIDATE_URL)) return null;
        return $candidate;
    }
    if (preg_match('/^[a-z][a-z0-9+.-]*:/i', $candidate)) return null;
    $path = '/' . ltrim($candidate, '/');
    if (str_contains($path, '..') || str_contains($path, '?') || str_contains($path, '#')) return null;
    return SEO_ORIGIN . $path;
}

function seoFail(int $status, string $message): void {
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    header('X-Robots-Tag: noindex, nofollow');
    header('Cache-Control: no-store');
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>'
        . seoEscape($message) . ' | Arlotech</title><meta name="robots" content="noindex,nofollow"></head><body>'
        . '<main><h1>' . seoEscape($message) . '</h1><p><a href="/blog">Back to the journal</a></p></main></body></html>';
}

function seoStaticEntries(): array {
    // The static sitemap is the authoritative list of permanent site pages.
    // The CMS is authoritative for article publication, including deletions.
    $xml = @file_get_contents(__DIR__ . '/sitemap.xml');
    if ($xml === false) throw new RuntimeException('The base sitemap is missing.');
    preg_match_all('~<url>\s*<loc>([^<]+)</loc>(?:\s*<lastmod>([^<]+)</lastmod>)?\s*</url>~i', $xml, $matches, PREG_SET_ORDER);
    if (!$matches) throw new RuntimeException('The base sitemap is invalid.');
    $entries = [];
    foreach ($matches as $match) {
        $url = html_entity_decode($match[1], ENT_XML1, 'UTF-8');
        if (!str_starts_with($url, SEO_ORIGIN . '/')) continue;
        if (str_starts_with($url, SEO_ORIGIN . '/blog/')) continue;
        $entries[$url] = seoDate($match[2] ?? null);
    }
    return $entries;
}

function seoStaticBlogEntries(array $posts): array {
    $cmsSlugs = [];
    foreach ($posts as $post) {
        if (is_array($post) && seoSlug($post['slug'] ?? null)) $cmsSlugs[$post['slug']] = true;
    }
    $directory = __DIR__ . '/seo-pages/blog';
    if (!is_dir($directory)) return [];
    $entries = [];
    foreach (glob($directory . '/*.html') ?: [] as $file) {
        $slug = basename($file, '.html');
        if (!seoSlug($slug) || isset($cmsSlugs[$slug])) continue;
        $html = @file_get_contents($file);
        if ($html === false) continue;
        $canonical = SEO_ORIGIN . '/blog/' . rawurlencode($slug);
        if (!preg_match('~<link\s+rel="canonical"\s+href="' . preg_quote($canonical, '~') . '"~i', $html)) continue;
        preg_match('~<title>(.*?)</title>~is', $html, $titleMatch);
        $title = seoPlain(html_entity_decode($titleMatch[1] ?? $slug, ENT_QUOTES | ENT_HTML5, 'UTF-8'));
        $title = preg_replace('/\s*\|\s*Arlotech$/i', '', $title) ?: $title;
        $date = null;
        if (preg_match('~"dateModified"\s*:\s*"([^"]+)"~i', $html, $dateMatch)
            || preg_match('~"datePublished"\s*:\s*"([^"]+)"~i', $html, $dateMatch)) {
            $date = seoDate($dateMatch[1]);
        }
        $entries[] = ['slug' => $slug, 'title' => $title, 'date' => $date, 'file' => $file];
    }
    return $entries;
}

function seoSendSitemap(array $posts): void {
    $entries = seoStaticEntries();
    foreach (seoStaticBlogEntries($posts) as $staticPost) {
        $entries[seoPostUrl($staticPost['slug'])] = $staticPost['date'];
    }
    foreach ($posts as $post) {
        $url = seoPostUrl($post['slug']);
        // An explicit CMS draft/unpublished state overrides an older static page.
        unset($entries[$url]);
        if (!seoPublished($post)) continue;
        $entries[$url] = seoPostDate($post);
    }
    header('Content-Type: application/xml; charset=utf-8');
    header('Cache-Control: no-cache, must-revalidate');
    header('X-Robots-Tag: index, follow');
    echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
    echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
    foreach ($entries as $url => $date) {
        echo '  <url><loc>' . seoEscape($url) . '</loc>';
        if ($date !== null) echo '<lastmod>' . seoEscape($date) . '</lastmod>';
        echo "</url>\n";
    }
    echo '</urlset>' . "\n";
}

function seoReplaceMeta(string $html, string $attribute, string $key, string $value): string {
    $pattern = '~(<meta\s+' . preg_quote($attribute, '~') . '="' . preg_quote($key, '~')
        . '"\s+content=")[^"]*(")~i';
    return preg_replace_callback($pattern, static fn($m) => $m[1] . seoEscape($value) . $m[2], $html, 1) ?? $html;
}

function seoUpdateHead(string $html, array $post): string {
    $title = seoPlain($post['title']) . ' | Arlotech';
    $description = seoPlain($post['excerpt'] ?? '') ?: seoPlain($post['introduction'] ?? '');
    if ($description === '') {
        $raw = $post['content'] ?? '';
        $description = substr(seoPlain(is_array($raw) ? implode(' ', $raw) : $raw), 0, 160);
    }
    $canonical = seoPostUrl($post['slug']);
    $cover = seoImage($post['image'] ?? $post['cover'] ?? null);
    $shareImage = $cover ?? SEO_DEFAULT_IMAGE;
    $imageAlt = $cover ? (seoPlain($post['imageAlt'] ?? $post['coverAlt'] ?? '') ?: seoPlain($post['title']))
        : 'Arlotech — websites, stores and digital experiences';

    $html = preg_replace_callback('~<title>.*?</title>~is', static fn() => '<title>' . seoEscape($title) . '</title>', $html, 1) ?? $html;
    $html = preg_replace_callback('~(<link\s+rel="canonical"\s+href=")[^"]*(")~i',
        static fn($m) => $m[1] . seoEscape($canonical) . $m[2], $html, 1) ?? $html;
    foreach ([
        ['name', 'description', $description],
        ['property', 'og:type', 'article'],
        ['property', 'og:url', $canonical],
        ['property', 'og:title', $title],
        ['property', 'og:description', $description],
        ['property', 'og:image', $shareImage],
        ['property', 'og:image:secure_url', $shareImage],
        ['property', 'og:image:alt', $imageAlt],
        ['name', 'twitter:title', $title],
        ['name', 'twitter:description', $description],
        ['name', 'twitter:image', $shareImage],
        ['name', 'twitter:image:alt', $imageAlt],
    ] as [$attribute, $name, $value]) {
        $html = seoReplaceMeta($html, $attribute, $name, $value);
    }

    // Uploaded covers may not be 1200x630; do not advertise incorrect dimensions.
    if ($cover) {
        $html = preg_replace('~\s*<meta property="og:image:(?:width|height|type)"[^>]*>~i', '', $html) ?? $html;
    }

    $schema = [
        '@context' => 'https://schema.org',
        '@type' => 'BlogPosting',
        'headline' => seoPlain($post['title']),
        'description' => $description,
        'url' => $canonical,
        'mainEntityOfPage' => $canonical,
        'author' => ['@type' => 'Person', 'name' => seoPlain($post['author'] ?? '') ?: 'Christopher Segun Ekundayo'],
        'publisher' => ['@type' => 'Organization', 'name' => 'Arlotech', 'url' => SEO_ORIGIN],
    ];
    $published = seoDate($post['created_at'] ?? $post['date'] ?? null);
    $modified = seoPostDate($post);
    if ($published) $schema['datePublished'] = $published;
    if ($modified) $schema['dateModified'] = $modified;
    if ($cover) $schema['image'] = $cover;
    if (seoPlain($post['category'] ?? '')) $schema['articleSection'] = seoPlain($post['category']);

    $json = json_encode($schema, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_QUOT | JSON_HEX_APOS);
    if ($json !== false) {
        $html = str_replace('</head>', '<script type="application/ld+json" id="article-schema">' . $json . '</script></head>', $html);
    }
    return $html;
}

function seoNodeHtml(DOMNode $node): string {
    if ($node instanceof DOMText) {
        $text = trim($node->textContent);
        return $text === '' ? '' : '<p>' . seoEscape($text) . '</p>';
    }
    if (!($node instanceof DOMElement)) return '';
    $name = strtolower($node->tagName);
    if (in_array($name, ['script', 'style', 'iframe', 'form', 'svg', 'object', 'template'], true)) return '';
    if (in_array($name, ['h2', 'h3', 'h4', 'h5', 'h6', 'p', 'blockquote'], true)) {
        return '<' . $name . '>' . seoEscape(trim($node->textContent)) . '</' . $name . '>';
    }
    if (in_array($name, ['ul', 'ol'], true)) {
        $items = '';
        foreach ($node->childNodes as $child) {
            if ($child instanceof DOMElement && strtolower($child->tagName) === 'li') {
                $items .= '<li>' . seoEscape(trim($child->textContent)) . '</li>';
            }
        }
        return $items === '' ? '' : '<' . $name . '>' . $items . '</' . $name . '>';
    }
    $html = '';
    foreach ($node->childNodes as $child) $html .= seoNodeHtml($child);
    return $html;
}

function seoArticleBody($content): string {
    if (is_array($content)) {
        $html = '';
        foreach ($content as $paragraph) {
            if (is_string($paragraph) && trim($paragraph) !== '') $html .= '<p>' . seoEscape($paragraph) . '</p>';
        }
        return $html;
    }
    if (!is_string($content) || trim($content) === '') return '';
    if (!class_exists('DOMDocument')) return '<p>' . seoEscape(seoPlain($content)) . '</p>';
    $dom = new DOMDocument();
    $prior = libxml_use_internal_errors(true);
    try {
        $dom->loadHTML('<?xml encoding="UTF-8"?><div id="seo-content">' . $content . '</div>', LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        $root = $dom->getElementById('seo-content');
        if (!$root) return '<p>' . seoEscape(seoPlain($content)) . '</p>';
        $output = '';
        foreach ($root->childNodes as $node) $output .= seoNodeHtml($node);
        return $output;
    } finally {
        libxml_clear_errors();
        libxml_use_internal_errors($prior);
    }
}

function seoRootContent(string $html, string $body): string {
    $html = preg_replace_callback('~<div id="root"></div>~',
        static fn() => '<div id="root">' . $body . '</div>', $html, 1) ?? $html;
    // The server-rendered root is already readable with JavaScript disabled;
    // do not duplicate the full article a second time inside noscript.
    $html = preg_replace('~<noscript>.*?</noscript>~s', '', $html, 1) ?? $html;
    return $html;
}

function seoRelated(array $post, array $posts): string {
    $other = array_values(array_filter($posts, static fn($candidate) =>
        seoPublished($candidate) && $candidate['slug'] !== $post['slug']));
    usort($other, static fn($a, $b) =>
        (int) (($b['category'] ?? '') === ($post['category'] ?? ''))
        <=> (int) (($a['category'] ?? '') === ($post['category'] ?? '')));
    $html = '<nav aria-label="Related articles"><h2>Keep exploring</h2><ul>';
    foreach (array_slice($other, 0, 3) as $related) {
        $html .= '<li><a href="' . seoEscape('/blog/' . rawurlencode($related['slug'])) . '">'
            . seoEscape(seoPlain($related['title'])) . '</a></li>';
    }
    foreach (seoStaticBlogEntries($posts) as $related) {
        $html .= '<li><a href="' . seoEscape('/blog/' . rawurlencode($related['slug'])) . '">'
            . seoEscape($related['title']) . '</a></li>';
    }
    return $html . '</ul><a href="/blog">All articles</a></nav>';
}

function seoArticleMarkup(array $post, array $posts): string {
    $body = seoArticleBody($post['content'] ?? null);
    $excerpt = seoPlain($post['excerpt'] ?? '');
    return '<main style="max-width:820px;margin:35px auto;padding:24px;line-height:1.7;color:#14242b;font-family:sans-serif">'
        . '<article><p><a href="/blog">Arlotech journal</a> · ' . seoEscape(seoPlain($post['category'] ?? 'Journal')) . '</p>'
        . '<h1>' . seoEscape(seoPlain($post['title'])) . '</h1>'
        . ($excerpt ? '<p>' . seoEscape($excerpt) . '</p>' : '')
        . '<p>By ' . seoEscape(seoPlain($post['author'] ?? '') ?: 'Arlotech') . '</p>'
        . $body . '</article>' . seoRelated($post, $posts)
        . '<p><a href="/contact">Talk to Arlotech about your project</a></p></main>';
}

function seoBlogMarkup(array $posts): string {
    $html = '<main style="max-width:900px;margin:35px auto;padding:24px;line-height:1.7;color:#14242b;font-family:sans-serif">'
        . '<h1>The Arlotech journal</h1><p>Helpful articles about design, development, websites and digital business.</p>'
        . '<nav aria-label="Published articles"><ul>';
    $cmsSlugs = [];
    foreach ($posts as $post) {
        $cmsSlugs[$post['slug']] = true;
        if (!seoPublished($post)) continue;
        $html .= '<li><a href="' . seoEscape('/blog/' . rawurlencode($post['slug'])) . '">'
            . seoEscape(seoPlain($post['title'])) . '</a></li>';
    }
    foreach (seoStaticBlogEntries($posts) as $post) {
        if (isset($cmsSlugs[$post['slug']])) continue;
        $html .= '<li><a href="' . seoEscape('/blog/' . rawurlencode($post['slug'])) . '">'
            . seoEscape($post['title']) . '</a></li>';
    }
    return $html . '</ul></nav><p><a href="/services">Our services</a> · <a href="/contact">Contact Arlotech</a></p></main>';
}

try {
    $mode = $_GET['mode'] ?? null;
    $requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    if (($mode === 'sitemap') && $requestPath === '/sitemap.xml') {
        seoSendSitemap(seoReadPosts());
        exit;
    }
    if (($mode === 'index') && in_array($requestPath, ['/blog', '/blog/'], true)) {
        $template = @file_get_contents(__DIR__ . '/seo-pages/blog.html');
        if ($template === false) throw new RuntimeException('Blog entry point missing.');
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: no-cache, must-revalidate');
        echo seoRootContent($template, seoBlogMarkup(seoReadPosts()));
        exit;
    }
    if (($mode === 'article') && preg_match('~^/blog/([^/]+)/?$~', $requestPath, $match)) {
        $slug = $_GET['slug'] ?? '';
        if (!seoSlug($slug) || rawurldecode($match[1]) !== $slug) {
            seoFail(404, 'Article not found');
            exit;
        }
        $posts = seoReadPosts();
        $matchPost = null;
        foreach ($posts as $post) {
            if ($post['slug'] === $slug) { $matchPost = $post; break; }
        }
        if ($matchPost && !seoPublished($matchPost)) {
            seoFail(404, 'Article not found'); // Drafts never become public.
            exit;
        }
        if ($matchPost) {
            $template = @file_get_contents(__DIR__ . '/index.html');
            if ($template === false) throw new RuntimeException('Website entry point missing.');
            header('Content-Type: text/html; charset=utf-8');
            header('Cache-Control: no-cache, must-revalidate');
            echo seoRootContent(seoUpdateHead($template, $matchPost), seoArticleMarkup($matchPost, $posts));
            exit;
        }
        // A curated static article remains public when its legacy CMS record is absent.
        // An explicit CMS draft is rejected by the check above.
        $staticArticle = __DIR__ . '/seo-pages/blog/' . $slug . '.html';
        if (is_file($staticArticle)) {
            header('Content-Type: text/html; charset=utf-8');
            header('Cache-Control: no-cache, must-revalidate');
            readfile($staticArticle);
            exit;
        }
        seoFail(404, 'Article not found');
        exit;
    }
    seoFail(404, 'Page not found');
} catch (Throwable $error) {
    error_log('Arlotech SEO entry point: ' . $error->getMessage());
    seoFail(503, 'The journal is temporarily unavailable');
}
