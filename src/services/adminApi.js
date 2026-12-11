// The existing cPanel API authenticates protected calls with the admin password.
// Keep that credential in memory only: never persist it in browser storage.
export const ADMIN_IDLE_MS = 30 * 60 * 1000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export class AdminApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
  }
}

export function isPublishedPost(post) {
  return (!Object.hasOwn(post, 'status') || post.status === 'published') && ![false, 0, 'false'].includes(post.published);
}

export function validateImageFile(file) {
  if (!file) throw new AdminApiError('Choose an image to upload.');
  if (!/\.(jpe?g|png|webp|gif)$/i.test(file.name || '')) {
    throw new AdminApiError('Choose a JPG, PNG, WebP or GIF image.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new AdminApiError('Choose an image smaller than 5 MB.');
  }
  if (file.size === 0) throw new AdminApiError('That image is empty. Choose another file.');
}

export function createAdminApi({
  fetchImpl = (...args) => globalThis.fetch(...args),
  now = () => Date.now(),
  baseUrl = '/api',
  idleMs = ADMIN_IDLE_MS,
  timeoutMs = 20000,
} = {}) {
  let credential = '';
  let expiresAt = 0;
  let revision = 0;
  const listeners = new Set();
  const pending = new Set();
  const endpoint = (file) => `${baseUrl.replace(/\/$/, '')}/${file}`;

  function notify(reason) {
    const state = { authenticated: Boolean(credential), expiresAt, reason };
    listeners.forEach((listener) => listener(state));
  }

  function clearSession(reason = 'logout') {
    credential = '';
    expiresAt = 0;
    revision += 1;
    for (const controller of pending) controller.abort();
    pending.clear();
    notify(reason);
  }

  function getSession() {
    if (credential && expiresAt <= now()) clearSession('expired');
    return { authenticated: Boolean(credential), expiresAt };
  }

  function touch() {
    if (getSession().authenticated) expiresAt = now() + idleMs;
  }

  async function request(file, { method = 'GET', body, authenticated = true, multipart = false } = {}) {
    const requestRevision = revision;
    const headers = { Accept: 'application/json' };
    if (authenticated) {
      if (!getSession().authenticated) {
        throw new AdminApiError('Your session has ended. Sign in again to continue.', 401);
      }
      headers.Authorization = `Bearer ${credential}`;
      touch();
    }
    if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json';

    const controller = new AbortController();
    pending.add(controller);
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetchImpl(endpoint(file), {
        method,
        headers,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
        ...(body === undefined ? {} : { body: multipart ? body : JSON.stringify(body) }),
      });
      let payload;
      try {
        payload = await response.json();
      } catch {
        if (response.status === 401 && authenticated) clearSession('unauthorized');
        throw new AdminApiError('The admin service is unavailable. Check that the PHP API is running, then try again.', response.status);
      }
      if (!response.ok) {
        if (response.status === 401 && authenticated) clearSession('unauthorized');
        throw new AdminApiError(payload?.error || `The request failed (${response.status}). Please try again.`, response.status);
      }
      if (requestRevision !== revision) {
        throw new AdminApiError('Your session has ended. Sign in again to continue.', 401);
      }
      return payload;
    } catch (error) {
      if (error instanceof AdminApiError) throw error;
      if (timedOut) throw new AdminApiError('The server took too long to respond. Check your connection and try again.', 408);
      if (controller.signal.aborted) throw new AdminApiError('The request was cancelled because your session ended.', 401);
      throw new AdminApiError('Could not reach the admin service. Check your connection and try again.');
    } finally {
      clearTimeout(timeout);
      pending.delete(controller);
    }
  }

  return {
    getSession,
    touch,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async login(password) {
      if (!password) throw new AdminApiError('Enter your admin password.');
      const response = await request('auth.php', { method: 'POST', authenticated: false, body: { password } });
      if (response?.success !== true) throw new AdminApiError('The server could not confirm your sign-in. Please try again.');
      credential = password;
      expiresAt = now() + idleMs;
      notify('login');
      return getSession();
    },
    logout() {
      clearSession('logout');
    },
    async listPosts() {
      const posts = await request('posts.php?admin=1');
      if (!Array.isArray(posts)) throw new AdminApiError('The server returned an invalid article list. Please try again.');
      return posts;
    },
    createPost(post) {
      return request('posts.php', { method: 'POST', body: post });
    },
    updatePost(slug, post) {
      return request('posts.php', { method: 'PUT', body: { ...post, slug } });
    },
    deletePost(slug) {
      return request('posts.php', { method: 'DELETE', body: { slug } });
    },
    async listReviews() {
      const reviews = await request('reviews.php');
      if (!Array.isArray(reviews)) throw new AdminApiError('The server returned an invalid review list. Please try again.');
      return reviews;
    },
    moderateReview(id, status) {
      if (!['approved', 'rejected'].includes(status)) throw new AdminApiError('Choose an approved or rejected review status.');
      return request('reviews.php', { method: 'PUT', body: { id, status } });
    },
    async uploadImage(file) {
      validateImageFile(file);
      if (!getSession().authenticated) throw new AdminApiError('Your session has ended. Sign in again to upload an image.', 401);
      const body = new FormData();
      body.append('image', file);
      // The form field is required by cPanel hosts that strip auth headers.
      body.append('_token', credential);
      const result = await request('upload.php', { method: 'POST', body, multipart: true });
      if (typeof result?.url !== 'string' || !/^\/uploads\/[a-zA-Z0-9._-]+$/.test(result.url)) {
        throw new AdminApiError('The server did not return a valid image URL. Please try again.');
      }
      return result.url;
    },
  };
}

export const adminApi = createAdminApi();
