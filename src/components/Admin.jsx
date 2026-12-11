import { useEffect, useMemo, useRef, useState } from 'react';
import { adminApi, isPublishedPost } from '../services/adminApi.js';
import { prepareArticleContent } from '../services/articleHtml.js';
import './Admin.css';

const AUTHOR = 'Christopher Segun Ekundayo';
const CATEGORIES = ['Web Design', 'Web Development', 'Branding', 'Business', 'Design', 'Strategy', 'Technology'];

function Icon({ name, size = 18, ...props }) {
  const paths = {
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    back: <><path d="m12 5-7 7 7 7M5 12h14" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    journal: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
    reviews: <><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-1 1V11.5a9 9 0 1 1 18 0Z" /><path d="M8 9h8M8 13h5" /></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5M6.1 6.1A8 8 0 0 1 19.7 10M4.3 14a8 8 0 0 0 13.6 3.9" /></>,
    edit: <><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15v5Z" /></>,
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
    upload: <><path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5" /></>,
    logout: <><path d="M9 3H4v18h5M10 12h11m-5-5 5 5-5 5" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
    image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8" cy="8" r="1.5" /><path d="m3 16 6-5 4 4 3-3 5 5" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] || paths.journal}</svg>;
}

function safeImage(value) {
  return typeof value === 'string' && /^(?:https?:\/\/|\/(?!\/))/i.test(value) ? value : '';
}

function slugify(value) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function makeEditor(post) {
  const content = post?.content ?? [];
  return {
    originalSlug: post?.slug ?? '',
    slug: post?.slug ?? '',
    slugTouched: Boolean(post),
    title: post?.title ?? '',
    excerpt: post?.excerpt ?? '',
    category: post?.category ?? 'Web Design',
    date: post?.date ?? new Date().toLocaleDateString('en-US', { timeZone: 'Africa/Lagos', year: 'numeric', month: 'long', day: 'numeric' }),
    readTime: post?.readTime ?? '5 min read',
    author: post?.author ?? AUTHOR,
    featured: Boolean(post?.featured),
    image: post?.image ?? '',
    status: post && isPublishedPost(post) ? 'published' : 'draft',
    format: Array.isArray(content) ? 'paragraphs' : 'html',
    body: Array.isArray(content) ? content.join('\n\n') : String(content),
    originalContent: content,
    originalBody: Array.isArray(content) ? content.join('\n\n') : String(content),
    originalFormat: Array.isArray(content) ? 'paragraphs' : 'html',
  };
}

function articleContent(editor) {
  if (editor.body === editor.originalBody && editor.format === editor.originalFormat) return editor.originalContent;
  return editor.format === 'paragraphs'
    ? editor.body.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean)
    : prepareArticleContent(editor.body).html;
}

function Status({ status }) {
  return <span className={`arl-admin__status arl-admin__status--${status}`}><span />{status === 'published' ? 'Published' : status === 'draft' ? 'Draft' : status === 'pending' ? 'Pending' : status === 'approved' ? 'Approved' : 'Rejected'}</span>;
}

function Notice({ message, kind = 'success', onDismiss }) {
  if (!message) return null;
  return <div className={`arl-admin__notice arl-admin__notice--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
    <span>{message}</span>
    {onDismiss && <button type="button" className="arl-admin__icon-button" onClick={onDismiss} aria-label="Dismiss notification"><Icon name="close" size={16} /></button>}
  </div>;
}

function EmptyState({ icon, title, children, action }) {
  return <div className="arl-admin__empty"><span className="arl-admin__empty-icon"><Icon name={icon} size={25} /></span><h3>{title}</h3><p>{children}</p>{action}</div>;
}

function formatReviewDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', year: 'numeric' });
}

export function AdminPage() {
  const [session, setSession] = useState(() => adminApi.getSession());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [section, setSection] = useState('posts');
  const [posts, setPosts] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [postsError, setPostsError] = useState('');
  const [reviewsError, setReviewsError] = useState('');
  const [query, setQuery] = useState('');
  const [postFilter, setPostFilter] = useState('all');
  const [reviewFilter, setReviewFilter] = useState('pending');
  const [editor, setEditor] = useState(null);
  const [editorMode, setEditorMode] = useState('write');
  const [editorError, setEditorError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [moderating, setModerating] = useState('');
  const editorBaseline = useRef('');
  const dialogRef = useRef(null);
  const fileRef = useRef(null);
  const titleRef = useRef(null);
  const postsRequest = useRef(0);
  const reviewsRequest = useRef(0);
  const dirty = Boolean(editor && JSON.stringify(editor) !== editorBaseline.current);

  useEffect(() => adminApi.subscribe((nextSession) => {
    setSession(nextSession);
    if (!nextSession.authenticated) {
      setPassword('');
      setDeleteTarget(null);
    }
  }), []);

  useEffect(() => {
    if (!session.authenticated) return undefined;
    const activity = () => adminApi.touch();
    const check = () => adminApi.getSession();
    const timer = window.setInterval(check, 15000);
    window.addEventListener('pointerdown', activity);
    window.addEventListener('keydown', activity);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pointerdown', activity);
      window.removeEventListener('keydown', activity);
      window.removeEventListener('focus', check);
    };
  }, [session.authenticated]);

  useEffect(() => {
    if (!dirty) return undefined;
    const beforeUnload = (event) => { event.preventDefault(); event.returnValue = ''; };
    const beforeNavigate = (event) => {
      if (!window.confirm('Leave this page? Your unsaved article changes will be lost.')) event.preventDefault();
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('arlotech:before-navigate', beforeNavigate);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('arlotech:before-navigate', beforeNavigate);
    };
  }, [dirty]);

  useEffect(() => {
    if (deleteTarget && dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();
    if (!deleteTarget && dialogRef.current?.open) dialogRef.current.close();
  }, [deleteTarget]);

  async function loadPosts() {
    const request = ++postsRequest.current;
    setPostsLoading(true);
    setPostsError('');
    try {
      const data = await adminApi.listPosts();
      if (request === postsRequest.current) setPosts(data);
    } catch (error) {
      if (request === postsRequest.current) setPostsError(error.message);
    } finally {
      if (request === postsRequest.current) setPostsLoading(false);
    }
  }

  async function loadReviews() {
    const request = ++reviewsRequest.current;
    setReviewsLoading(true);
    setReviewsError('');
    try {
      const data = await adminApi.listReviews();
      if (request === reviewsRequest.current) setReviews(data);
    } catch (error) {
      if (request === reviewsRequest.current) setReviewsError(error.message);
    } finally {
      if (request === reviewsRequest.current) setReviewsLoading(false);
    }
  }

  useEffect(() => {
    if (session.authenticated) {
      void loadPosts();
      void loadReviews();
    }
  }, [session.authenticated]);

  async function signIn(event) {
    event.preventDefault();
    setLoginBusy(true);
    setLoginError('');
    try {
      await adminApi.login(password);
      setPassword('');
      setShowPassword(false);
    } catch (error) {
      setLoginError(error.message);
    } finally {
      setLoginBusy(false);
    }
  }

  function signOut() {
    if (dirty && !window.confirm('Sign out and discard your unsaved article changes?')) return;
    adminApi.logout();
    setEditor(null);
    setPosts([]);
    setReviews([]);
    setNotice(null);
    setLoginError('');
  }

  function openEditor(post) {
    const next = makeEditor(post);
    editorBaseline.current = JSON.stringify(next);
    setEditor(next);
    setEditorMode('write');
    setEditorError('');
    setNotice(null);
    window.setTimeout(() => { titleRef.current?.focus(); titleRef.current?.scrollIntoView({ block: 'center' }); }, 0);
  }

  function closeEditor() {
    if (saving || uploading) return;
    if (dirty && !window.confirm('Discard your unsaved article changes?')) return;
    setEditor(null);
    setEditorError('');
  }

  function changeSection(next) {
    if (saving || uploading) return;
    if (dirty && !window.confirm('Discard your unsaved article changes and switch sections?')) return;
    setEditor(null);
    setSection(next);
    setNotice(null);
    setQuery('');
  }

  function updateEditor(field, value) {
    setEditor((current) => {
      if (!current) return current;
      if (field === 'title' && !current.slugTouched && !current.originalSlug) return { ...current, title: value, slug: slugify(value) };
      return { ...current, [field]: value, ...(field === 'slug' ? { slugTouched: true } : {}) };
    });
  }

  async function uploadImage(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    setEditorError('');
    try {
      const url = await adminApi.uploadImage(file);
      updateEditor('image', url);
      setNotice({ message: 'Cover image uploaded. Save the article to use it.' });
    } catch (error) {
      setEditorError(error.message);
    } finally {
      setUploading(false);
    }
  }

  async function saveArticle(event) {
    event.preventDefault();
    if (saving || uploading || !editor) return;
    const status = event.nativeEvent.submitter?.value === 'published' ? 'published' : event.nativeEvent.submitter?.value === 'draft' ? 'draft' : editor.status;
    const content = articleContent(editor);
    if (!editor.title.trim() || !editor.body.trim() || (Array.isArray(content) ? content.length === 0 : !content.replace(/<[^>]*>/g, '').trim())) {
      setEditorError('Add a title and some article content before saving.');
      return;
    }
    if (!editor.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(editor.slug)) {
      setEditorError('Use lowercase letters, numbers and hyphens for the article URL.');
      return;
    }
    if (editor.image && !safeImage(editor.image)) {
      setEditorError('Use an https:// image URL or upload an image.');
      return;
    }
    const payload = {
      title: editor.title.trim(), slug: editor.slug, excerpt: editor.excerpt.trim(), category: editor.category.trim() || 'Web Design',
      author: editor.author.trim() || AUTHOR, date: editor.date.trim(), readTime: editor.readTime.trim(), featured: editor.featured,
      image: editor.image.trim(), content, status,
    };
    setSaving(true);
    setEditorError('');
    try {
      if (editor.originalSlug) {
        await adminApi.updatePost(editor.originalSlug, payload);
        setPosts((current) => current.map((post) => post.slug === editor.originalSlug ? { ...post, ...payload, published: undefined } : post));
      } else {
        const created = await adminApi.createPost(payload);
        setPosts((current) => [created, ...current]);
      }
      setEditor(null);
      setNotice({ message: status === 'draft' ? 'Draft saved. It is hidden from the public blog.' : 'Article published. It is now available on the blog.' });
      window.dispatchEvent(new Event('arlotech:posts-updated'));
      void loadPosts();
    } catch (error) {
      setEditorError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeArticle() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await adminApi.deletePost(deleteTarget.slug);
      setPosts((current) => current.filter((post) => post.slug !== deleteTarget.slug));
      setDeleteTarget(null);
      setNotice({ message: 'Article deleted.' });
      window.dispatchEvent(new Event('arlotech:posts-updated'));
    } catch (error) {
      setDeleteError(error.message);
    } finally {
      setDeleting(false);
    }
  }

  async function moderateReview(review, status) {
    if (moderating) return;
    setModerating(review.id);
    setNotice(null);
    try {
      await adminApi.moderateReview(review.id, status);
      setReviews((current) => current.map((item) => item.id === review.id ? { ...item, status } : item));
      setNotice({ message: status === 'approved' ? 'Review approved. It is now visible on the About page.' : 'Review hidden from the About page.' });
      window.dispatchEvent(new Event('arlotech:reviews-updated'));
    } catch (error) {
      setNotice({ message: error.message, kind: 'error' });
    } finally {
      setModerating('');
    }
  }

  const published = posts.filter(isPublishedPost).length;
  const pending = reviews.filter((review) => review.status === 'pending').length;
  const visiblePosts = posts.filter((post) => {
    const matchesStatus = postFilter === 'all' || (postFilter === 'published' ? isPublishedPost(post) : !isPublishedPost(post));
    return matchesStatus && `${post.title} ${post.category} ${post.author}`.toLowerCase().includes(query.toLowerCase().trim());
  });
  const visibleReviews = reviews.filter((review) => (reviewFilter === 'all' || review.status === reviewFilter)
    && `${review.name} ${review.business} ${review.quote}`.toLowerCase().includes(query.toLowerCase().trim()));
  const preview = useMemo(() => editor ? prepareArticleContent(articleContent(editor)).html : '', [editor]);
  const wordCount = editor ? editor.body.replace(/<[^>]*>/g, ' ').trim().split(/\s+/).filter(Boolean).length : 0;

  if (!session.authenticated) {
    const expired = ['expired', 'unauthorized'].includes(session.reason);
    return <section className="arl-admin arl-admin--login" aria-labelledby="admin-login-heading">
      <div className="arl-admin__login-story">
        <span className="arl-admin__eyebrow">ARLOTECH / CONTENT STUDIO</span>
        <div><span className="arl-admin__story-mark" aria-hidden="true">a.</span><h1 id="admin-login-heading">Your work.<br />Your words.</h1><p>A space to share your thinking and keep the conversation going.</p></div>
        <span className="arl-admin__login-caption">Thoughtfully made. Personally managed.</span>
      </div>
      <div className="arl-admin__login-panel">
        <form className="arl-admin__login-form" onSubmit={signIn} aria-labelledby="admin-signin-title">
          <span className="arl-admin__login-lock"><Icon name="lock" size={24} /></span>
          <p className="arl-admin__eyebrow">WELCOME BACK</p><h2 id="admin-signin-title">Sign in to your studio.</h2>
          <p>Manage your journal and client reviews.</p>
          {expired && <Notice kind="info" message={`Your session has ended. Sign in again to continue.${editor ? ' Your unsaved article is still here.' : ''}`} />}
          <label className="arl-admin__field"><span>Admin password</span><span className="arl-admin__password"><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" name="password" required value={password} onChange={(event) => setPassword(event.target.value)} disabled={loginBusy} aria-describedby={loginError ? 'admin-login-error' : undefined} /><button type="button" onClick={() => setShowPassword((show) => !show)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}><Icon name="eye" /></button></span></label>
          {loginError && <p className="arl-admin__field-error" id="admin-login-error" role="alert">{loginError}</p>}
          <button className="arl-admin__button arl-admin__button--primary arl-admin__button--full" type="submit" disabled={loginBusy}>{loginBusy ? 'Signing in…' : 'Sign in'}<Icon name="arrow" /></button>
          <p className="arl-admin__login-note">Your session stays in this tab and signs out after 30 minutes without activity.</p>
          <a href="/" className="arl-admin__text-link"><Icon name="back" size={16} /> Back to the website</a>
        </form>
      </div>
    </section>;
  }

  return <section className="arl-admin arl-admin--dashboard" aria-label="Arlotech content studio">
    <aside className="arl-admin__sidebar">
      <div className="arl-admin__sidebar-brand"><span className="arl-admin__small-mark" aria-hidden="true">a.</span><div><strong>Content studio</strong><span>Arlotech administration</span></div></div>
      <nav className="arl-admin__nav" aria-label="Admin sections">
        <button type="button" className={section === 'posts' ? 'is-active' : ''} aria-current={section === 'posts' ? 'page' : undefined} onClick={() => changeSection('posts')} disabled={saving || uploading}><Icon name="journal" /><span>Journal</span><span className="arl-admin__nav-count">{posts.length}</span></button>
        <button type="button" className={section === 'reviews' ? 'is-active' : ''} aria-current={section === 'reviews' ? 'page' : undefined} onClick={() => changeSection('reviews')} disabled={saving || uploading}><Icon name="reviews" /><span>Reviews</span>{pending > 0 && <span className="arl-admin__nav-count">{pending}<span className="arl-admin__sr-only"> pending</span></span>}</button>
      </nav>
      <div className="arl-admin__sidebar-bottom"><p><span className="arl-admin__session-dot" /> Signed in securely</p><a href="/blog" target="_blank" rel="noreferrer">View public blog<Icon name="arrow" size={16} /></a><button type="button" onClick={signOut} disabled={saving || uploading}><Icon name="logout" size={17} /> Sign out</button></div>
    </aside>

    <div className="arl-admin__workspace">
      <div className="arl-admin__workspace-top"><span>ARLOTECH <span aria-hidden="true">/</span> {editor ? 'ARTICLE EDITOR' : section === 'posts' ? 'JOURNAL' : 'REVIEWS'}</span><a href="/" target="_blank" rel="noreferrer">Open website <Icon name="arrow" size={15} /></a></div>
      <Notice message={notice?.message} kind={notice?.kind} onDismiss={() => setNotice(null)} />

      {editor ? <form className="arl-admin__editor" onSubmit={saveArticle} aria-labelledby="admin-editor-heading">
        <div className="arl-admin__heading"><div><p className="arl-admin__eyebrow">{editor.originalSlug ? 'KEEP THE STORY MOVING' : 'A FRESH PAGE'}</p><h1 id="admin-editor-heading">{editor.originalSlug ? 'Edit your article.' : 'Something worth sharing.'}</h1><p>{dirty ? 'You have unsaved changes.' : editor.originalSlug ? 'Update the details, then save your changes.' : 'Start with an idea. Make it yours.'}</p></div><button type="button" className="arl-admin__button arl-admin__button--quiet" onClick={closeEditor} disabled={saving || uploading}><Icon name="back" size={16} /> All articles</button></div>
        <Notice message={editorError} kind="error" />
        <fieldset className="arl-admin__editor-fields" disabled={saving}>
          <legend className="arl-admin__sr-only">Article details</legend>
          <div className="arl-admin__editor-main">
            <div className="arl-admin__editor-card">
              <label className="arl-admin__field"><span>Article title <span aria-hidden="true">*</span></span><input className="arl-admin__title-input" ref={titleRef} required maxLength={220} placeholder="Give your idea a headline" value={editor.title} onChange={(event) => updateEditor('title', event.target.value)} /></label>
              <label className="arl-admin__field"><span>Short introduction</span><textarea rows={3} value={editor.excerpt} onChange={(event) => updateEditor('excerpt', event.target.value)} placeholder="A sentence or two to make someone want to read on." /><small>Shown on the journal page and article cards.</small></label>
              <div className="arl-admin__editor-toolbar"><div className="arl-admin__segmented" aria-label="Article editor view"><button type="button" aria-pressed={editorMode === 'write'} className={editorMode === 'write' ? 'is-active' : ''} onClick={() => setEditorMode('write')}><Icon name="edit" size={15} /> Write</button><button type="button" aria-pressed={editorMode === 'preview'} className={editorMode === 'preview' ? 'is-active' : ''} onClick={() => setEditorMode('preview')}><Icon name="eye" size={15} /> Preview</button></div><span>{wordCount.toLocaleString()} words</span></div>
              {editorMode === 'write' ? <><label className="arl-admin__field arl-admin__format"><span>Content format</span><select value={editor.format} onChange={(event) => updateEditor('format', event.target.value)}><option value="paragraphs">Plain paragraphs</option><option value="html">HTML</option></select></label><label className="arl-admin__field"><span className="arl-admin__sr-only">Article content</span><textarea className="arl-admin__body-input" required rows={20} value={editor.body} onChange={(event) => updateEditor('body', event.target.value)} placeholder="Start writing here…" /><small>{editor.format === 'paragraphs' ? 'Separate paragraphs with an empty line. Text is published exactly as written.' : 'Use headings, links, lists and emphasis. Unsafe HTML is removed from previews and public articles.'}</small></label></> : <article className="arl-admin__article-preview" aria-label="Article preview">{safeImage(editor.image) && <img src={safeImage(editor.image)} alt="Article cover preview" />}<p className="arl-admin__eyebrow">{editor.category}</p><h2>{editor.title || 'Your article title'}</h2>{editor.excerpt && <p className="arl-admin__preview-excerpt">{editor.excerpt}</p>}<div className="arl-admin__preview-meta">{editor.author} <span aria-hidden="true">·</span> {editor.readTime}</div>{preview ? <div className="arl-admin__article-body" dangerouslySetInnerHTML={{ __html: preview }} /> : <p>Your writing will appear here.</p>}</article>}
            </div>
          </div>

          <div className="arl-admin__editor-details">
            <div className="arl-admin__editor-card"><h2>Publishing details</h2><Status status={editor.status} />
              <label className="arl-admin__field"><span>Article URL</span><input value={editor.slug} readOnly={Boolean(editor.originalSlug)} onChange={(event) => updateEditor('slug', event.target.value)} required pattern="[a-z0-9]+(-[a-z0-9]+)*" autoCapitalize="none" spellCheck={false} /><small>{editor.originalSlug ? 'The URL stays the same so existing links keep working.' : 'Lowercase words separated by hyphens.'}</small></label>
              <label className="arl-admin__field"><span>Category</span><input list="admin-categories" value={editor.category} onChange={(event) => updateEditor('category', event.target.value)} /><datalist id="admin-categories">{CATEGORIES.map((category) => <option key={category} value={category} />)}</datalist></label>
              <label className="arl-admin__field"><span>Author</span><input value={editor.author} onChange={(event) => updateEditor('author', event.target.value)} /></label>
              <div className="arl-admin__field-pair"><label className="arl-admin__field"><span>Publish date</span><input value={editor.date} onChange={(event) => updateEditor('date', event.target.value)} required /></label><label className="arl-admin__field"><span>Read time</span><input value={editor.readTime} onChange={(event) => updateEditor('readTime', event.target.value)} placeholder="5 min read" /></label></div>
              <label className="arl-admin__check"><input type="checkbox" checked={editor.featured} onChange={(event) => updateEditor('featured', event.target.checked)} /><span>Feature this article<small>Give it priority on the journal page.</small></span></label>
            </div>
            <div className="arl-admin__editor-card"><h2>Cover image</h2><div className="arl-admin__cover">{safeImage(editor.image) ? <img src={safeImage(editor.image)} alt="Selected article cover" /> : <span><Icon name="image" size={28} /><span>A little visual context.</span></span>}</div><input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif" className="arl-admin__sr-only" tabIndex={-1} onChange={uploadImage} /><button type="button" className="arl-admin__button arl-admin__button--outline arl-admin__button--full" onClick={() => fileRef.current?.click()} disabled={uploading}><Icon name="upload" size={16} />{uploading ? 'Uploading image…' : 'Upload an image'}</button><p className="arl-admin__hint">JPG, PNG, WebP or GIF. Maximum 5 MB.</p><label className="arl-admin__field"><span>Or use an image URL</span><input value={editor.image} onChange={(event) => updateEditor('image', event.target.value)} placeholder="https://…" disabled={uploading} /></label>{editor.image && <button className="arl-admin__text-button" type="button" onClick={() => updateEditor('image', '')} disabled={uploading}>Remove cover image</button>}</div>
          </div>
        </fieldset>
        <div className="arl-admin__save-bar"><p><span className="arl-admin__save-dot" />{saving ? 'Saving your article…' : uploading ? 'Uploading your cover…' : dirty ? 'Changes are not saved yet.' : 'Ready when you are.'}</p><div><button type="submit" name="publication" value="draft" className="arl-admin__button arl-admin__button--outline" disabled={saving || uploading}>{editor.status === 'published' ? 'Move to drafts' : 'Save draft'}</button><button type="submit" name="publication" value="published" className="arl-admin__button arl-admin__button--primary" disabled={saving || uploading}>{saving ? 'Saving…' : editor.status === 'published' ? 'Save changes' : 'Publish article'}<Icon name="arrow" size={17} /></button></div></div>
      </form> : <>
        <div className="arl-admin__heading"><div><p className="arl-admin__eyebrow">YOUR CONTENT, IN GOOD HANDS</p><h1>{section === 'posts' ? 'The journal.' : 'Client conversations.'}</h1><p>{section === 'posts' ? 'Ideas, insights and stories from the work.' : 'Review what clients are saying before it goes live.'}</p></div>{section === 'posts' && <button type="button" className="arl-admin__button arl-admin__button--primary" onClick={() => openEditor()}><Icon name="plus" size={17} /> New article</button>}</div>
        <div className="arl-admin__stats"><div><span>Published articles</span><strong>{(postsLoading || postsError) && !posts.length ? '—' : published.toString().padStart(2, '0')}</strong><small>Live on the journal</small></div><div><span>Saved drafts</span><strong>{(postsLoading || postsError) && !posts.length ? '—' : (posts.length - published).toString().padStart(2, '0')}</strong><small>Ideas still taking shape</small></div><div><span>Awaiting review</span><strong>{(reviewsLoading || reviewsError) && !reviews.length ? '—' : pending.toString().padStart(2, '0')}</strong><small>Client reviews to moderate</small></div></div>
        <div className="arl-admin__collection">
          <div className="arl-admin__collection-toolbar"><div className="arl-admin__filters" aria-label={section === 'posts' ? 'Filter articles' : 'Filter reviews'}>{(section === 'posts' ? ['all', 'published', 'draft'] : ['pending', 'approved', 'rejected', 'all']).map((filter) => <button type="button" key={filter} className={(section === 'posts' ? postFilter : reviewFilter) === filter ? 'is-active' : ''} aria-pressed={(section === 'posts' ? postFilter : reviewFilter) === filter} onClick={() => section === 'posts' ? setPostFilter(filter) : setReviewFilter(filter)}>{filter === 'all' ? 'All' : filter.charAt(0).toUpperCase() + filter.slice(1)}{filter === 'pending' && <span>{pending}</span>}</button>)}</div><div className="arl-admin__collection-tools"><label className="arl-admin__search"><Icon name="search" size={16} /><span className="arl-admin__sr-only">{section === 'posts' ? 'Search articles' : 'Search reviews'}</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={section === 'posts' ? 'Find an article…' : 'Find a review…'} /></label><button type="button" className="arl-admin__icon-button" aria-label={section === 'posts' ? 'Refresh articles' : 'Refresh reviews'} onClick={section === 'posts' ? loadPosts : loadReviews} disabled={section === 'posts' ? postsLoading : reviewsLoading}><Icon name="refresh" /></button></div></div>

          {section === 'posts' ? <>
            <Notice message={postsError} kind="error" />
            {postsLoading && !posts.length ? <p className="arl-admin__loading" role="status">Loading your articles…</p> : visiblePosts.length ? <div className="arl-admin__posts" aria-busy={postsLoading}>{visiblePosts.map((post) => <article className="arl-admin__post" key={post.slug}>
              <div className="arl-admin__post-image">{safeImage(post.image) ? <img src={safeImage(post.image)} alt="" loading="lazy" /> : <span aria-hidden="true">a<span>.</span></span>}</div>
              <div className="arl-admin__post-content"><div className="arl-admin__post-meta"><span>{post.category || 'Journal'}</span><Status status={isPublishedPost(post) ? 'published' : 'draft'} />{post.featured && <span className="arl-admin__featured">Featured</span>}</div><h2><button type="button" onClick={() => openEditor(post)}>{post.title}</button></h2><p>{post.excerpt}</p><span className="arl-admin__post-date">{post.date}{post.readTime ? ` · ${post.readTime}` : ''}</span></div>
              <div className="arl-admin__post-actions"><button type="button" className="arl-admin__button arl-admin__button--outline" onClick={() => openEditor(post)}><Icon name="edit" size={15} /> Edit</button>{isPublishedPost(post) && <a href={`/blog/${encodeURIComponent(post.slug)}`} target="_blank" rel="noreferrer" className="arl-admin__icon-button" aria-label={`View ${post.title} on the blog`}><Icon name="arrow" size={18} /></a>}<button type="button" className="arl-admin__icon-button arl-admin__icon-button--danger" aria-label={`Delete ${post.title}`} onClick={() => { setDeleteError(''); setDeleteTarget(post); }}><Icon name="trash" size={17} /></button></div>
            </article>)}</div> : !postsError && <EmptyState icon="journal" title={query || postFilter !== 'all' ? 'No articles here yet.' : 'Your next story starts here.'} action={!query && <button type="button" className="arl-admin__button arl-admin__button--primary" onClick={() => openEditor()}><Icon name="plus" size={16} /> Write an article</button>}>{query ? 'Try another search or choose a different filter.' : postFilter === 'draft' ? 'Saved drafts will appear here until you are ready to publish.' : 'Share an idea, a lesson or a look behind your latest project.'}</EmptyState>}
          </> : <>
            <Notice message={reviewsError} kind="error" />
            {reviewsLoading && !reviews.length ? <p className="arl-admin__loading" role="status">Loading client reviews…</p> : visibleReviews.length ? <div className="arl-admin__reviews" aria-busy={reviewsLoading}>{visibleReviews.map((review) => <article className="arl-admin__review" key={review.id}>
              <div className="arl-admin__review-heading"><div className="arl-admin__review-person"><span className="arl-admin__avatar" aria-hidden="true">{(review.name || '?').slice(0, 1).toUpperCase()}</span><div><h2>{review.name}</h2><p>{review.business || 'Client review'}</p></div></div><Status status={review.status} /></div><div className="arl-admin__rating" aria-label={`${review.rating} out of 5 stars`}><span aria-hidden="true">{'★'.repeat(Math.max(0, Math.min(5, Number(review.rating) || 0)))}<span>{'★'.repeat(5 - Math.max(0, Math.min(5, Number(review.rating) || 0)))}</span></span><time dateTime={review.createdAt}>{formatReviewDate(review.createdAt)}</time></div><blockquote>{review.quote}</blockquote><div className="arl-admin__review-actions">{review.status !== 'approved' && <button type="button" className="arl-admin__button arl-admin__button--primary" disabled={Boolean(moderating)} onClick={() => moderateReview(review, 'approved')}><Icon name="check" size={16} />{moderating === review.id ? 'Updating…' : 'Approve review'}</button>}{review.status !== 'rejected' && <button type="button" className="arl-admin__button arl-admin__button--outline" disabled={Boolean(moderating)} onClick={() => moderateReview(review, 'rejected')}><Icon name="close" size={16} />{review.status === 'approved' ? 'Unpublish' : 'Reject'}</button>}</div>
            </article>)}</div> : !reviewsError && <EmptyState icon="reviews" title={reviewFilter === 'pending' && !query ? 'You are all caught up.' : 'No matching reviews.'}>{reviewFilter === 'pending' && !query ? 'New client reviews will appear here for your approval.' : 'Try a different filter or search.'}</EmptyState>}
          </>}
          <div className="arl-admin__collection-footer"><span>{section === 'posts' ? `${visiblePosts.length} of ${posts.length} articles` : `${visibleReviews.length} of ${reviews.length} reviews`}</span><span>{section === 'posts' ? 'Drafts are visible only in your studio.' : 'Only approved reviews appear on the website.'}</span></div>
        </div>
      </>}
    </div>

    <dialog className="arl-admin__dialog" ref={dialogRef} aria-labelledby="admin-delete-title" aria-describedby="admin-delete-description" onCancel={(event) => { if (deleting) event.preventDefault(); else setDeleteTarget(null); }} onClose={() => setDeleteTarget(null)}><span className="arl-admin__delete-symbol"><Icon name="trash" size={24} /></span><h2 id="admin-delete-title">Delete this article?</h2><p id="admin-delete-description">“{deleteTarget?.title}” will be permanently removed from the journal. This cannot be undone.</p><Notice message={deleteError} kind="error" /><div className="arl-admin__dialog-actions"><button autoFocus type="button" className="arl-admin__button arl-admin__button--outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>Keep article</button><button type="button" className="arl-admin__button arl-admin__button--danger" onClick={removeArticle} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete article'}</button></div></dialog>
  </section>;
}

export default AdminPage;
