import { randomUUID, createHash } from 'node:crypto';
import { mkdir, open, readFile, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultSiteRoot } from './site-paths.mjs';

const defaultDataDir = fileURLToPath(new URL('./data/', import.meta.url));
const limits = { slug: 100, title: 160, excerpt: 320, category: 80 };
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function fail(status, message) {
  return Object.assign(new Error(message), { status });
}

function fingerprint(value) {
  return createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
}

async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

async function writeAtomic(file, contents) {
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}.${randomUUID()}.tmp`);
  let handle;
  try {
    const mode = (await stat(file).catch(error => {
      if (error.code === 'ENOENT') return { mode: 0o600 };
      throw error;
    })).mode & 0o777;
    handle = await open(temporary, 'wx', mode);
    await handle.writeFile(contents);
    await handle.chmod(mode);
    await handle.sync();
    await handle.close();
    handle = null;
    await rename(temporary, file);
  } finally {
    if (handle) await handle.close();
    await unlink(temporary).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}

async function readPosts(file) {
  const posts = await readJson(file);
  if (!Array.isArray(posts) || posts.some(post => !post || typeof post !== 'object' || typeof post.slug !== 'string')) {
    throw new Error('The blog data file is invalid.');
  }
  return posts;
}

function validateDraft(draft) {
  if (!draft || !['create', 'edit'].includes(draft.operation)) {
    throw fail(400, 'Invalid article operation.');
  }
  const result = { operation: draft.operation };
  for (const [field, maxLength] of Object.entries(limits)) {
    if (typeof draft[field] !== 'string' || !draft[field].trim() || draft[field].length > maxLength) {
      throw fail(400, `Invalid ${field}.`);
    }
    result[field] = draft[field].trim();
  }
  if (!slugPattern.test(result.slug)) throw fail(400, 'Invalid slug.');
  if (typeof draft.photoSearchQuery === 'string' && draft.photoSearchQuery.trim().length >= 3 && draft.photoSearchQuery.length <= 100) {
    result.photoSearchQuery = draft.photoSearchQuery.trim();
  }
  if (typeof draft.content === 'string') {
    const htmlOrText = draft.content.trim();
    if (!htmlOrText || htmlOrText.length > 16_000) throw fail(400, 'Article body must contain 1 to 16,000 characters.');
    result.content = htmlOrText;
  } else {
    if (!Array.isArray(draft.content) || draft.content.length < 1 || draft.content.length > 40 ||
        draft.content.some(paragraph => typeof paragraph !== 'string' || !paragraph.trim() || paragraph.length > 2000) ||
        draft.content.reduce((length, paragraph) => length + paragraph.length, 0) > 16_000) {
      throw fail(400, 'Invalid article paragraphs.');
    }
    result.content = draft.content.map(paragraph => paragraph.trim());
  }
  return result;
}

function articleFromDraft(draft, original) {
  const { operation, ...content } = draft;
  if (operation === 'edit') return { ...original, ...content };
  const sourceText = Array.isArray(content.content) ? content.content.join(' ') : content.content.replace(/<[^>]*>/g, ' ');
  const words = sourceText.trim().split(/\s+/).filter(Boolean).length;
  return {
    ...content,
    date: new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).format(new Date()),
    readTime: `${Math.max(1, Math.ceil(words / 200))} min read`,
    author: 'Christopher Segun Ekundayo',
    featured: false,
    image: typeof content.image === 'string' ? content.image : ''
  };
}

function addActivity(state, type, details = {}) {
  state.activity.unshift({ id: randomUUID(), type, at: new Date().toISOString(), ...details });
}

function stateTemplate() {
  return { version: 1, proposals: [], conversations: {}, activity: [], sessions: {}, memoryNotes: '' };
}

async function readState(file) {
  try {
    const state = await readJson(file);
    if (state.version !== 1 || !Array.isArray(state.proposals) ||
        !Array.isArray(state.activity) || !state.conversations || typeof state.conversations !== 'object') {
      throw new Error('The administrator state file is invalid.');
    }
    if (!state.sessions || typeof state.sessions !== 'object' || Array.isArray(state.sessions)) state.sessions = {};
    if (typeof state.memoryNotes !== 'string') state.memoryNotes = '';
    return state;
  } catch (error) {
    if (error.code === 'ENOENT') return stateTemplate();
    throw error;
  }
}

function validateConversationEntries(entries) {
  if (!Array.isArray(entries) || !entries.length || entries.length > 4) {
    throw fail(400, 'Invalid conversation entries.');
  }
  return entries.map(entry => {
    if (!['user', 'assistant'].includes(entry?.role) || typeof entry.text !== 'string' ||
        !entry.text.trim() || entry.text.length > (entry.role === 'user' ? 4000 : 16_000)) {
      throw fail(400, 'Invalid conversation entry.');
    }
    return {
      role: entry.role,
      text: entry.text.trim(),
      at: new Date().toISOString(),
      ...(Number.isSafeInteger(entry.tokens) && entry.tokens >= 0 ? { tokens: entry.tokens } : {})
    };
  });
}

export function createStore({
  postsFile = path.join(defaultSiteRoot(), 'api', 'posts.json'),
  dataDir = defaultDataDir
} = {}) {
  const articlePath = typeof postsFile === 'string' ? path.resolve(postsFile) : fileURLToPath(postsFile);
  const directory = typeof dataDir === 'string' ? path.resolve(dataDir) : fileURLToPath(dataDir);
  const statePath = path.join(directory, 'state.json');
  const lockPath = path.join(directory, '.store.lock');
  const postsLockPath = path.join(path.dirname(articlePath), '.posts.lock');
  const backupDirectory = path.join(directory, 'backups');

  async function withFileLock(file, work) {
    const deadline = Date.now() + 10_000;
    let lock;
    while (!lock) {
      try {
        lock = await open(file, 'wx', 0o600);
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        const age = Date.now() - (await stat(file).catch(() => ({ mtimeMs: Date.now() }))).mtimeMs;
        if (age > 60_000) {
          await unlink(file).catch(error => {
            if (error.code !== 'ENOENT') throw error;
          });
        }
        if (Date.now() >= deadline) throw fail(503, 'The blog store is busy. Try again.');
        await new Promise(resolve => setTimeout(resolve, 25 + Math.floor(Math.random() * 25)));
      }
    }
    try {
      await lock.writeFile(String(process.pid));
      return await work();
    } finally {
      await lock.close();
      await unlink(file).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
  }

  async function withLock(work) {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    return withFileLock(lockPath, work);
  }

  async function withPostsLock(work) {
    return withFileLock(postsLockPath, work);
  }

  async function save(state) {
    await writeAtomic(statePath, JSON.stringify(state, null, 2) + '\n');
  }

  async function load() {
    const state = await readState(statePath);
    const interrupted = state.proposals.filter(proposal => ['publishing', 'rolling_back'].includes(proposal.status));
    if (!interrupted.length) return state;
    const posts = await readPosts(articlePath);
    const currentHash = fingerprint(posts);
    let changed = false;
    for (const proposal of interrupted) {
      const transaction = proposal.transaction;
      if (currentHash === transaction.afterHash) {
        proposal.status = transaction.resultStatus;
        proposal.updatedAt = new Date().toISOString();
        if (transaction.resultStatus === 'approved') proposal.publishedAt = proposal.updatedAt;
        addActivity(state, transaction.resultStatus === 'approved' ? 'proposal_approved' : 'approval_rolled_back',
          { proposalId: proposal.id, slug: proposal.slug, recovered: true });
      } else if (currentHash === transaction.beforeHash) {
        proposal.status = transaction.previousStatus;
        proposal.updatedAt = new Date().toISOString();
        if (transaction.resultStatus === 'approved') {
          delete proposal.article;
          delete proposal.articleHash;
          delete proposal.backupName;
        }
        addActivity(state, 'operation_interrupted', { proposalId: proposal.id, slug: proposal.slug });
      } else {
        proposal.status = 'conflict';
        proposal.updatedAt = new Date().toISOString();
        addActivity(state, 'operation_conflict', { proposalId: proposal.id, slug: proposal.slug });
      }
      delete proposal.transaction;
      changed = true;
    }
    if (changed) await save(state);
    return state;
  }

  function proposalById(state, id) {
    if (typeof id !== 'string' || !/^[a-f\d-]{36}$/i.test(id)) throw fail(404, 'Proposal not found.');
    const proposal = state.proposals.find(item => item.id === id);
    if (!proposal) throw fail(404, 'Proposal not found.');
    return proposal;
  }

  function conversationIdOrNew(id) {
    if (id === undefined || id === null) return randomUUID();
    if (typeof id !== 'string' || !/^[a-f\d-]{36}$/i.test(id)) throw fail(400, 'Invalid conversation ID.');
    return id;
  }

  return {
    // Sessions are stored with the same private lock as AI conversations.
    // Store the SHA-256 of the bearer token, never the raw browser cookie.
    async saveSession(token, session) {
      if (typeof token !== 'string' || !/^[a-zA-Z0-9_-]{30,128}$/.test(token) ||
          typeof session?.csrfToken !== 'string' || !Number.isFinite(session?.expiresAt)) {
        throw fail(400, 'Invalid session.');
      }
      return withLock(async () => {
        const state = await load();
        const now = Date.now();
        for (const [key, entry] of Object.entries(state.sessions)) {
          if (!entry || entry.expiresAt <= now) delete state.sessions[key];
        }
        state.sessions[fingerprint(token)] = { csrfToken: session.csrfToken, expiresAt: session.expiresAt };
        await save(state);
      });
    },
    async getSession(token) {
      if (typeof token !== 'string' || !/^[a-zA-Z0-9_-]{30,128}$/.test(token)) return null;
      return withLock(async () => {
        const state = await load();
        const record = state.sessions[fingerprint(token)];
        if (!record || !Number.isFinite(record.expiresAt) || record.expiresAt <= Date.now()) return null;
        return { csrfToken: record.csrfToken, expiresAt: record.expiresAt };
      });
    },
    async revokeSession(token) {
      if (typeof token !== 'string') return;
      return withLock(async () => {
        const state = await load();
        delete state.sessions[fingerprint(token)];
        await save(state);
      });
    },
    async getMemoryNotes() {
      return withLock(async () => String((await load()).memoryNotes || ''));
    },
    async saveMemoryNotes(notes) {
      if (typeof notes !== 'string' || notes.length > 4000) throw fail(400, 'Memory notes must contain fewer than 4,000 characters.');
      return withLock(async () => {
        const state = await load();
        state.memoryNotes = notes.trim();
        addActivity(state, 'memory_updated', { length: state.memoryNotes.length });
        await save(state);
        return state.memoryNotes;
      });
    },
    async listConversations() {
      return withLock(async () => {
        const state = await load();
        return Object.entries(state.conversations).map(([id, messages]) => {
          const first = messages.find(item => item.role === 'user');
          const last = messages.at(-1);
          return {
            id,
            title: String(first?.text || 'Conversation').replace(/\s+/g, ' ').slice(0, 90),
            updatedAt: last?.at || null,
            messageCount: messages.length
          };
        }).sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0)).slice(0, 60);
      });
    },
    async createManualProposal(input) {
      const draft = validateDraft(input);
      return withLock(async () => {
        const posts = await readPosts(articlePath);
        const original = posts.find(post => post.slug === draft.slug);
        if (draft.operation === 'edit' && !original) throw fail(409, 'This article no longer exists.');
        if (draft.operation === 'create' && original) throw fail(409, 'This article slug is already in use.');
        const state = await load();
        const record = {
          id: randomUUID(), status: 'pending', operation: draft.operation, slug: draft.slug,
          draft, originalHash: original ? fingerprint(original) : null,
          conversationId: null, tokens: null,
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
        };
        state.proposals.unshift(record);
        addActivity(state, 'proposal_created', { proposalId: record.id, slug: draft.slug, operation: draft.operation, source: 'manual' });
        await save(state);
        return record;
      });
    },
    async setProposalImage(id, image) {
      if (image !== null) {
        const sourceAllowed = image?.provider === 'Pexels'
          ? /^https:\/\/www\.pexels\.com\/photo\//i.test(image.sourceUrl || '')
          : image?.provider === 'Pixabay'
            ? /^https:\/\/pixabay\.com\//i.test(image.sourceUrl || '')
            : image?.provider === 'Manual upload'
              ? (!image.sourceUrl || /^https:\/\/(?:www\.pexels\.com\/photo\/|pixabay\.com\/photos\/)/i.test(image.sourceUrl))
              : false;
        // Pixabay photos are downloaded into the public uploads directory before
        // selection, not hotlinked from temporary external image URLs.
        const imageUrlAllowed = typeof image?.url === 'string' &&
          (image.provider === 'Pexels'
            ? /^https:\/\/images\.pexels\.com\/photos\//i.test(image.url)
            : image.provider === 'Pixabay'
              ? /^\/uploads\/arlotech-pixabay-[1-9][0-9]*-[a-f0-9]{16}\.(?:jpg|png|webp)$/.test(image.url)
              : image.provider === 'Manual upload'
                ? /^\/uploads\/arlotech-manual-[a-f0-9-]{36}\.(?:jpg|png|webp)$/.test(image.url)
                : false);
        if (!image || !sourceAllowed || !imageUrlAllowed ||
            typeof image.license !== 'string' || image.license.length > 50 ||
            typeof image.creator !== 'string' || image.creator.length > 220) {
          throw fail(400, 'Select a verified, properly credited photo.');
        }
      }
      return withLock(async () => {
        const state = await load();
        const record = proposalById(state, id);
        if (record.status !== 'pending') throw fail(409, 'Only pending article drafts can change their cover.');
        if (image === null) {
          delete record.draft.image;
          delete record.draft.imageCredit;
          delete record.draft.imageSource;
          delete record.draft.imageLicense;
          delete record.draft.imageAlt;
        } else {
          record.draft.image = image.url;
          record.draft.imageCredit = image.creator;
          record.draft.imageSource = image.sourceUrl;
          record.draft.imageLicense = image.license;
          record.draft.imageAlt = image.alt || image.title || 'Article photograph';
        }
        record.updatedAt = new Date().toISOString();
        addActivity(state, 'proposal_cover_updated', { proposalId: id, slug: record.slug });
        await save(state);
        return record;
      });
    },
    async getArticles() {
      return readPosts(articlePath);
    },
    async listProposals() {
      return withLock(async () => (await load()).proposals);
    },
    async listActivity() {
      return withLock(async () => (await load()).activity);
    },
    async getUsage() {
      return withLock(async () => {
        const state = await load();
        let totalTokens = 0;
        let trackedResponses = 0;
        for (const messages of Object.values(state.conversations)) {
          for (const message of messages) {
            if (message.role !== 'assistant' || !Number.isSafeInteger(message.tokens) || message.tokens < 0) continue;
            totalTokens += message.tokens;
            if (!Number.isSafeInteger(totalTokens)) throw new Error('Usage total exceeds the supported range.');
            trackedResponses++;
          }
        }
        return { totalTokens, trackedResponses };
      });
    },
    async getConversation(id) {
      if (typeof id !== 'string' || !/^[a-f\d-]{36}$/i.test(id)) throw fail(400, 'Invalid conversation ID.');
      return withLock(async () => (await load()).conversations[id] ?? []);
    },
    async appendConversation(id, entries) {
      const conversationId = conversationIdOrNew(id);
      const messages = validateConversationEntries(entries);
      return withLock(async () => {
        const state = await load();
        state.conversations[conversationId] = [...(state.conversations[conversationId] ?? []), ...messages];
        const instruction = messages.find(entry => entry.role === 'user');
        if (instruction) addActivity(state, 'instruction_received', { conversationId, instruction: instruction.text });
        await save(state);
        return { conversationId, messages: state.conversations[conversationId] };
      });
    },
    async createProposal({ proposal, prompt, message, tokens, conversationId: requestedConversationId }) {
      const draft = validateDraft(proposal);
      const conversationId = conversationIdOrNew(requestedConversationId);
      const messages = validateConversationEntries([
        { role: 'user', text: prompt },
        { role: 'assistant', text: message, tokens }
      ]);
      return withLock(async () => {
        const posts = await readPosts(articlePath);
        const original = posts.find(post => post.slug === draft.slug);
        if (draft.operation === 'edit' && !original) throw fail(409, 'The article no longer exists.');
        if (draft.operation === 'create' && original) throw fail(409, 'The slug is already in use.');
        const state = await load();
        const record = {
          id: randomUUID(),
          status: 'pending',
          operation: draft.operation,
          slug: draft.slug,
          draft,
          originalHash: original ? fingerprint(original) : null,
          conversationId,
          tokens: Number.isSafeInteger(tokens) && tokens >= 0 ? tokens : null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        state.proposals.unshift(record);
        state.conversations[conversationId] = [...(state.conversations[conversationId] ?? []), ...messages];
        addActivity(state, 'instruction_received', { conversationId, instruction: prompt });
        addActivity(state, 'proposal_created', { proposalId: record.id, conversationId, slug: draft.slug, operation: draft.operation });
        await save(state);
        return record;
      });
    },
    async approveProposal(id) {
      return withLock(() => withPostsLock(async () => {
        const state = await load();
        const record = proposalById(state, id);
        if (record.status !== 'pending') throw fail(409, 'The proposal is no longer pending.');
        const posts = await readPosts(articlePath);
        const index = posts.findIndex(post => post.slug === record.slug);
        const original = index < 0 ? null : posts[index];
        if (record.operation === 'edit' && (!original || fingerprint(original) !== record.originalHash)) {
          throw fail(409, 'The article changed after this draft was created. Review a new draft.');
        }
        if (record.operation === 'create' && original) throw fail(409, 'The slug is now in use.');
        const article = articleFromDraft(record.draft, original);
        const updated = [...posts];
        if (index < 0) updated.unshift(article);
        else updated[index] = article;
        await mkdir(backupDirectory, { recursive: true, mode: 0o700 });
        const backupName = `${record.id}.json`;
        await writeAtomic(path.join(backupDirectory, backupName), JSON.stringify(posts, null, 2) + '\n');
        record.backupName = backupName;
        record.article = article;
        record.articleHash = fingerprint(article);
        record.status = 'publishing';
        record.transaction = {
          beforeHash: fingerprint(posts), afterHash: fingerprint(updated),
          previousStatus: 'pending', resultStatus: 'approved'
        };
        await save(state);
        await writeAtomic(articlePath, JSON.stringify(updated, null, 2) + '\n');
        record.status = 'approved';
        record.updatedAt = new Date().toISOString();
        record.publishedAt = record.updatedAt;
        delete record.transaction;
        addActivity(state, 'proposal_approved', { proposalId: id, slug: record.slug, backupName });
        await save(state);
        return record;
      }));
    },
    async rejectProposal(id) {
      return withLock(async () => {
        const state = await load();
        const record = proposalById(state, id);
        if (record.status !== 'pending') throw fail(409, 'The proposal is no longer pending.');
        record.status = 'rejected';
        record.updatedAt = new Date().toISOString();
        addActivity(state, 'proposal_rejected', { proposalId: id, slug: record.slug });
        await save(state);
        return record;
      });
    },
    async rollbackApproval(id) {
      return withLock(() => withPostsLock(async () => {
        const state = await load();
        const record = proposalById(state, id);
        if (record.status !== 'approved') throw fail(409, 'Only approved proposals can be rolled back.');
        const posts = await readPosts(articlePath);
        const index = posts.findIndex(post => post.slug === record.slug);
        if (index < 0 || fingerprint(posts[index]) !== record.articleHash) {
          throw fail(409, 'The article changed after approval. Rollback requires manual review.');
        }
        if (record.backupName !== `${record.id}.json`) throw new Error('The approval backup is invalid.');
        const backup = await readJson(path.join(backupDirectory, record.backupName));
        if (!Array.isArray(backup)) throw new Error('The approval backup is invalid.');
        const original = backup.find(post => post.slug === record.slug);
        const updated = [...posts];
        if (record.operation === 'create') updated.splice(index, 1);
        else {
          if (!original || fingerprint(original) !== record.originalHash) throw new Error('The approval backup is invalid.');
          updated[index] = original;
        }
        record.status = 'rolling_back';
        record.transaction = {
          beforeHash: fingerprint(posts), afterHash: fingerprint(updated),
          previousStatus: 'approved', resultStatus: 'rolled_back'
        };
        await save(state);
        await writeAtomic(articlePath, JSON.stringify(updated, null, 2) + '\n');
        record.status = 'rolled_back';
        record.updatedAt = new Date().toISOString();
        delete record.transaction;
        addActivity(state, 'approval_rolled_back', { proposalId: id, slug: record.slug });
        await save(state);
        return record;
      }));
    }
  };
}
