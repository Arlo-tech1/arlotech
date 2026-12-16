import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, Clock3, BookOpen, ChevronDown, RefreshCw } from 'lucide-react';
import { blogPosts } from '../data/blog.js';
import { getPostUrl, loadPublishedPosts } from '../services/posts.js';
import { prepareArticleContent } from '../services/articleHtml.js';
import { founderPortrait } from '../data/identity.js';
import './Blog.css';

/** The PHP store is authoritative; a deleted article must not reappear as a seed. */
export function usePublishedPosts() {
  const [state, setState] = useState({ posts: [], source: '', loading: true, error: null });
  const [revision, setRevision] = useState(0);
  const lastRefresh = useRef(0);
  const refresh = useCallback(() => {
    lastRefresh.current = Date.now();
    setRevision(current => current + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    lastRefresh.current = Date.now();
    loadPublishedPosts({ fallbackPosts: blogPosts, allowFallback: import.meta.env.DEV, signal: controller.signal }).then(result => {
      if (!active) return;
      const curatedPublishedFallbacks = blogPosts.filter(post => post.slug === 'mistakes-to-avoid-launching-online-store');
      const visibleResult = result.source === 'api'
        ? { ...result, posts: [...result.posts, ...curatedPublishedFallbacks.filter(post => !result.posts.some(item => item.slug === post.slug))] }
        : result;
      setState(current => {
        // Preserve the last successful server response during a brief outage.
        // Only the explicitly restored December article is allowed as a curated
        // public fallback; an empty CMS response must not revive starter posts.
        if (result.source !== 'api' && current.source === 'api') {
          return { ...current, loading: false, error: result.error };
        }
        return { ...visibleResult, loading: false };
      });
    }).catch(() => {
      // Unmounts and superseded refreshes deliberately abort their requests.
    });
    return () => { active = false; controller.abort(); };
  }, [revision]);

  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRefresh.current > 2000) refresh();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('arlotech:posts-updated', refresh);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('arlotech:posts-updated', refresh);
    };
  }, [refresh]);

  return { ...state, refresh };
}

function PostMeta({ post }) {
  return <div className="blog-meta"><span>{post.category}</span><span><Clock3 size={14} aria-hidden="true" />{post.readTime}</span></div>;
}

function PostCover({ post, priority = false }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [post.cover]);
  return post.cover && !failed
    ? <img src={post.cover} alt={post.coverAlt || ''} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} width="1280" height="800" onError={() => setFailed(true)} />
    : null;
}

function PostCard({ post }) {
  return <article className={`blog-card${post.cover ? "" : " blog-card-text-only"}`}>
    <a href={getPostUrl(post)} className="blog-card-link">
      {post.cover && <div className="blog-card-image"><PostCover post={post} /></div>}
      <PostMeta post={post} /><h3>{post.title}</h3>{post.excerpt && <p>{post.excerpt}</p>}
    </a>
  </article>;
}

function JournalNotice({ error, source, refresh }) {
  if (!error) return null;
  return <div className="blog-notice" role="status"><p>{source === 'unavailable' ? 'The journal is temporarily unavailable. Please try again in a moment.' : source === 'fallback' ? 'The latest journal is temporarily unavailable. You can still explore these saved articles.' : 'The journal could not refresh. You’re viewing the last available articles.'}</p><button type="button" onClick={refresh}><RefreshCw size={15} aria-hidden="true" />Try again</button></div>;
}

function JournalLoading({ article = false }) {
  return <section className={`blog-loading container${article ? ' blog-loading-article' : ''}`} aria-busy="true" aria-live="polite"><span className="blog-loading-mark" aria-hidden="true" /><p>{article ? 'Opening the article…' : 'Opening the journal…'}</p></section>;
}

export function BlogPage() {
  const { posts, loading, error, source, refresh } = usePublishedPosts();
  const [category, setCategory] = useState('All articles');
  const [query, setQuery] = useState('');
  const categories = useMemo(() => ['All articles', ...new Set(posts.map(post => post.category))], [posts]);
  useEffect(() => {
    if (!loading && !categories.includes(category)) setCategory('All articles');
  }, [loading, categories, category]);
  const normalizedQuery = query.trim().toLowerCase();
  const isDefault = category === 'All articles' && !normalizedQuery;
  const filtered = posts.filter(post => (category === 'All articles' || post.category === category) && `${post.title} ${post.excerpt} ${post.category}`.toLowerCase().includes(normalizedQuery));
  const featured = posts.find(post => post.featured) || posts[0];
  const gridPosts = isDefault ? filtered.filter(post => post.slug !== featured?.slug) : filtered;
  return <div className="arlotech-blog">
    <header className="blog-intro container">
      <div><p className="section-kicker">The Arlotech journal</p><h1>Ideas worth<br /><em>building on.</em></h1></div>
      <p>Thoughts on design, development and the decisions that make a better website. Clear, useful, and ready to put into practice.</p>
    </header>
    <div className="container"><JournalNotice error={error} source={source} refresh={refresh} /></div>
    {loading ? <JournalLoading /> : source === 'unavailable' && !posts.length ? <section className="blog-empty container"><h2>A moment to reconnect.</h2><p>Your articles will be here as soon as the journal is available again.</p><button className="button" type="button" onClick={refresh}>Try again</button></section> : <>
      {isDefault && featured && <section className="blog-feature container" aria-label="Featured article">
        <a className={`blog-feature-link${featured.cover ? "" : " blog-feature-text-only"}`} href={getPostUrl(featured)}>
          {featured.cover && <div className="blog-feature-image"><PostCover post={featured} priority /><span className="blog-feature-label">Featured read</span></div>}
          <div className="blog-feature-copy"><PostMeta post={featured} /><h2>{featured.title}</h2>{featured.introduction && <p>{featured.introduction}</p>}<span className="blog-read-pill">Read the story <BookOpen size={17} aria-hidden="true" /></span></div>
        </a>
      </section>}
      <section className="blog-index container" aria-labelledby="blog-index-title">
        <div className="blog-index-heading"><h2 id="blog-index-title">The latest thinking<span>.</span></h2><p aria-live="polite">{filtered.length} {filtered.length === 1 ? 'article' : 'articles'}</p></div>
        {posts.length > 0 && <div className="blog-tools">
          <div className="blog-filters" role="group" aria-label="Filter articles by topic">{categories.map(item => <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}</div>
          <label className="blog-search"><Search size={18} aria-hidden="true" /><span className="sr-only">Search articles</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search the journal" /></label>
        </div>}
        {gridPosts.length > 0 ? <div className="blog-grid">{gridPosts.map(post => <PostCard key={post.slug} post={post} />)}</div> : posts.length === 0 ? <div className="blog-empty"><h3>Good ideas are on the way.</h3><p>New articles will appear here when they are ready.</p><a className="button" href="/work">Explore the work</a></div> : !isDefault ? <div className="blog-empty"><h3>No articles found.</h3><p>Try a different word or explore all topics.</p><button className="button" type="button" onClick={() => { setQuery(''); setCategory('All articles'); }}>Show all articles</button></div> : <p className="blog-index-note">You’re up to date. More from the journal soon.</p>}
      </section>
    </>}
    <section className="blog-cta container"><div><p className="section-kicker">Put an idea to work</p><h2>What are you<br />planning next?</h2></div><a className="button" href="/contact">Let’s talk about it</a></section>
  </div>;
}

function useReadingProgress(post, bodyRef) {
  const [reading, setReading] = useState({ progress: 0, active: undefined });
  useEffect(() => {
    if (!post) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const body = bodyRef.current;
      if (!body) return;
      const top = body.getBoundingClientRect().top + window.scrollY;
      const distance = Math.max(1, body.offsetHeight - window.innerHeight + 160);
      const progress = Math.max(0, Math.min(100, Math.round((window.scrollY - top + 160) / distance * 100)));
      let active = post.sections[0]?.id;
      const scrollPadding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      for (const section of post.sections) {
        const element = body.querySelector(`#article-${section.id}`);
        if (!element) continue;
        const scrollMargin = parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
        const activeOffset = Math.max(96, scrollPadding + scrollMargin) + 4;
        if (element.getBoundingClientRect().top <= activeOffset) active = section.id;
      }
      setReading(current => current.progress === progress && current.active === active ? current : { progress, active });
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(measure); };
    queue();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(queue) : null;
    if (bodyRef.current) observer?.observe(bodyRef.current);
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); window.removeEventListener('scroll', queue); window.removeEventListener('resize', queue); };
  }, [post, bodyRef]);
  return reading;
}

export function BlogArticle({ slug, onPostResolved }) {
  const { posts, loading, error, source, refresh } = usePublishedPosts();
  const rawPost = posts.find(item => item.slug === slug);
  const post = useMemo(() => {
    if (!rawPost) return null;
    if (rawPost.source !== 'api') return rawPost;
    const { html, sections } = prepareArticleContent(rawPost.content);
    return { ...rawPost, html, sections };
  }, [rawPost]);
  const bodyRef = useRef(null);
  const { progress, active } = useReadingProgress(post, bodyRef);
  useEffect(() => {
    if (!loading) onPostResolved?.(post, { status: post ? 'found' : source === 'api' ? 'not-found' : 'unavailable', source });
  }, [post, loading, source, onPostResolved]);

  if (loading) return <JournalLoading article />;
  if (!post) return <section className="blog-missing container"><p className="section-kicker">{source === 'api' ? 'Article not found' : 'Article unavailable'}</p><h1>{source === 'api' ? <>A fresh place<br />to begin.</> : <>A moment<br />to reconnect.</>}</h1><p>{source === 'api' ? 'This article may have moved or is no longer published. Explore the journal for your next useful idea.' : 'We couldn’t load this article right now. Try again in a moment, or return to the journal.'}</p><div className="blog-missing-actions">{source !== 'api' && <button className="button" type="button" onClick={refresh}>Try again</button>}<a href="/blog" className="button">Browse the journal</a></div></section>;
  const related = posts.filter(item => item.slug !== post.slug).slice(0, 2);
  const hasContents = post.sections.length > 0;
  const contents = <nav aria-label="Article contents">{post.sections.map(section => <a key={section.id} className={section.level === 3 ? 'article-toc-subheading' : undefined} href={`#article-${section.id}`} aria-current={active === section.id ? 'location' : undefined}><span />{section.title}</a>)}</nav>;
  return <article className="blog-article">
    <div className="container"><JournalNotice error={error} source={source} refresh={refresh} /></div>
    <header className="article-header container"><a href="/blog" className="article-back">All articles</a><PostMeta post={post} /><h1>{post.title}</h1>{post.introduction && <p className="article-deck">{post.introduction}</p>}<div className="article-byline"><span className="article-author-mark"><img src={founderPortrait.src} alt="Christopher Segun Ekundayo" width="42" height="42" loading="eager" decoding="async" /></span><span><strong>{post.author}</strong>{post.updatedDate && <span>{post.updatedDate !== post.date ? 'Updated ' : ''}{post.updatedDate}</span>}</span></div></header>
    {post.cover && <figure className="article-cover container"><PostCover post={post} priority />{(post.imageCredit || post.imageSource) ? <figcaption>{post.imageCredit && <span>Photo: {post.imageCredit}{post.imageLicense ? ` · ${post.imageLicense}` : ""}</span>}{post.imageSource && <>{post.imageCredit && " · "}<a href={post.imageSource} target="_blank" rel="noopener noreferrer">Source and licence</a></>}</figcaption> : post.coverAlt && <figcaption>{post.coverAlt}</figcaption>}</figure>}
    <div className={`article-layout container${!post.cover ? ' article-layout-no-cover' : ''}`}>
      <aside className="article-rail"><div className="article-rail-inner"><div className="article-progress-heading"><p>{hasContents ? 'In this article' : 'Reading progress'}</p><span>{progress}%</span></div><div className="article-progress-track" role="progressbar" aria-label="Reading progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>{hasContents && contents}<p className="article-rail-note">A little thinking.<br />A better next step.</p></div></aside>
      <div className="article-body" ref={bodyRef}>
        {hasContents && <details className="article-mobile-contents"><summary>In this article <ChevronDown size={18} aria-hidden="true" /></summary>{contents}</details>}
        {post.takeaway && <div className="article-takeaway"><span>The useful part</span><p>{post.takeaway}</p></div>}
        {post.source === 'api' ? <div className="article-rich-content" dangerouslySetInnerHTML={{ __html: post.html }} /> : post.sections.map(section => <section key={section.id} id={`article-${section.id}`} className="article-section"><h2>{section.title}</h2>{section.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}{section.list && <ul>{section.list.map(item => <li key={item}>{item}</li>)}</ul>}{section.source && <p className="article-source">Further reading: <a href={section.source.href} target="_blank" rel="noopener noreferrer">{section.source.label}</a></p>}</section>)}
        <div className="article-end"><BookOpen size={21} aria-hidden="true" /><p>Have a project in mind?<br /><a href="/contact">Let’s turn the next idea into something useful.</a></p></div>
      </div>
    </div>
    {related.length > 0 && <section className="article-related container" aria-labelledby="related-heading"><div className="blog-index-heading"><h2 id="related-heading">Keep exploring<span>.</span></h2><a href="/blog" className="text-link">All articles</a></div><div className="blog-grid">{related.map(item => <PostCard key={item.slug} post={item} />)}</div></section>}
  </article>;
}
