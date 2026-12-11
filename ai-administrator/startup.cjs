// Passenger loads CommonJS; the application remains an ES module.
(async () => {
  const [{ createServer }, { createStore }, { createSiteInspector }, { createGeminiProvider }] =
    await Promise.all([
      import('./server.mjs'),
      import('./store.mjs'),
      import('./site-inspector.mjs'),
      import('./gemini.mjs')
    ]);
  const siteRoot = process.env.SITE_ROOT;
  const postsFile = process.env.POSTS_FILE;
  const dataDir = process.env.AI_DATA_DIR;
  if (!siteRoot || !postsFile || !dataDir) {
    throw new Error('Configure SITE_ROOT, POSTS_FILE, and AI_DATA_DIR for the live installation.');
  }
  const store = createStore({ postsFile, dataDir });
  const provider = process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL
    ? createGeminiProvider()
    : undefined;
  const server = createServer({
    store,
    provider,
    inspectSite: createSiteInspector({ siteRoot }),
    siteRoot,
    adminPassword: process.env.ADMIN_PASSWORD,
    publicBaseUrl: process.env.PUBLIC_BASE_URL
  });
  // Passenger owns the public socket and intercepts the first HTTP listen call.
  server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => {
    console.log('Arlotech AI Administrator ready');
  });
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
