import { createServer as createHttpServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGeminiProvider } from './gemini.mjs';
import { runBlogAssistant } from './blog-assistant.mjs';
import { createStore } from './store.mjs';
import { createSiteInspector } from './site-inspector.mjs';
import { searchWebImages, verifyWebImage, persistPixabayImage } from './image-search.mjs';
import { saveManualPhoto } from './manual-upload.mjs';
import { defaultSiteRoot } from './site-paths.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const sessionLifetimeMs = 8 * 60 * 60 * 1000;
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2'
};

function sendJson(res, status, value, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(value));
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function safeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const leftHash = createHash('sha256').update(left).digest();
  const rightHash = createHash('sha256').update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

async function readJson(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
    throw httpError(415, 'Send JSON in the request body.');
  }
  const limit = 32_768;
  if (Number(req.headers['content-length']) > limit) throw httpError(413, 'Request body is too large.');
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw httpError(413, 'Request body is too large.');
    chunks.push(chunk);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('JSON object required');
    }
    return parsed;
  } catch {
    throw httpError(400, 'Invalid JSON body.');
  }
}

function readCookies(header = '') {
  const cookies = new Map();
  for (const pair of header.split(';')) {
    const index = pair.indexOf('=');
    if (index > 0) cookies.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
  }
  return cookies;
}

function rateLimit(buckets, key, limit, periodMs) {
  const now = Date.now();
  const state = buckets.get(key);
  if (!state || state.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + periodMs });
    return false;
  }
  state.count++;
  return state.count > limit;
}

function publicOrigin(req, configuredUrl) {
  if (configuredUrl) {
    const url = new URL(configuredUrl);
    if (req.headers.host !== url.host) throw httpError(400, 'Invalid host.');
    return url.origin;
  }
  const host = req.headers.host ?? '';
  if (!/^(?:localhost|127\.0\.0\.1):\d{1,5}$/.test(host)) {
    throw httpError(400, 'Invalid local host.');
  }
  return `http://${host}`;
}

function verifyOrigin(req, origin) {
  if (req.headers.origin !== origin) throw httpError(403, 'Request origin was rejected.');
}

async function serveFile(req, res, pathname, publicDir) {
  const requested = pathname === '/' ? '/index.html' : pathname;
  if (requested.split('/').some(part => part.startsWith('.') && part !== '') ||
      !contentTypes[extname(requested)]) {
    throw httpError(404, 'Page not found.');
  }
  const base = await realpath(publicDir);
  const candidate = resolve(base, '.' + requested);
  const file = await realpath(candidate).catch(() => null);
  if (!file || file !== base && !file.startsWith(base + sep)) {
    throw httpError(404, 'Page not found.');
  }
  const info = await stat(file);
  if (!info.isFile()) throw httpError(404, 'Page not found.');
  res.writeHead(200, {
    'Content-Type': contentTypes[extname(file)],
    'Content-Length': info.size,
    'Cache-Control': 'no-store'
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(file).pipe(res);
}

export function createServer({
  store,
  provider,
  inspectSite,
  diagnose,
  imageSearch = searchWebImages,
  imageVerify = verifyWebImage,
  siteRoot = defaultSiteRoot(),
  adminPassword,
  publicDir = resolve(root, 'public'),
  publicBaseUrl
}) {
  if (!store || typeof adminPassword !== 'string' || adminPassword.length < 12) {
    throw new Error('Configure a strong ADMIN_PASSWORD and a store.');
  }
  if (publicBaseUrl && new URL(publicBaseUrl).protocol !== 'https:') {
    throw new Error('PUBLIC_BASE_URL must use HTTPS.');
  }
  const secure = Boolean(publicBaseUrl);
  const cookieName = secure ? '__Host-arlotech_ai' : 'arlotech_ai';
  const sessions = new Map();
  const loginAttempts = new Map();
  const chatRequests = new Map();

  const server = createHttpServer(async (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, nosnippet');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https://images.pexels.com https://cdn.pixabay.com https://pixabay.com; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try {
      const origin = publicOrigin(req, publicBaseUrl);
      const url = new URL(req.url ?? '/', origin);
      const pathname = url.pathname;
      const method = req.method;
      if (method === 'POST') verifyOrigin(req, origin);

      if (pathname === '/api/login' && method === 'POST') {
        const ip = req.socket.remoteAddress ?? 'unknown';
        if (rateLimit(loginAttempts, ip, 5, 15 * 60 * 1000)) {
          throw httpError(429, 'Too many sign-in attempts. Try again later.');
        }
        const { password } = await readJson(req);
        if (!safeEqual(password, adminPassword)) throw httpError(401, 'Invalid password.');
        loginAttempts.delete(ip);
        const token = randomBytes(32).toString('base64url');
        const session = { csrfToken: randomBytes(32).toString('base64url'), expiresAt: Date.now() + sessionLifetimeMs };
        if (typeof store.saveSession === 'function') await store.saveSession(token, session);
        else sessions.set(token, session);
        sendJson(res, 200, {
          authenticated: true,
          csrfToken: session.csrfToken,
          providerConfigured: Boolean(provider)
        }, {
          'Set-Cookie': `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${sessionLifetimeMs / 1000}${secure ? '; Secure' : ''}`
        });
        return;
      }

      const token = readCookies(req.headers.cookie).get(cookieName);
      const session = typeof store.getSession === 'function'
        ? await store.getSession(token)
        : sessions.get(token);
      if (session && session.expiresAt <= Date.now()) sessions.delete(token);
      const authenticated = Boolean(session && session.expiresAt > Date.now());
      if (pathname === '/api/session' && method === 'GET') {
        sendJson(res, 200, authenticated
          ? { authenticated: true, csrfToken: session.csrfToken, providerConfigured: Boolean(provider) }
          : { authenticated: false });
        return;
      }
      if (pathname.startsWith('/api/')) {
        if (!authenticated) throw httpError(401, 'Sign in to continue.');
        if (method === 'POST' && !safeEqual(req.headers['x-csrf-token'], session.csrfToken)) {
          throw httpError(403, 'Session verification failed.');
        }
        if (pathname === '/api/logout' && method === 'POST') {
          if (typeof store.revokeSession === 'function') await store.revokeSession(token);
          else sessions.delete(token);
          sendJson(res, 200, { authenticated: false }, {
            'Set-Cookie': `${cookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`
          });
          return;
        }
        if (pathname === '/api/conversations' && method === 'GET') {
          sendJson(res, 200, typeof store.listConversations === 'function' ? await store.listConversations() : []);
          return;
        }
        if (pathname === '/api/memory' && method === 'GET') {
          sendJson(res, 200, { notes: typeof store.getMemoryNotes === 'function' ? await store.getMemoryNotes() : '' });
          return;
        }
        if (pathname === '/api/memory' && method === 'POST') {
          if (typeof store.saveMemoryNotes !== 'function') throw httpError(501, 'Memory notes are not available.');
          const { notes } = await readJson(req);
          const saved = await store.saveMemoryNotes(notes);
          sendJson(res, 200, { notes: saved });
          return;
        }
        if (pathname === '/api/manual-proposals' && method === 'POST') {
          if (typeof store.createManualProposal !== 'function') throw httpError(501, 'Article editor is not available.');
          const submitted = await readJson(req);
          sendJson(res, 201, await store.createManualProposal(submitted));
          return;
        }
        if (pathname === '/api/images/search' && method === 'GET') {
          if (rateLimit(chatRequests, 'images:' + token, 50, 60 * 60 * 1000))
            throw httpError(429, 'Too many image searches. Try again later.');
          const query = url.searchParams.get('q') || '';
          if (query.length < 3 || query.length > 100) throw httpError(400, 'Enter a search phrase of 3 to 100 characters.');
          sendJson(res, 200, { images: await imageSearch(query) });
          return;
        }
        const manualPhotoMatch = /^\/api\/proposals\/([a-f0-9-]{36})\/manual-image$/.exec(pathname);
        if (manualPhotoMatch && method === 'POST') {
          if (typeof store.setProposalImage !== 'function' || typeof store.listProposals !== 'function') {
            throw httpError(501, 'Photo uploads are not available.');
          }
          if (rateLimit(chatRequests, 'uploads:' + token, 20, 60 * 60 * 1000)) {
            throw httpError(429, 'Too many photo uploads. Try again later.');
          }
          // Check pending status before accepting bytes. The store checks again
          // when attaching the image, in case the proposal status changed.
          const proposal = (await store.listProposals()).find(item => item.id === manualPhotoMatch[1]);
          if (!proposal) throw httpError(404, 'Article draft not found.');
          if (proposal.status !== 'pending') throw httpError(409, 'Only pending drafts can change their cover.');
          const header = key => {
            const value = req.headers[key] || '';
            if (typeof value !== 'string' || value.length > 700) throw httpError(400, 'Invalid photo metadata.');
            try { return decodeURIComponent(value); }
            catch { throw httpError(400, 'Invalid photo metadata.'); }
          };
          const selection = await saveManualPhoto(req, {
            siteRoot,
            provider: header('x-photo-provider'),
            sourceUrl: header('x-photo-source'),
            creator: header('x-photo-creator'),
            alt: header('x-photo-alt')
          });
          sendJson(res, 200, await store.setProposalImage(manualPhotoMatch[1], selection));
          return;
        }
        const imageMatch = /^\/api\/proposals\/([a-f0-9-]{36})\/image$/.exec(pathname);
        if (imageMatch && method === 'POST') {
          if (typeof store.setProposalImage !== 'function') throw httpError(501, 'Cover selection is not available.');
          const { fileTitle } = await readJson(req);
          const verified = fileTitle === null ? null : await imageVerify(fileTitle);
          const selection = verified?.provider === 'Pixabay'
            ? await persistPixabayImage(verified, { siteRoot }) : verified;
          sendJson(res, 200, await store.setProposalImage(imageMatch[1], selection));
          return;
        }
        if (pathname === '/api/articles' && method === 'GET') {
          sendJson(res, 200, await store.getArticles());
          return;
        }
        if (pathname === '/api/proposals' && method === 'GET') {
          sendJson(res, 200, await store.listProposals());
          return;
        }
        if (pathname === '/api/activity' && method === 'GET') {
          sendJson(res, 200, await store.listActivity());
          return;
        }
        if (pathname === '/api/usage' && method === 'GET') {
          sendJson(res, 200, await store.getUsage());
          return;
        }
        if (pathname === '/api/diagnostics' && method === 'GET') {
          const runDiagnostics = diagnose ?? (await import('./diagnostics.mjs')).diagnoseSite;
          sendJson(res, 200, await runDiagnostics({ siteRoot }));
          return;
        }
        const conversationMatch = /^\/api\/conversations\/([a-f0-9-]{36})$/.exec(pathname);
        if (conversationMatch && method === 'GET') {
          sendJson(res, 200, await store.getConversation(conversationMatch[1]));
          return;
        }
        if (pathname === '/api/chat' && method === 'POST') {
          if (!provider) throw httpError(503, 'Configure Gemini on the server to use the assistant.');
          if (rateLimit(chatRequests, token, 30, 60 * 60 * 1000)) {
            throw httpError(429, 'Chat limit reached. Try again later.');
          }
          const { message, conversationId: requestedConversationId } = await readJson(req);
          if (requestedConversationId !== undefined &&
              (typeof requestedConversationId !== 'string' || !/^[a-f0-9-]{36}$/.test(requestedConversationId))) {
            throw httpError(400, 'Invalid conversation ID.');
          }
          const conversationId = requestedConversationId ?? randomUUID();
          const history = await store.getConversation(conversationId);
          const result = await runBlogAssistant({
            provider,
            listPosts: () => store.getArticles(),
            prompt: message,
            history,
            inspectSite,
            memoryNotes: typeof store.getMemoryNotes === 'function' ? await store.getMemoryNotes() : ''
          });
          let proposal = null;
          let suggestedImages = [];
          if (result.proposal) {
            proposal = await store.createProposal({
              proposal: result.proposal,
              prompt: message,
              message: result.message,
              tokens: result.tokens,
              conversationId
            });
            // Gemini suggests a subject. Pexels/Pixabay supply real photos.
            // Results are suggestions only and never auto-publish.
            const photoQuery = result.proposal.photoSearchQuery ||
              [result.proposal.title, result.proposal.category].filter(Boolean).join(' ').slice(0, 100);
            if (photoQuery.length >= 3) {
              try {
                suggestedImages = await imageSearch(photoQuery, { fast: true });
              } catch {
                // Photo search outages must not lose an otherwise valid draft.
              }
            }
          } else {
            await store.appendConversation(conversationId, [
              { role: 'user', text: message },
              { role: 'assistant', text: result.message, tokens: result.tokens }
            ]);
          }
          sendJson(res, 200, { conversationId, message: result.message, proposal, suggestedImages, tokens: result.tokens });
          return;
        }
        const proposalMatch = /^\/api\/proposals\/([a-f0-9-]{36})\/(approve|reject|rollback)$/.exec(pathname);
        if (proposalMatch && method === 'POST') {
          const [, id, action] = proposalMatch;
          const proposal = action === 'approve'
            ? await store.approveProposal(id)
            : action === 'reject'
              ? await store.rejectProposal(id)
              : await store.rollbackApproval(id);
          sendJson(res, 200, proposal);
          return;
        }
        throw httpError(404, 'API route not found.');
      }
      if (method !== 'GET' && method !== 'HEAD') throw httpError(405, 'Method not allowed.');
      await serveFile(req, res, pathname, publicDir);
    } catch (error) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500;
      const requestId = randomUUID();
      if (status >= 500) {
        // Log only controlled fields: SDK error messages may include credentials or request data.
        console.error('AI administrator request failed', JSON.stringify({
          requestId,
          status,
          code: typeof error.code === 'string' && /^gemini_[a-z]+$/.test(error.code) ? error.code : 'internal_error',
          upstreamStatus: Number.isInteger(error.upstreamStatus) ? error.upstreamStatus : null
        }));
      }
      res.setHeader('X-Request-ID', requestId);
      sendJson(res, status, {
        error: status === 500 ? 'The request could not be completed.' : error.message,
        ...(status >= 500 ? { requestId } : {})
      });
    }
  });
  server.requestTimeout = 20_000;
  server.headersTimeout = 10_000;
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 3000);
  const publicBaseUrl = process.env.PUBLIC_BASE_URL;
  const siteRoot = process.env.SITE_ROOT ?? defaultSiteRoot();
  if (!['127.0.0.1', 'localhost'].includes(host) && !publicBaseUrl) {
    throw new Error('Configure HTTPS PUBLIC_BASE_URL before binding to a public interface.');
  }
  const store = createStore({
    postsFile: process.env.POSTS_FILE ?? resolve(siteRoot, 'api/posts.json'),
    dataDir: process.env.AI_DATA_DIR ?? resolve(root, 'data')
  });
  const inspectSite = createSiteInspector({ siteRoot });
  let provider;
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL) {
    provider = createGeminiProvider();
  }
  const server = createServer({
    store,
    provider,
    inspectSite,
    siteRoot,
    adminPassword: process.env.ADMIN_PASSWORD,
    publicBaseUrl
  });
  server.listen(port, host, () => {
    console.log(`Arlotech AI Administrator listening on ${publicBaseUrl ?? `http://${host}:${port}`}`);
  });
}
