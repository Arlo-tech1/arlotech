import { resolve } from 'node:path';
import { defineConfig } from 'vite';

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
  ['post-credibility', 'seo-pages/blog/professional-website-doubles-credibility.html'],
  ['post-small-business', 'seo-pages/blog/why-small-business-needs-website-2026.html'],
  ['post-seo', 'seo-pages/blog/10-seo-tips-that-work.html'],
  ['post-domain', 'seo-pages/blog/choosing-right-domain-name.html'],
  ['post-speed', 'seo-pages/blog/website-speed-matters.html'],
  ['post-ai', 'seo-pages/blog/ai-tools-every-entrepreneur-should-know.html'],
];

const localRoutes = new Map([
  ['/about', '/seo-pages/about.html'],
  ['/services', '/seo-pages/services.html'],
  ['/work', '/seo-pages/work.html'],
  ['/process', '/seo-pages/process.html'],
  ['/infrastructure', '/seo-pages/infrastructure.html'],
  ['/blog', '/seo-pages/blog.html'],
  ['/contact', '/seo-pages/contact.html'],
  ['/privacy', '/seo-pages/privacy.html'],
  ['/terms', '/seo-pages/terms.html'],
  ['/admin', '/legacy-admin.html'],
  ['/blog/professional-website-doubles-credibility', '/seo-pages/blog/professional-website-doubles-credibility.html'],
  ['/blog/why-small-business-needs-website-2026', '/seo-pages/blog/why-small-business-needs-website-2026.html'],
  ['/blog/10-seo-tips-that-work', '/seo-pages/blog/10-seo-tips-that-work.html'],
  ['/blog/choosing-right-domain-name', '/seo-pages/blog/choosing-right-domain-name.html'],
  ['/blog/website-speed-matters', '/seo-pages/blog/website-speed-matters.html'],
  ['/blog/ai-tools-every-entrepreneur-should-know', '/seo-pages/blog/ai-tools-every-entrepreneur-should-know.html'],
]);

export default defineConfig({
  base: '/',
  publicDir: false,
  esbuild: { jsx: 'automatic' },
  server: {
    host: '127.0.0.1',
    watch: { ignored: ['**/.chrome-*'] },
  },
  plugins: [
    {
      name: 'arlotech-local-route-documents',
      configureServer(server) {
        server.middlewares.use((request, _response, next) => {
          const [pathname, query = ''] = (request.url || '/').split('?');
          const documentPath = localRoutes.get(pathname.replace(/\/$/, '') || '/');
          if (documentPath) request.url = `${documentPath}${query ? `?${query}` : ''}`;
          next();
        });
      },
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
