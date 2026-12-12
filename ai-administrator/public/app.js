const app = document.getElementById('app');
const sections = [
  ['overview', 'Overview', 'home'],
  ['assistant', 'AI Assistant', 'chat'],
  ['chats', 'Saved Chats', 'history'],
  ['blog', 'Blog Manager', 'article'],
  ['website', 'Website Toolkit', 'layout'],
  ['code', 'Code & Deploys', 'code'],
  ['errors', 'Error Monitor', 'alert'],
  ['seo', 'SEO & Performance', 'chart'],
  ['media', 'Media & Uploads', 'image'],
  ['history', 'Version History', 'history'],
  ['settings', 'Settings', 'settings']
];
const paths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/>',
  chat: '<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4.5-1.2L3 20l1.4-4.5A8.5 8.5 0 1 1 21 11.5z"/>',
  article: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18"/>',
  alert: '<path d="m10.3 3.8-8.2 14a2 2 0 0 0 1.7 3h16.4a2 2 0 0 0 1.7-3l-8.2-14a2 2 0 0 0-3.4 0zM12 9v5m0 4h.01"/>',
  chart: '<path d="M4 20V12m6 8V7m6 13V4m5 16H3"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1"/><path d="m3 17 5-5 4 4 3-3 6 6"/>',
  history: '<path d="M3 12a9 9 0 1 1 3 6.7M3 17v-5h5m4-5v5l3 2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/>'
};
const state = {
  authenticated: false,
  csrfToken: '',
  providerConfigured: false,
  section: sections.some(([id]) => id === location.hash.slice(1)) ? location.hash.slice(1) : 'assistant',
  articles: [],
  proposals: [],
  activity: [],
  usage: { totalTokens: 0, trackedResponses: 0 },
  diagnostics: null,
  diagnosticsLoading: false,
  diagnosticsError: null,
  messages: [],
  conversations: [],
  conversationId: null,
  memoryNotes: '',
  editorSlug: null,
  selectedProposalId: null,
  selectedArticleSlug: null,
  showFullDraft: false,
  imageSearchResults: [],
  imageSearchBusy: false,
  imageSearchError: '',
  imageSearchProposalId: null,
  photoQueries: {},
  busy: false,
  menuOpen: false,
  notice: null
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));
}

function icon(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
}

function dateLabel(value) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function listFrom(response, name) {
  return Array.isArray(response) ? response : Array.isArray(response?.[name]) ? response[name] : [];
}

async function request(path, options = {}) {
  const headers = { Accept: 'application/json' };
  if (options.body && !(options.body instanceof Blob)) headers['Content-Type'] = 'application/json';
  if (options.method && options.method !== 'GET' && path !== '/api/login' && state.csrfToken) {
    headers['X-CSRF-Token'] = state.csrfToken;
  }
  let response;
  try {
    response = await fetch(path, { credentials: 'same-origin', ...options, headers: { ...headers, ...options.headers } });
  } catch {
    throw new Error('The server could not be reached. Check your connection and try again.');
  }
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401 && path !== '/api/login') {
    state.authenticated = false;
    state.csrfToken = '';
    render();
    throw new Error('Your session ended. Sign in again.');
  }
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status}).`);
  return payload;
}

function brand() {
  return `<a class="brand" href="#assistant" data-section="assistant" aria-label="Arlotech AI workspace home"><img src="/favicon.svg" alt=""><span>Arlotech<small>AI Workspace</small></span></a>`;
}

function renderLogin() {
  app.innerHTML = `<div class="login-screen">
    <div class="login-art">${brand()}<div><div class="eyebrow">ARLOTECH / PRIVATE WORKSPACE</div><h1>Shape better ideas.<br><em>Stay in control.</em></h1><p>Plan, inspect, draft, approve and track your site from one carefully managed workspace.</p></div></div>
    <div class="login-form-wrap"><form class="login-form" id="login-form">
      <div class="eyebrow dark">SECURE ACCESS</div><h2>Welcome back.</h2><p>Sign in to manage your Arlotech workspace.</p>
      ${noticeMarkup()}
      <label class="label" for="password">Administrator password</label>
      <div class="password-field"><input class="input" id="password" name="password" type="password" autocomplete="current-password" required><button class="password-toggle" type="button" data-action="toggle-password" aria-label="Show password">Show</button></div>
      <button class="btn btn-primary" type="submit" ${state.busy ? 'disabled' : ''}>${state.busy ? 'Signing in…' : 'Sign in'}</button>
      <p class="small-note">Your session is protected and expires when you sign out or it times out.</p>
    </form></div>
  </div>`;
}

function noticeMarkup() {
  return state.notice ? `<div class="notice ${escapeHtml(state.notice.type)}" role="alert">${escapeHtml(state.notice.text)}</div>` : '';
}

function renderShell() {
  const title = sections.find(([id]) => id === state.section)?.[1] || 'AI Assistant';
  app.innerHTML = `<div class="app-shell">
    <aside class="sidebar ${state.menuOpen ? 'open' : ''}" id="sidebar">${brand()}
      <nav class="nav" aria-label="Administrator navigation">${sections.map(([id, label, symbol]) => `<button type="button" class="nav-item ${state.section === id ? 'active' : ''}" data-section="${id}" ${state.section === id ? 'aria-current="page"' : ''}>${icon(symbol)}<span>${label}</span></button>`).join('')}</nav>
      <div class="sidebar-footer">Arlotech Digital Solutions<br><a href="https://arlotech.com.ng" target="_blank" rel="noopener noreferrer">View website</a></div>
    </aside>
    <div class="backdrop ${state.menuOpen ? 'open' : ''}" data-action="close-menu"></div>
    <div class="main-column"><header class="topbar"><div class="topbar-left"><button class="menu-button" type="button" data-action="menu" aria-label="Open menu" aria-expanded="${state.menuOpen}">☰</button><span class="topbar-title">AI Workspace</span></div><div class="topbar-right"><span class="workspace-status"><span class="status-dot"></span>Private workspace</span><div class="admin-chip"><span class="admin-avatar" aria-hidden="true">A</span><span>Administrator</span></div><button class="btn btn-secondary" type="button" data-action="logout">Sign out</button></div></header>
      <main class="main"><div class="page-intro"><h1>${title}</h1><p>${sectionDescription()}</p></div>${noticeMarkup()}${sectionMarkup()}</main>
    </div>
    <nav class="mobile-button-nav" aria-label="Quick workspace navigation">
      ${[['overview','Home','home'],['assistant','AI','chat'],['chats','Chats','history'],['blog','Blog','article']].map(([id,label,symbol]) => `<button type="button" class="${state.section===id?'active':''}" data-section="${id}" ${state.section===id?'aria-current="page"':''}>${icon(symbol)}<span>${label}</span></button>`).join('')}
      <button type="button" class="${state.menuOpen?'active':''}" data-action="menu" aria-label="More workspace tools" aria-expanded="${state.menuOpen}">${icon('layout')}<span>More</span></button>
    </nav>
  </div>
  <dialog class="dialog" id="confirmation"><h2 id="dialog-title"></h2><p id="dialog-text"></p><div class="dialog-actions"><button class="btn btn-secondary" type="button" data-action="cancel-confirm">Cancel</button><button class="btn btn-primary" type="button" id="dialog-confirm">Continue</button></div></dialog>`;
  const log = app.querySelector('.chat-log');
  if (log && state.messages.length) log.scrollTop = log.scrollHeight;
}

function sectionDescription() {
  return {
    overview: 'Your blog content and recent administrator actions at a glance.',
    assistant: 'Continue a saved chat, ask questions, or prepare an article for review.',
    chats: 'Open an earlier AI conversation and continue where you stopped.',
    blog: 'Create and edit articles, then approve changes before publishing.',
    website: 'Read-only website checks, important pages and safe publishing shortcuts.',
    code: 'Use the connected source repository and deployment history with review first.',
    errors: 'Review issues found by checks of the local website files.',
    seo: 'Review local metadata, link, and asset checks for the website.',
    media: 'Access the existing website media tools without exposing server files.',
    history: 'Review proposals, publication events, and available rollbacks.',
    settings: 'Account and AI service information for this administrator session.'
  }[state.section];
}

function sectionMarkup() {
  switch (state.section) {
    case 'overview': return overviewMarkup();
    case 'assistant': return assistantMarkup();
    case 'chats': return savedChatsMarkup();
    case 'blog': return blogMarkup();
    case 'errors': return diagnosticsMarkup('errors');
    case 'seo': return diagnosticsMarkup('seo');
    case 'history': return historyMarkup();
    case 'settings': return settingsMarkup();
    default: return toolkitMarkup();
  }
}

function overviewMarkup() {
  const pending = state.proposals.filter(item => item.status === 'pending').length;
  const published = state.proposals.filter(item => item.status === 'approved').length;
  return `<div class="stats"><div class="surface stat"><strong>${state.articles.length}</strong><span>Published articles</span></div><div class="surface stat"><strong>${pending}</strong><span>Drafts to review</span></div><div class="surface stat"><strong>${published}</strong><span>Approved proposals</span></div><div class="surface stat"><strong>${state.usage.totalTokens.toLocaleString()}</strong><span>Reported Gemini tokens</span></div></div>
    <div class="section-grid"><section class="surface panel"><div class="panel-head"><h2>Recent activity</h2><button class="btn-link" type="button" data-section="history">View history</button></div>${activityMarkup(8)}</section>
    <section class="surface panel"><div class="panel-head"><h2>Pending review</h2></div>${proposalListMarkup(state.proposals.filter(item => item.status === 'pending').slice(0, 5))}<button class="btn btn-primary panel-cta" type="button" data-section="assistant">Open assistant</button></section></div>`;
}

function assistantMarkup() {
  const pending = state.proposals.filter(item => item.status === 'pending');
  const selected = pending.find(item => item.id === state.selectedProposalId) || pending[0];
  return `<div class="grid-assistant"><section class="surface chat-panel"><div class="chat-head"><h2>Conversation</h2><button class="btn-link" type="button" data-action="new-chat">New conversation</button></div>${state.providerConfigured ? '' : '<div class="notice info provider-notice">Gemini is not configured on this server yet. Article review and history are available.</div>'}<div class="chat-log" role="log" aria-label="Conversation messages">${conversationMarkup()}</div><form class="composer" id="chat-form"><label class="sr-only" for="message">Message the AI Assistant</label><textarea id="message" name="message" maxlength="4000" placeholder="Ask about your website, articles or SEO…" ${state.providerConfigured ? 'required' : 'disabled'}></textarea><button class="btn btn-primary" type="submit" ${state.busy || !state.providerConfigured ? 'disabled' : ''}>${state.busy ? 'Working…' : 'Send'}</button></form></section>
    <div class="side-stack"><section class="surface panel"><div class="panel-head"><h2>${selected ? 'Draft for review' : 'No draft to review'}</h2>${pending.length > 1 ? `<span class="status-tag">${pending.length} pending</span>` : ''}</div>${selected ? draftMarkup(selected) : '<p class="empty-state">Ask the assistant to draft or revise an article. A proposed draft will appear here.</p>'}</section>
    <section class="surface panel"><div class="panel-head"><h2>Recent chats</h2><button class="btn-link" type="button" data-section="chats">All chats</button></div>${chatListMarkup(4)}</section></div></div>`;
}

function chatListMarkup(limit = 60) {
  if (!state.conversations.length) return '<p class="empty-state">Your saved conversations will appear here after you send a message.</p>';
  return '<div class="saved-chat-list">' + state.conversations.slice(0, limit).map(item =>
    '<button type="button" data-conversation="' + escapeHtml(item.id) + '" class="saved-chat-button ' + (state.conversationId === item.id ? 'selected' : '') + '">' +
      '<span class="chat-title">' + escapeHtml(item.title || 'Untitled conversation') + '</span>' +
      '<span class="chat-date">' + escapeHtml(dateLabel(item.updatedAt)) + ' · ' + Number(item.messageCount || 0) + ' messages</span>' +
    '</button>'
  ).join('') + '</div>';
}

function savedChatsMarkup() {
  return '<div class="saved-chats-page"><section class="surface panel saved-chat-panel">' +
    '<div class="panel-head"><div><h2>Continue a conversation</h2><p class="panel-subtitle">Select a saved chat to reopen it with all previous messages.</p></div>' +
    '<button type="button" class="btn btn-primary" data-action="new-chat">New chat</button></div>' +
    chatListMarkup() + '</section><section class="surface panel saved-memory-hint"><h2>Saved memory</h2>' +
    '<p>Keep important instructions and preferences available across chats.</p>' +
    '<button class="btn btn-secondary" type="button" data-section="settings">Memory settings</button></section></div>';
}

function conversationMarkup() {
  if (!state.messages.length) return `<div class="chat-empty"><div class="list-icon" aria-hidden="true">✦</div><h3>What would you like to work on?</h3><p>Review your website structure, find an article or plan a new one. Every proposed change stays a draft until you approve it.</p>${state.providerConfigured ? '<div class="prompt-buttons"><button type="button" data-prompt="List my current blog articles">List my articles</button><button type="button" data-prompt="Draft a practical blog article about modern web development for Arlotech customers">Draft an article</button><button type="button" data-prompt="Inspect the public Arlotech website structure and explain the main pages">Inspect site structure</button></div>' : ''}</div>`;
  return state.messages.map(message => `<div class="message ${message.role === 'user' ? 'user' : 'assistant'}"><div class="avatar" aria-hidden="true">${message.role === 'user' ? 'A' : '✦'}</div><div class="bubble">${escapeHtml(message.text)}</div></div>`).join('');
}


function articleCopyText(draft) {
  const content = draft?.content;
  let body = Array.isArray(content) ? content.join('\n\n') : String(content || '');
  body = body.replace(/<\/(?:p|h[1-6]|li|div)>/gi, '\n\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
  const textarea = document.createElement('textarea');
  textarea.innerHTML = body;
  return [String(draft?.title || '').trim(), textarea.value.replace(/\n{3,}/g, '\n\n').trim()].filter(Boolean).join('\n\n');
}

function safeDraftPreview(content) {
  if (Array.isArray(content)) return content.map(item => '<p>' + escapeHtml(item) + '</p>').join('');
  const raw = String(content || '');
  const allowed = escapeHtml(raw).replace(/&lt;(\/?)(h2|h3|p|br)\s*\/?&gt;/gi, (_, slash, tag) => {
    return '<' + slash + tag.toLowerCase() + '>';
  });
  const stack = [];
  for (const match of allowed.matchAll(/<\/?(?:h2|h3|p)>/gi)) {
    const tag = match[0];
    const name = tag.replace(/[</>]/g, '').toLowerCase();
    if (tag.startsWith('</')) {
      if (stack.pop() !== name) return '<p>' + escapeHtml(raw) + '</p>';
    } else {
      if (stack.length) return '<p>' + escapeHtml(raw) + '</p>';
      stack.push(name);
    }
  }
  return stack.length ? '<p>' + escapeHtml(raw) + '</p>' : allowed;
}

function suggestedPhotoQuery(proposal) {
  return String(proposal?.draft?.photoSearchQuery || proposal?.draft?.title || '').trim().slice(0, 100);
}

function editablePhotoQuery(proposal) {
  return Object.prototype.hasOwnProperty.call(state.photoQueries, proposal.id)
    ? state.photoQueries[proposal.id]
    : suggestedPhotoQuery(proposal);
}

function draftCoverMarkup(proposal) {
  const selected = proposal.draft?.image;
  const credit = proposal.draft?.imageCredit || '';
  const id = escapeHtml(proposal.id);
  let html = '<section class="draft-photo-tool"><h3>Real cover photos</h3><p class="small-note">Browse genuine Pexels and Pixabay photographs. Edit the keywords and check each photo’s source and license before choosing.</p>';
  if (selected) {
    const sourceLink = proposal.draft?.imageSource
      ? '<a target="_blank" rel="noopener noreferrer" href="' + escapeHtml(proposal.draft.imageSource) + '">Photo source</a>'
      : '<small>Original photo page not supplied</small>';
    html += '<div class="selected-photo"><img loading="lazy" src="' + escapeHtml(selected) + '" alt="' + escapeHtml(proposal.draft?.imageAlt || 'Article cover') + '"><p>' + escapeHtml(credit) + ' · ' + escapeHtml(proposal.draft?.imageLicense || '') + '</p>' + sourceLink + '<button type="button" class="btn btn-secondary" data-cover-remove="' + id + '">Remove cover</button></div>';
  }
  html += '<p class="small-note">No API key needed: search Pexels or Pixabay on their websites, download the photograph, and attach it to this draft. The cover stays unpublished until you approve the article.</p>';
  html += '<div class="manual-photo-links"><a class="btn btn-secondary" target="_blank" rel="noopener noreferrer" href="https://www.pexels.com/search/' + encodeURIComponent(editablePhotoQuery(proposal).trim() || 'business technology') + '/">Browse Pexels</a><a class="btn btn-secondary" target="_blank" rel="noopener noreferrer" href="https://pixabay.com/images/search/' + encodeURIComponent(editablePhotoQuery(proposal).trim() || 'business technology') + '/">Browse Pixabay</a></div>';
  html += '<form id="manual-photo-form" class="manual-photo-form" data-proposal-id="' + id + '"><label for="manual-photo-file">Upload your downloaded photo</label><input id="manual-photo-file" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required><small>JPEG, PNG or WebP, up to 8 MB. Choose an image that the provider permits you to reuse.</small><label for="manual-photo-provider">Source website</label><select id="manual-photo-provider" name="provider" required><option value="pexels">Pexels</option><option value="pixabay">Pixabay</option></select><label for="manual-photo-source">Original photo page link (optional)</label><input id="manual-photo-source" name="source" type="url" inputmode="url" placeholder="https://www.pexels.com/photo/..."><label for="manual-photo-creator">Photographer (optional)</label><input id="manual-photo-creator" name="creator" type="text" maxlength="120" placeholder="Name from the photo page"><label for="manual-photo-alt">Image description (optional)</label><input id="manual-photo-alt" name="alt" type="text" maxlength="160" placeholder="Describe the photograph for readers"><div class="manual-photo-preview" id="manual-photo-preview" hidden><img alt="Selected photo preview"><small>Preview before attaching to this draft</small></div><button class="btn btn-primary" type="submit" ' + (state.busy ? 'disabled' : '') + '>Attach photo to draft</button></form>';
  html += '<div class="photo-search manual-query"><label for="photo-search-query">Editable search keywords</label><input id="photo-search-query" name="query" type="search" autocomplete="off" minlength="3" maxlength="100" value="' + escapeHtml(editablePhotoQuery(proposal)) + '" placeholder="e.g. buttons on modern website"><button class="btn-link photo-reset-button" type="button" data-photo-reset="' + id + '">Use suggested keywords</button><small class="photo-search-hint">Changes update the two website search links above. No API credentials needed.</small></div>';
  if (state.imageSearchProposalId === proposal.id && state.imageSearchError) html += '<p class="notice error">' + escapeHtml(state.imageSearchError) + '</p>';
  if (state.imageSearchProposalId === proposal.id && state.imageSearchResults.length) {
    html += '<div class="photo-results">' + state.imageSearchResults.map(photo => '<article class="photo-option"><span class="photo-provider">' + escapeHtml(photo.provider) + '</span><img loading="lazy" src="' + escapeHtml(photo.thumbnail) + '" alt="' + escapeHtml(photo.alt) + '"><p>' + escapeHtml(photo.title) + '</p><small>' + escapeHtml(photo.creator) + ' · ' + escapeHtml(photo.license) + '</small><a target="_blank" rel="noopener noreferrer" href="' + escapeHtml(photo.sourceUrl) + '">Source and licence</a><button class="btn btn-primary" type="button" data-cover-id="' + id + '" data-cover-file="' + escapeHtml(photo.fileTitle) + '">Select photo</button></article>').join('') + '</div>';
  }
  return html + '</section>';
}

function draftMarkup(proposal) {
  const draft = proposal.draft || proposal.article || proposal;
  return `<p class="panel-subtitle">Read the complete article before choosing an action. ${proposal.operation === 'create' ? 'New articles without an uploaded cover publish as text-only posts.' : 'Editing an existing article preserves its current cover unless changed in the main CMS.'}</p><dl class="draft-card"><dt>Title</dt><dd class="draft-title">${escapeHtml(draft.title)}</dd><dt>Excerpt</dt><dd>${escapeHtml(draft.excerpt || 'No excerpt provided')}</dd><dt>Category</dt><dd>${escapeHtml(draft.category || 'Uncategorized')}</dd><dt>Change</dt><dd>${proposal.operation === 'edit' ? 'Update an existing article' : 'Create a new article'}</dd></dl>
    <div class="draft-tools"><button class="btn btn-secondary" type="button" data-action="copy-draft" data-copy-id="${escapeHtml(proposal.id)}">Copy post</button><button class="btn-link" type="button" data-action="toggle-content">${state.showFullDraft ? 'Hide article' : 'Read full article'}</button></div>
    ${state.showFullDraft ? `<div class="article-body"><h3>Article content</h3>${safeDraftPreview(draft.content) || '<p>No article body available.</p>'}</div>` : ''}
    ${draftCoverMarkup(proposal)}
    <div class="panel-actions"><button class="btn btn-primary" type="button" data-confirm="approve" data-id="${escapeHtml(proposal.id)}">Approve &amp; publish</button><button class="btn btn-secondary" type="button" data-confirm="reject" data-id="${escapeHtml(proposal.id)}">Reject draft</button></div>`;
}

function activityMarkup(limit) {
  const items = state.activity.slice(0, limit);
  if (!items.length) return '<p class="empty-state">No administrator actions have been recorded yet.</p>';
  const labels = {
    instruction_received: 'Instruction received', proposal_created: 'Blog draft created',
    proposal_approved: 'Blog change published', proposal_rejected: 'Draft rejected',
    approval_rolled_back: 'Publication rolled back', operation_interrupted: 'Action interrupted',
    operation_conflict: 'Article changed before approval'
  };
  return `<ul class="list">${items.map(item => `<li class="list-row"><span class="list-icon" aria-hidden="true">${item.type?.includes('proposal') ? '▤' : '◷'}</span><span class="list-main"><span class="list-title">${escapeHtml(labels[item.type] || item.type || 'Administrator action')}${item.slug ? ` · ${escapeHtml(item.slug)}` : ''}</span><span class="list-meta">${escapeHtml(dateLabel(item.at || item.createdAt))}</span></span></li>`).join('')}</ul>`;
}

function proposalListMarkup(items) {
  if (!items.length) return '<p class="empty-state">No drafts are awaiting review.</p>';
  return `<ul class="list">${items.map(item => `<li class="list-row"><span class="list-main"><span class="list-title">${escapeHtml(item.draft?.title || item.title || item.slug)}</span><span class="list-meta">${item.operation === 'edit' ? 'Edit' : 'New article'} · ${escapeHtml(dateLabel(item.createdAt))}</span></span><button class="btn-link" type="button" data-proposal="${escapeHtml(item.id)}">Review</button></li>`).join('')}</ul>`;
}

function blogEditorMarkup() {
  const isNew = state.editorSlug === '__new__';
  const item = isNew ? null : state.articles.find(article => article.slug === state.editorSlug);
  if (!isNew && !item) return '<section class="surface panel"><p>This article is no longer available. Return to the article list.</p><button class="btn btn-secondary" type="button" data-action="cancel-editor">Back to articles</button></section>';
  const content = item?.content;
  const richContent = typeof content === 'string' && /<\/?[a-z][^>]*>/i.test(content);
  const body = Array.isArray(content) ? content.join('\n\n') : typeof content === 'string' ? content : '';
  return `<section class="surface panel blog-edit-panel">
    <div class="panel-head"><div><p class="eyebrow dark">ARTICLE EDITOR</p><h2>${isNew ? 'Write a new article' : 'Edit your article'}</h2></div>
      <button class="btn btn-secondary" type="button" data-action="cancel-editor">Back to articles</button></div>
    <p class="panel-subtitle">Your changes are saved as a draft. Review and approve before anything appears on the live blog. Existing images and author details remain intact.</p>
    <form id="blog-editor-form" class="blog-editor-form" data-content-format="${Array.isArray(content) || isNew ? 'paragraphs' : 'original'}">
      <div class="editor-field"><label for="editor-title">Article title</label><input id="editor-title" name="title" required maxlength="160" value="${escapeHtml(item?.title || '')}" placeholder="Enter a clear title"></div>
      <div class="editor-field"><label for="editor-slug">Article address</label><input id="editor-slug" name="slug" required maxlength="100" pattern="[a-z0-9]+(-[a-z0-9]+)*" value="${escapeHtml(item?.slug || '')}" ${isNew ? '' : 'readonly'} placeholder="your-article-title"><small>${isNew ? 'Use lowercase words separated by hyphens.' : 'The article address stays unchanged to preserve existing links.'}</small></div>
      <div class="editor-field"><label for="editor-category">Category</label><input id="editor-category" name="category" required maxlength="80" value="${escapeHtml(item?.category || 'Web Design')}"></div>
      <div class="editor-field"><label for="editor-excerpt">Short introduction</label><textarea id="editor-excerpt" name="excerpt" required maxlength="320" rows="3">${escapeHtml(item?.excerpt || '')}</textarea></div>
      <div class="editor-field"><label for="editor-content">Article body</label><textarea id="editor-content" name="content" required maxlength="16000" rows="16" placeholder="Write natural, clear paragraphs. No markdown symbols needed.">${escapeHtml(body)}</textarea><small>${richContent ? 'This article contains existing HTML formatting. Keep those tags if you want its appearance preserved.' : 'Separate paragraphs with a blank line. No asterisks or special formatting characters are required.'}</small></div>
      <div class="editor-actions"><button class="btn btn-primary" type="submit" ${state.busy ? 'disabled' : ''}>${state.busy ? 'Saving…' : 'Save draft for review'}</button><button class="btn btn-secondary" type="button" data-action="cancel-editor">Cancel</button></div>
    </form></section>`;
}

function blogMarkup() {
  if (state.editorSlug) return blogEditorMarkup();
  const pending = state.proposals.filter(item => item.status === 'pending');
  return `<div class="section-grid"><section class="surface panel">
    <div class="toolbar blog-toolbar"><h2>Published articles</h2><div class="toolbar-actions"><button class="btn btn-secondary" type="button" data-section="assistant">Draft with AI</button><button class="btn btn-primary" type="button" data-action="new-article">New article</button></div></div>
    <p class="blog-manager-note">Write and edit articles here. Changes remain drafts until you approve them.</p>
    ${state.articles.length ? `<div class="article-manager-list">${state.articles.map(item => `<article class="article-manager-row"><div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.category)} · ${escapeHtml(item.date || '')}</p></div><div class="article-manager-actions"><a href="https://arlotech.com.ng/blog/${encodeURIComponent(item.slug)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">View</a><button class="btn btn-primary" type="button" data-edit-article="${escapeHtml(item.slug)}">Edit</button></div></article>`).join('')}</div>` : '<p class="empty-state">No published articles found.</p>'}
  </section><section class="surface panel"><div class="panel-head"><h2>Drafts awaiting approval</h2><span class="status-tag">${pending.length}</span></div>${proposalListMarkup(pending)}</section></div>`;
}

function historyMarkup() {
  return `<div class="section-grid"><section class="surface panel"><div class="panel-head"><h2>Proposal history</h2></div>${state.proposals.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Article</th><th>Change</th><th>Status</th><th>Created</th><th></th></tr></thead><tbody>${state.proposals.map(item => `<tr><td>${escapeHtml(item.draft?.title || item.slug)}</td><td>${item.operation === 'edit' ? 'Edit' : 'Create'}</td><td><span class="status-tag ${escapeHtml(item.status)}">${escapeHtml(item.status)}</span></td><td>${escapeHtml(dateLabel(item.createdAt))}</td><td>${item.status === 'pending' ? `<button class="btn-link" type="button" data-proposal="${escapeHtml(item.id)}">Review</button>` : item.status === 'approved' ? `<button class="btn-link" type="button" data-confirm="rollback" data-id="${escapeHtml(item.id)}">Roll back</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty-state">No proposals have been saved yet.</p>'}</section><section class="surface panel"><div class="panel-head"><h2>Activity log</h2></div>${activityMarkup(50)}</section></div>`;
}

function settingsMarkup() {
  return `<div class="settings-layout"><section class="surface panel memory-settings">
    <div class="eyebrow dark">AI MEMORY</div><h2>What should the assistant remember?</h2>
    <p>Save your usual writing preferences, project information and standing instructions. These notes are included in new chats and when you continue previous chats.</p>
    <form id="memory-form"><label for="memory-notes">Saved instructions</label>
    <textarea id="memory-notes" name="notes" maxlength="4000" rows="9" placeholder="Example: Write naturally, without asterisks, filler, or invented statistics.">${escapeHtml(state.memoryNotes)}</textarea>
    <div class="editor-actions"><button class="btn btn-primary" type="submit" ${state.busy ? 'disabled' : ''}>Save memory</button><span class="small-note">Stored privately on your server.</span></div></form>
  </section><section class="surface panel"><h2>Account and AI service</h2><p>Chats and memory stay saved after you sign out. Signing out ends only your login session.</p>
  <p><strong>Gemini connection:</strong> ${state.providerConfigured ? 'Configured' : 'Not configured'}</p>
  <p><strong>Reported AI usage:</strong> ${state.usage.totalTokens.toLocaleString()} tokens across ${state.usage.trackedResponses.toLocaleString()} responses.</p>
  <button class="btn btn-secondary" type="button" data-action="logout">Sign out</button></section></div>`;
}

function diagnosticsMarkup(section) {
  const report = state.diagnostics;
  const summary = report?.summary || {};
  const findings = Array.isArray(report?.findings) ? report.findings : [];
  const visibleFindings = section === 'errors'
    ? findings.filter(item => ['confirmed', 'suspected'].includes(item.severity))
    : findings;
  const errorCount = findings.filter(item => item.severity === 'confirmed').length;
  const warningCount = findings.filter(item => item.severity === 'suspected').length;
  const title = section === 'errors' ? 'Error findings' : 'SEO and site findings';
  return `<div class="diagnostics-header"><p class="small-note">These checks inspect the local website files. Runtime errors and Lighthouse performance measurements require connected monitoring.</p><button class="btn btn-secondary" type="button" data-action="refresh-diagnostics" ${state.diagnosticsLoading ? 'disabled' : ''}>${state.diagnosticsLoading ? 'Checking…' : 'Run checks'}</button></div>
    ${state.diagnosticsError ? `<div class="notice error" role="alert">${escapeHtml(state.diagnosticsError)}</div>` : ''}
    ${report ? `<div class="stats diagnostics-stats"><div class="surface stat"><strong>${Number(summary.pagesChecked || 0).toLocaleString()}</strong><span>Pages checked</span></div><div class="surface stat"><strong>${Number(summary.assetsChecked || 0).toLocaleString()}</strong><span>Assets checked</span></div><div class="surface stat"><strong>${errorCount}</strong><span>Confirmed issues</span></div><div class="surface stat"><strong>${warningCount}</strong><span>Suspected issues</span></div></div>
      <section class="surface panel"><div class="panel-head"><h2>${title}</h2><span class="list-meta">Checked ${escapeHtml(dateLabel(report.checkedAt))}</span></div>${visibleFindings.length ? `<ul class="list findings-list">${visibleFindings.map(item => `<li class="list-row"><span class="finding-severity ${escapeHtml(item.severity)}">${escapeHtml(item.severity || 'info')}</span><span class="list-main"><span class="list-title">${escapeHtml(item.message || item.code)}</span><span class="list-meta">${escapeHtml(item.path || '')}${item.evidence ? ` · ${escapeHtml(item.evidence)}` : ''}</span></span></li>`).join('')}</ul>` : `<p class="empty-state">${section === 'errors' ? 'The local file checks found no confirmed or suspected issues.' : 'The local file checks found no findings.'}</p>`}</section>` : `<section class="surface panel"><p class="empty-state">${state.diagnosticsLoading ? 'Checking local site files…' : 'Run checks to inspect the local site files.'}</p></section>`}`;
}

function toolkitMarkup() {
  if (state.section === 'website') {
    const findings = Array.isArray(state.diagnostics?.findings) ? state.diagnostics.findings : [];
    const summary = state.diagnostics?.summary || {};
    return `<div class="section-grid"><section class="surface panel toolkit-panel">
      <div class="eyebrow dark">WEBSITE OPERATIONS</div><h2>Public site, at a glance.</h2>
      <p>Use the links below to inspect your live pages. File checks are read-only; publishing and visual editing are not enabled in this workspace.</p>
      <div class="toolkit-links"><a href="https://arlotech.com.ng/" target="_blank" rel="noopener noreferrer">Open website</a><a href="https://arlotech.com.ng/blog" target="_blank" rel="noopener noreferrer">View journal</a><a href="https://arlotech.com.ng/client-reviews" target="_blank" rel="noopener noreferrer">Client reviews</a><a href="https://arlotech.com.ng/admin" target="_blank" rel="noopener noreferrer">Website CMS</a></div>
    </section><section class="surface panel toolkit-panel">
      <div class="panel-head"><h2>Local file inspection</h2><span class="status-tag">${state.diagnostics ? 'Available' : 'Not run'}</span></div>
      <p>Checks metadata, missing assets, links and SEO signals in website files. This is not live browser monitoring.</p>
      ${state.diagnostics ? `<div class="toolkit-metrics"><span><strong>${Number(summary.pagesChecked || 0)}</strong> Pages</span><span><strong>${findings.length}</strong> Findings</span></div>` : ''}
      ${state.diagnosticsError ? `<p class="notice error">${escapeHtml(state.diagnosticsError)}</p>` : ''}
      <button class="btn btn-primary" type="button" data-action="refresh-diagnostics" ${state.diagnosticsLoading ? 'disabled' : ''}>${state.diagnosticsLoading ? 'Checking…' : 'Run site checks'}</button>
    </section></div>`;
  }
  if (state.section === 'code') return `<section class="surface panel toolkit-panel"><div class="eyebrow dark">CODE & RELEASES</div><h2>Review before you publish.</h2><p>Your website source and deployment runs are available on GitHub. Code editing and automated publishing from this panel are not enabled; use a reviewed pull request and a verified release.</p><div class="toolkit-links"><a href="https://github.com/Arlo-tech1/arlotech" target="_blank" rel="noopener noreferrer">Open repository</a><a href="https://github.com/Arlo-tech1/arlotech/actions" target="_blank" rel="noopener noreferrer">View build checks</a></div></section>`;
  return `<section class="surface panel toolkit-panel"><div class="eyebrow dark">MEDIA & UPLOADS</div><h2>Keep your media organised.</h2><p>The integrated media browser is not connected yet. Use the existing website CMS for article cover uploads. Nothing is uploaded or deleted from this workspace.</p><div class="toolkit-links"><a href="https://arlotech.com.ng/admin" target="_blank" rel="noopener noreferrer">Open website CMS</a><a href="https://arlotech.com.ng/blog" target="_blank" rel="noopener noreferrer">Review published articles</a></div></section>`;
}

async function loadDiagnostics() {
  if (state.diagnosticsLoading) return;
  state.diagnosticsLoading = true;
  state.diagnosticsError = null;
  render();
  try {
    state.diagnostics = await request('/api/diagnostics');
  } catch (error) {
    state.diagnosticsError = error.message;
  } finally {
    state.diagnosticsLoading = false;
    render();
  }
}

function render() {
  if (state.authenticated) renderShell();
  else renderLogin();
}

async function refreshData() {
  try {
    const [articles, proposals, activity, usage, conversations] = await Promise.all([
      request('/api/articles'), request('/api/proposals'), request('/api/activity'),
      request('/api/usage'), request('/api/conversations')
    ]);
    state.conversations = listFrom(conversations, 'conversations');
    state.articles = listFrom(articles, 'articles');
    state.proposals = listFrom(proposals, 'proposals');
    state.activity = listFrom(activity, 'activity');
    state.usage = {
      totalTokens: Number.isSafeInteger(usage.totalTokens) && usage.totalTokens >= 0 ? usage.totalTokens : 0,
      trackedResponses: Number.isSafeInteger(usage.trackedResponses) && usage.trackedResponses >= 0 ? usage.trackedResponses : 0
    };
    render();
  } catch (error) {
    state.notice = { type: 'error', text: error.message };
    render();
  }
}

async function restoreConversation() {
  const savedId = localStorage.getItem('arlotech-conversation-id');
  if (!savedId) return;
  try {
    const history = await request(`/api/conversations/${encodeURIComponent(savedId)}`);
    state.messages = listFrom(history, 'messages').filter(item => ['user', 'assistant'].includes(item.role)).map(item => ({ role: item.role, text: String(item.text ?? '') }));
    state.conversationId = savedId;
  } catch {
    localStorage.removeItem('arlotech-conversation-id');
  }
}

async function restoreMemory() {
  try {
    const result = await request('/api/memory');
    state.memoryNotes = typeof result.notes === 'string' ? result.notes : '';
  } catch (error) {
    state.notice = { type: 'error', text: 'Memory settings could not be loaded. ' + error.message };
  }
}

async function openConversation(id) {
  if (!/^[a-f0-9-]{36}$/i.test(id)) return;
  try {
    const entries = await request('/api/conversations/' + encodeURIComponent(id));
    state.messages = listFrom(entries, 'messages')
      .filter(item => ['user', 'assistant'].includes(item.role))
      .map(item => ({ role: item.role, text: String(item.text ?? '') }));
    state.conversationId = id;
    localStorage.setItem('arlotech-conversation-id', id);
    state.section = 'assistant';
    state.menuOpen = false;
    state.notice = null;
    location.hash = 'assistant';
    render();
  } catch (error) {
    state.notice = { type: 'error', text: error.message };
    render();
  }
}

async function saveMemory(form) {
  if (state.busy) return;
  state.busy = true;
  try {
    const result = await request('/api/memory', {
      method: 'POST', body: JSON.stringify({ notes: form.elements.notes.value })
    });
    state.memoryNotes = String(result.notes || '');
    state.notice = { type: 'success', text: 'Memory saved for your future AI conversations.' };
  } catch (error) {
    state.notice = { type: 'error', text: error.message };
  } finally {
    state.busy = false;
    render();
  }
}

async function copyDraft(id) {
  const proposal = state.proposals.find(item => item.id === id);
  if (!proposal) return;
  const value = articleCopyText(proposal.draft);
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
    else {
      const input = document.createElement('textarea');
      input.value = value;
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.append(input);
      input.select();
      const ok = document.execCommand('copy');
      input.remove();
      if (!ok) throw new Error('Clipboard blocked');
    }
    state.notice = { type: 'success', text: 'Article title, headings and content copied.' };
  } catch {
    state.notice = { type: 'error', text: 'Your browser blocked copying. Select and copy the article text manually.' };
  }
  render();
}

async function uploadManualPhoto(form) {
  if (state.busy) return;
  const file = form.elements.photo.files?.[0];
  if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 8 * 1024 * 1024) {
    state.notice = { type: 'error', text: 'Choose a JPEG, PNG or WebP image under 8 MB.' };
    render();
    return;
  }
  const id = form.dataset.proposalId;
  const provider = form.elements.provider.value;
  const url = form.elements.source.value.trim();
  const creator = form.elements.creator.value.trim();
  const alt = form.elements.alt.value.trim();
  if (url) {
    let parsed;
    try { parsed = new URL(url); } catch { parsed = null; }
    const allowed = parsed?.protocol === 'https:' &&
      (provider === 'pexels' ? parsed.hostname === 'www.pexels.com' && parsed.pathname.startsWith('/photo/')
        : parsed.hostname === 'pixabay.com' && parsed.pathname.startsWith('/photos/'));
    if (!allowed) {
      state.notice = { type: 'error', text: 'Enter the original photo page URL from the selected website.' };
      render();
      return;
    }
  }
  state.busy = true;
  state.notice = { type: 'success', text: 'Uploading your cover photo…' };
  render();
  try {
    const result = await request('/api/proposals/' + encodeURIComponent(id) + '/manual-image', {
      method: 'POST',
      headers: {
        'Content-Type': file.type,
        'X-Photo-Provider': encodeURIComponent(provider),
        'X-Photo-Source': encodeURIComponent(url),
        'X-Photo-Creator': encodeURIComponent(creator),
        'X-Photo-Alt': encodeURIComponent(alt)
      },
      body: file
    });
    state.proposals = state.proposals.map(item => item.id === id ? result : item);
    state.notice = { type: 'success', text: 'Photo attached to the draft. It will appear on the blog only after approval.' };
  } catch (error) {
    state.notice = { type: 'error', text: error.message };
  } finally {
    if (manualPhotoPreviewUrl) URL.revokeObjectURL(manualPhotoPreviewUrl);
    manualPhotoPreviewUrl = null;
    state.busy = false;
    render();
  }
}

async function searchPhotos(query, proposalId) {
  if (state.imageSearchBusy) return;
  const editedQuery = String(query || '').trim();
  if (!proposalId || editedQuery.length < 3 || editedQuery.length > 100) return;
  state.photoQueries[proposalId] = String(query).slice(0, 100);
  state.imageSearchProposalId = proposalId;
  state.imageSearchBusy = true;
  state.imageSearchError = '';
  state.imageSearchResults = [];
  render();
  try {
    const result = await request('/api/images/search?q=' + encodeURIComponent(editedQuery));
    state.imageSearchResults = listFrom(result, 'images');
    if (!state.imageSearchResults.length) state.imageSearchError = 'No suitable reusable photos found. Try a different search phrase.';
  } catch (error) {
    state.imageSearchError = error.message;
  } finally {
    state.imageSearchBusy = false;
    render();
  }
}

async function chooseCover(id, fileTitle) {
  if (state.busy) return;
  state.busy = true;
  try {
    const result = await request('/api/proposals/' + encodeURIComponent(id) + '/image', {
      method: 'POST', body: JSON.stringify({ fileTitle })
    });
    state.proposals = state.proposals.map(item => item.id === id ? result : item);
    state.notice = { type: 'success', text: fileTitle ? 'Photo saved on this draft. Approval is required before publishing.' : 'Photo removed from this draft.' };
    state.imageSearchResults = [];
  } catch (error) {
    state.notice = { type: 'error', text: error.message };
  } finally {
    state.busy = false;
    render();
  }
}

async function saveArticleDraft(form) {
  if (state.busy) return;
  const body = form.elements.content.value.trim();
  const content = form.dataset.contentFormat === 'paragraphs'
    ? body.split(/\n\s*\n/).map(part => part.trim()).filter(Boolean) : body;
  state.busy = true;
  try {
    const saved = await request('/api/manual-proposals', {
      method: 'POST',
      body: JSON.stringify({
        operation: state.editorSlug === '__new__' ? 'create' : 'edit',
        slug: form.elements.slug.value.trim().toLowerCase(),
        title: form.elements.title.value.trim(),
        category: form.elements.category.value.trim(),
        excerpt: form.elements.excerpt.value.trim(), content
      })
    });
    state.editorSlug = null;
    state.selectedProposalId = saved.id;
    state.showFullDraft = true;
    await refreshData();
    state.notice = { type: 'success', text: 'Article saved as a draft. Review and approve before publishing.' };
  } catch (error) {
    state.notice = { type: 'error', text: error.message };
  } finally {
    state.busy = false;
    render();
  }
}

async function boot() {
  render();
  try {
    const session = await request('/api/session');
    state.authenticated = Boolean(session.authenticated);
    state.csrfToken = session.csrfToken || '';
    state.providerConfigured = Boolean(session.providerConfigured);
    if (state.authenticated) {
      await restoreConversation();
      await refreshData();
      await restoreMemory();
      if (['errors', 'seo', 'website'].includes(state.section)) await loadDiagnostics();
    } else render();
  } catch (error) {
    state.notice = { type: 'error', text: error.message };
    render();
  }
}

async function submitLogin(password) {
  state.busy = true;
  state.notice = null;
  render();
  try {
    const session = await request('/api/login', { method: 'POST', body: JSON.stringify({ password }) });
    state.authenticated = Boolean(session.authenticated);
    state.csrfToken = session.csrfToken || '';
    const status = await request('/api/session');
    state.providerConfigured = Boolean(status.providerConfigured);
    state.section = 'assistant';
    await restoreConversation();
    await refreshData();
    await restoreMemory();
    if (['errors', 'seo', 'website'].includes(state.section)) await loadDiagnostics();
  } catch (error) {
    state.notice = { type: 'error', text: error.message };
    render();
  } finally {
    state.busy = false;
    render();
  }
}

async function submitChat(message) {
  state.busy = true;
  state.notice = null;
  state.messages.push({ role: 'user', text: message });
  render();
  try {
    const payload = { message };
    if (state.conversationId) payload.conversationId = state.conversationId;
    const result = await request('/api/chat', { method: 'POST', body: JSON.stringify(payload) });
    state.messages.push({ role: 'assistant', text: String(result.message || 'A draft is ready for review.') });
    state.conversationId = result.conversationId || state.conversationId;
    if (state.conversationId) localStorage.setItem('arlotech-conversation-id', state.conversationId);
    if (result.proposal?.id) {
      state.selectedProposalId = result.proposal.id;
      state.imageSearchProposalId = result.proposal.id;
      state.imageSearchResults = listFrom(result.suggestedImages, 'images');
      state.imageSearchError = state.imageSearchResults.length ? '' : 'No matching reusable photo was found automatically. You can edit the keywords below.';
    }
    await refreshData();
  } catch (error) {
    state.notice = { type: 'error', text: error.message };
  } finally {
    state.busy = false;
    render();
    app.querySelector('#message')?.focus();
  }
}

async function performProposalAction(action, id) {
  state.busy = true;
  render();
  try {
    await request(`/api/proposals/${encodeURIComponent(id)}/${action}`, { method: 'POST', body: '{}' });
    state.notice = { type: 'success', text: {
      approve: 'The article change was published.', reject: 'The draft was rejected.', rollback: 'The publication was rolled back.'
    }[action] };
    state.showFullDraft = false;
    await refreshData();
  } catch (error) {
    state.notice = { type: 'error', text: error.message };
  } finally {
    state.busy = false;
    render();
  }
}

function confirmAction(action, id) {
  const proposal = state.proposals.find(item => item.id === id);
  if (!proposal || state.busy) return;
  const draft = proposal.draft || proposal;
  const messages = {
    approve: ['Approve and publish', `Publish “${draft.title}” on the Arlotech blog? This is an immediate live content change.`, 'Publish article'],
    reject: ['Reject draft', `Reject “${draft.title}”? The proposal will stay in the activity history.`, 'Reject draft'],
    rollback: ['Roll back publication', `Restore the previous blog content for “${draft.title}”?`, 'Roll back']
  };
  const [title, description, buttonLabel] = messages[action];
  const dialog = app.querySelector('#confirmation');
  dialog.querySelector('#dialog-title').textContent = title;
  dialog.querySelector('#dialog-text').textContent = description;
  const confirmButton = dialog.querySelector('#dialog-confirm');
  confirmButton.textContent = buttonLabel;
  confirmButton.className = `btn ${action === 'approve' ? 'btn-primary' : 'btn-danger'}`;
  confirmButton.onclick = () => { dialog.close(); performProposalAction(action, id); };
  dialog.showModal();
}

app.addEventListener('submit', event => {
  if (event.target.id === 'login-form') {
    event.preventDefault();
    submitLogin(event.target.elements.password.value);
  }
  if (event.target.id === 'chat-form') {
    event.preventDefault();
    if (state.busy) return;
    const message = event.target.elements.message.value.trim();
    if (message) submitChat(message);
  }
  if (event.target.id === 'memory-form') {
    event.preventDefault();
    saveMemory(event.target);
  }
  if (event.target.id === 'blog-editor-form') {
    event.preventDefault();
    saveArticleDraft(event.target);
  }
  if (event.target.id === 'manual-photo-form') {
    event.preventDefault();
    uploadManualPhoto(event.target);
  }
});

// Keep manually edited keywords through refreshes, photo requests and section changes.
app.addEventListener('input', event => {
  if (event.target.id === 'photo-search-query') {
    const proposalId = event.target.closest('#photo-search-form')?.dataset.proposalId;
    if (proposalId) {
      state.photoQueries[proposalId] = event.target.value;
      const query = event.target.value.trim() || 'business technology';
      for (const link of app.querySelectorAll('.manual-photo-links a')) {
        const isPexels = link.href.includes('pexels.com');
        link.href = isPexels
          ? 'https://www.pexels.com/search/' + encodeURIComponent(query) + '/'
          : 'https://pixabay.com/images/search/' + encodeURIComponent(query) + '/';
      }
    }
  }
});

let manualPhotoPreviewUrl = null;
app.addEventListener('change', event => {
  if (event.target.id !== 'manual-photo-file') return;
  if (manualPhotoPreviewUrl) URL.revokeObjectURL(manualPhotoPreviewUrl);
  manualPhotoPreviewUrl = null;
  const preview = app.querySelector('#manual-photo-preview');
  const file = event.target.files?.[0];
  if (!preview) return;
  preview.hidden = true;
  if (!file || !['image/png','image/jpeg','image/webp'].includes(file.type)) return;
  manualPhotoPreviewUrl = URL.createObjectURL(file);
  const image = preview.querySelector('img');
  image.src = manualPhotoPreviewUrl;
  preview.hidden = false;
});

app.addEventListener('click', async event => {
  const sectionButton = event.target.closest('[data-section]');
  if (sectionButton) {
    event.preventDefault();
    state.section = sectionButton.dataset.section;
    state.menuOpen = false;
    state.notice = null;
    location.hash = state.section;
    render();
    if (['errors', 'seo', 'website'].includes(state.section) && !state.diagnostics) loadDiagnostics();
    return;
  }
  const conversationButton = event.target.closest('[data-conversation]');
  if (conversationButton) { await openConversation(conversationButton.dataset.conversation); return; }
  const editButton = event.target.closest('[data-edit-article]');
  if (editButton) {
    state.editorSlug = editButton.dataset.editArticle;
    state.notice = null;
    render();
    return;
  }
  const promptButton = event.target.closest('[data-prompt]');
  if (promptButton) {
    const composer = app.querySelector('#message');
    composer.value = promptButton.dataset.prompt;
    composer.focus();
    return;
  }
  const proposalButton = event.target.closest('[data-proposal]');
  if (proposalButton) {
    state.selectedProposalId = proposalButton.dataset.proposal;
    state.section = 'assistant';
    state.showFullDraft = true;
    location.hash = 'assistant';
    render();
    return;
  }
  const articleButton = event.target.closest('[data-article]');
  if (articleButton) {
    state.selectedArticleSlug = articleButton.dataset.article;
    render();
    return;
  }
  const confirmation = event.target.closest('[data-confirm]');
  if (confirmation) {
    confirmAction(confirmation.dataset.confirm, confirmation.dataset.id);
    return;
  }
  const resetPhotoQuery = event.target.closest('[data-photo-reset]');
  if (resetPhotoQuery) {
    const proposalId = resetPhotoQuery.dataset.photoReset;
    delete state.photoQueries[proposalId];
    state.imageSearchProposalId = proposalId;
    state.imageSearchResults = [];
    state.imageSearchError = '';
    render();
    app.querySelector('#photo-search-query')?.focus();
    return;
  }
  const photo = event.target.closest('[data-cover-file]');
  if (photo) { chooseCover(photo.dataset.coverId, photo.dataset.coverFile); return; }
  const remove = event.target.closest('[data-cover-remove]');
  if (remove) { chooseCover(remove.dataset.coverRemove, null); return; }
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action) return;
  if (action === 'copy-draft') { copyDraft(event.target.closest('[data-copy-id]')?.dataset.copyId); return; }
  if (action === 'toggle-password') {
    const input = app.querySelector('#password');
    const button = app.querySelector('.password-toggle');
    if (input && button) {
      const showing = input.type === 'password';
      input.type = showing ? 'text' : 'password';
      button.textContent = showing ? 'Hide' : 'Show';
      button.setAttribute('aria-label', showing ? 'Hide password' : 'Show password');
      input.focus();
    }
    return;
  }
  if (action === 'new-article') {
    state.editorSlug = '__new__'; state.notice = null; render(); return;
  }
  if (action === 'cancel-editor') {
    state.editorSlug = null; render(); return;
  }
  if (action === 'menu') state.menuOpen = !state.menuOpen;
  if (action === 'close-menu') state.menuOpen = false;
  if (action === 'toggle-content') state.showFullDraft = !state.showFullDraft;
  if (action === 'cancel-confirm') { app.querySelector('#confirmation')?.close(); return; }
  if (action === 'new-chat') {
    state.messages = [];
    state.conversationId = null;
    state.selectedProposalId = null;
    state.section = 'assistant';
    state.menuOpen = false;
    location.hash = 'assistant';
    localStorage.removeItem('arlotech-conversation-id');
  }
  if (action === 'refresh-diagnostics') {
    loadDiagnostics();
    return;
  }
  if (action === 'logout') {
    try { await request('/api/logout', { method: 'POST', body: '{}' }); }
    catch (error) { state.notice = { type: 'error', text: error.message }; render(); return; }
    state.authenticated = false;
    state.csrfToken = '';
    state.providerConfigured = false;
    state.messages = [];
    state.conversationId = null;
    state.conversations = [];
    state.memoryNotes = '';
    localStorage.removeItem('arlotech-conversation-id');
  }
  render();
});

window.addEventListener('hashchange', () => {
  const section = location.hash.slice(1);
  if (sections.some(([id]) => id === section) && section !== state.section) {
    state.section = section;
    render();
    if (['errors', 'seo', 'website'].includes(state.section) && !state.diagnostics) loadDiagnostics();
  }
});

boot();
