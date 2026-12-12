import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const root = process.cwd();

const pages = [
  ['index', 'index.html'],
  ['about', 'seo-pages/about.html'],
  ['services', 'seo-pages/services.html'],
  ['work', 'seo-pages/work.html'],
  ['process', 'seo-pages/process.html'],
  ['infrastructure', 'seo-pages/infrastructure.html'],
  ['blog', 'seo-pages/blog.html'],
  ['contact', 'seo-pages/contact.html'],
  ['reviews', 'seo-pages/reviews.html'],
  ['client-reviews', 'seo-pages/client-reviews.html'],
  ['privacy', 'seo-pages/privacy.html'],
  ['terms', 'seo-pages/terms.html'],
  ['admin', 'seo-pages/admin.html'],
  ['post-credibility', 'seo-pages/blog/professional-website-doubles-credibility.html'],
  ['post-small-business', 'seo-pages/blog/why-small-business-needs-website-2026.html'],
  ['post-seo', 'seo-pages/blog/10-seo-tips-that-work.html'],
  ['post-domain', 'seo-pages/blog/choosing-right-domain-name.html'],
  ['post-speed', 'seo-pages/blog/website-speed-matters.html'],
  ['post-ai', 'seo-pages/blog/ai-tools-every-entrepreneur-should-know.html'],
  ['post-brief', 'seo-pages/blog/website-project-brief-checklist.html'],
  ['post-online-store', 'seo-pages/blog/mistakes-to-avoid-launching-online-store.html'],
  ['not-found', 'seo-pages/not-found.html'],
];

const localRoutes = new Map([
  ['/about', '/seo-pages/about.html'],
  ['/services', '/seo-pages/services.html'],
  ['/work', '/seo-pages/work.html'],
  ['/process', '/seo-pages/process.html'],
  ['/infrastructure', '/seo-pages/infrastructure.html'],
  ['/blog', '/seo-pages/blog.html'],
  ['/contact', '/seo-pages/contact.html'],
  ['/reviews', '/seo-pages/reviews.html'],
  ['/client-reviews', '/seo-pages/client-reviews.html'],
  ['/privacy', '/seo-pages/privacy.html'],
  ['/terms', '/seo-pages/terms.html'],
  ['/admin', '/seo-pages/admin.html'],
  ['/blog/professional-website-doubles-credibility', '/seo-pages/blog/professional-website-doubles-credibility.html'],
  ['/blog/why-small-business-needs-website-2026', '/seo-pages/blog/why-small-business-needs-website-2026.html'],
  ['/blog/10-seo-tips-that-work', '/seo-pages/blog/10-seo-tips-that-work.html'],
  ['/blog/choosing-right-domain-name', '/seo-pages/blog/choosing-right-domain-name.html'],
  ['/blog/website-speed-matters', '/seo-pages/blog/website-speed-matters.html'],
  ['/blog/ai-tools-every-entrepreneur-should-know', '/seo-pages/blog/ai-tools-every-entrepreneur-should-know.html'],
  ['/blog/website-project-brief-checklist', '/seo-pages/blog/website-project-brief-checklist.html'],
  ['/blog/mistakes-to-avoid-launching-online-store', '/seo-pages/blog/mistakes-to-avoid-launching-online-store.html'],
]);

function routeDocuments(server) {
  server.middlewares.use((request, _response, next) => {
    const url = request.url || '/';
    const queryStart = url.indexOf('?');
    const pathname = queryStart === -1 ? url : url.slice(0, queryStart);
    const query = queryStart === -1 ? '' : url.slice(queryStart);
    const documentPath = localRoutes.get(pathname.replace(/\/$/, '') || '/');
    if (documentPath) request.url = `${documentPath}${query}`;
    next();
  });
}

// Development can use an isolated local PHP fixture. Production stays same-origin.
const apiProxyTarget = process.env.ARLOTECH_API_PROXY;

export default defineConfig({
  base: '/',
  publicDir: 'public',
  esbuild: { jsx: 'automatic' },
  resolve: { alias: { '@': resolve(root, 'src') } },
  server: {
    host: '127.0.0.1',
    watch: { ignored: ['**/.chrome-*'] },
    proxy: apiProxyTarget ? { '/api': { target: apiProxyTarget, changeOrigin: true } } : undefined,
  },
  plugins: [
    tailwindcss(),
    {
      name: 'arlotech-local-route-documents',
      configureServer: routeDocuments,
      configurePreviewServer: routeDocuments,
    },
  ],
  build: {
    outDir: resolve(root, 'site-build'),
    emptyOutDir: true,
    assetsDir: 'assets',
    rollupOptions: {
      input: Object.fromEntries(pages.map(([name, file]) => [name, resolve(root, file)])),
    },
  },
});
