import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import '@fontsource-variable/bricolage-grotesque/wght.css';
import Header from './components/HeaderV2';
import FraxbitHero from './components/FraxbitHero';
import { WorkPage, ProjectDialog } from './components/Work';
import { FullServices, FullSelectedWork, FullWorkWall } from './components/FraxbitWork';
import { FullProcess, WhyArlotech } from './components/FraxbitMiddle';
import { ProjectStories, FullContact } from './components/FraxbitClosing';
import { ArlotechFooter } from './components/ArlotechFooter';
import { ServicesSection, AboutSection } from './components/Studio';
import { FAQSection } from './components/Conversion';
import { BlogPage, BlogArticle } from './components/Blog';
import { TechnologyLogos } from './components/TechnologyLogos';
import { InfrastructurePage, LegalPage } from './components/InformationPages';
import { ApprovedReviews } from './components/Reviews';
import { ReviewPage } from './components/ReviewForm';
import { CookieNotice } from './components/CookieNotice';
import SmoothScroll from './components/SmoothScroll';
import { articleAuthor, founderDescription, identityGraph } from './data/identity.js';
import { socialPreview } from './data/social.js';
import './editorial.css';

const AdminPage = lazy(() => import('./components/Admin').then(module => ({ default: module.AdminPage })));
const siteOrigin = 'https://arlotech.com.ng';
const pageMetadata = {
  '/': ['Web design & digital experiences', 'Websites, stores and digital products for ambitious brands. Explore Arlotech’s work and start your next project.'],
  '/work': ['Selected work', 'Explore websites and digital products designed and built by Arlotech, including H.O.F Studio, Recalro and SNUPIBG.'],
  '/services': ['Services', 'Web design, development, e-commerce and SEO support. Thoughtful digital services from first idea to launch.'],
  '/about': ['Christopher Segun, known as Arlo', founderDescription],
  '/client-reviews': ['Client reviews', 'Read approved client reviews of Arlotech’s web design, development and digital product work.'],
  '/contact': ['Start a project', 'Tell Arlotech about your website, store or digital product. Start a conversation about your next project.'],
  '/process': ['The process', 'A clear path from the first conversation to design, development and launch. Discover the Arlotech process.'],
  '/blog': ['The journal', 'Practical thoughts on design, development and building a useful presence online. Read the Arlotech journal.'],
  '/admin': ['Content manager', 'Manage Arlotech articles and reviews.'],
  '/reviews': ['Leave a review', 'Share your experience working with Arlotech. Client reviews are checked before they appear on the website.'],
  '/privacy': ['Privacy policy', 'How Arlotech collects and uses information submitted through its website.'],
  '/terms': ['Terms of service', 'The existing terms for Arlotech project engagements, deliverables, payment and timelines.'],
  '/infrastructure': ['Website performance & security', 'Learn how Arlotech builds for speed, security, maintainability and dependable operations.'],
};

function setMeta(attribute, key, content) {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!element) { element = document.createElement('meta'); element.setAttribute(attribute, key); document.head.append(element); }
  element.content = content;
}

function applyPageMetadata(path, details = {}) {
  const known = pageMetadata[path];
  const title = `${details.title || known?.[0] || (path.startsWith('/blog/') ? 'The journal' : 'Page not found')} | Arlotech`;
  const description = details.description || known?.[1] || 'Design, development and digital experiences by Arlotech.';
  const canonicalUrl = `${siteOrigin}${path === '/' ? '/' : path}`;
  document.title = title;
  setMeta('name', 'description', description);
  setMeta('name', 'robots', path === '/reviews' ? 'noindex,follow' : path === '/admin' || details.notFound || details.unavailable || (!known && !details.article) ? 'noindex,nofollow' : 'index,follow');
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:url', canonicalUrl);
  setMeta('property', 'og:type', details.article ? 'article' : 'website');
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', description);
  const image = details.article?.cover ? new URL(details.article.cover, siteOrigin).href : path === '/about' ? `${siteOrigin}/portraits/arlo-christopher-20261211.jpg` : socialPreview.url;
  const imageAlt = image === socialPreview.url ? socialPreview.alt : path === '/about' ? 'Christopher Segun, known as Arlo, founder of Arlotech' : details.article?.coverAlt || details.article?.title || title;
  setMeta('property', 'og:image', image);
  setMeta('property', 'og:image:secure_url', image);
  setMeta('property', 'og:image:alt', imageAlt);
  setMeta('name', 'twitter:image', image);
  setMeta('name', 'twitter:image:alt', imageAlt);
  for (const [key, value] of [['width', socialPreview.width], ['height', socialPreview.height], ['type', socialPreview.type]]) {
    if (image === socialPreview.url) setMeta('property', `og:image:${key}`, value);
    else document.head.querySelector(`meta[property="og:image:${key}"]`)?.remove();
  }
  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.append(canonical); }
  canonical.href = canonicalUrl;
  document.getElementById('identity-schema')?.remove();
  if ((known || details.article) && !['/admin', '/reviews'].includes(path) && !details.notFound && !details.unavailable) {
    const identity = document.createElement('script');
    identity.id = 'identity-schema'; identity.type = 'application/ld+json';
    identity.textContent = JSON.stringify(identityGraph(path));
    document.head.append(identity);
  }
  document.getElementById('article-schema')?.remove();
  if (details.article) {
    const post = details.article;
    const schema = document.createElement('script');
    schema.id = 'article-schema'; schema.type = 'application/ld+json';
    schema.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: post.title, description, url: canonicalUrl, mainEntityOfPage: canonicalUrl, author: articleAuthor(post.author), publisher: { '@type': 'Organization', name: 'Arlotech', url: siteOrigin }, ...(post.cover ? { image } : {}) });
    document.head.append(schema);
  }
}

function useRoute() {
  const [path, setPath] = useState(window.location.pathname.replace(/\/$/, '') || '/');
  useEffect(() => {
    const sync = () => setPath(window.location.pathname.replace(/\/$/, '') || '/');
    let position = Number.isInteger(history.state?.arlotechPosition) ? history.state.arlotechPosition : 0;
    let currentUrl = location.pathname + location.search + location.hash;
    let restoring = false;
    history.replaceState({ ...history.state, arlotechPosition: position }, '', currentUrl);
    const canLeave = () => window.dispatchEvent(new CustomEvent('arlotech:before-navigate', { cancelable: true }));
    function pop(event) {
      if (restoring) { restoring = false; return; }
      const nextPosition = event.state?.arlotechPosition;
      const nextUrl = location.pathname + location.search + location.hash;
      if (new URL(currentUrl, location.origin).pathname !== location.pathname && !canLeave()) {
        const distance = Number.isInteger(nextPosition) ? position - nextPosition : 0;
        if (distance) { restoring = true; history.go(distance); }
        else history.replaceState({ ...history.state, arlotechPosition: position }, '', currentUrl);
        return;
      }
      position = Number.isInteger(nextPosition) ? nextPosition : position;
      currentUrl = nextUrl;
      sync();
    }
    function navigate(event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target.closest('a[href]');
      if (!anchor || (anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download') || anchor.hasAttribute('data-native-navigation')) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== location.origin || !url.pathname.startsWith('/')) return;
      if (/^\/(?:api|uploads|assets|logos|previews|portraits|seasonal|media|fonts)(?:\/|$)/.test(url.pathname) || /\.[a-z\d]{2,6}$/i.test(url.pathname)) return;
      if (url.pathname === location.pathname && url.hash) return;
      event.preventDefault();
      const nextUrl = url.pathname + url.search + url.hash;
      if (nextUrl === currentUrl) return;
      if (!canLeave()) return;
      position += 1;
      currentUrl = nextUrl;
      history.pushState({ arlotechPosition: position }, '', currentUrl);
      sync(); window.scrollTo({ top: 0, behavior: 'instant' });
    }
    document.addEventListener('click', navigate);window.addEventListener('popstate', pop);
    return () => {document.removeEventListener('click', navigate);window.removeEventListener('popstate', pop);};
  }, []);
  return path;
}

function TechnologyStrip() {
  return <section className="technology-strip container" aria-labelledby="technology-heading"><p id="technology-heading">A thoughtful toolkit.<br /><strong>The right fit for your project.</strong></p><TechnologyLogos /></section>;
}

function PageNext({heading,copy,href,label}) {return <section className="page-next container"><div><h2>{heading}</h2><p>{copy}</p></div><a className="button" href={href}>{label}</a></section>;}

function Home({onProjectSelect}) {
  return <><FraxbitHero/><FullServices/><FullSelectedWork onProjectSelect={onProjectSelect}/><FullProcess/><WhyArlotech/><FullWorkWall onProjectSelect={onProjectSelect}/><ProjectStories onProjectSelect={onProjectSelect}/><ApprovedReviews/><PageNext heading="Built something with Arlotech?" copy="Share a few words about your experience." href="/reviews" label="Leave a review"/><FullContact/></>;
}

function App() {
  const path = useRoute();
  const [project, setProject] = useState(null);
  const onPostResolved = useCallback((post, state = {}) => {
    applyPageMetadata(path, post ? { title: post.title, description: post.excerpt || post.introduction, article: post } : state.status === 'unavailable' ? { title: 'Journal temporarily unavailable', unavailable: true } : { title: 'Article not found', notFound: true });
  }, [path]);
  useLayoutEffect(() => { applyPageMetadata(path); }, [path]);
  useEffect(() => {
    setProject(null);
    let observer;let mutations;
    const frame=requestAnimationFrame(()=>{
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const elements = document.querySelectorAll('[data-reveal]');
      if (reduce || !('IntersectionObserver' in window)) {elements.forEach(el=>el.dataset.revealed='true');return;}
      observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.dataset.revealed='true';observer.unobserve(entry.target);}}),{threshold:0.08});
      elements.forEach(el=>observer.observe(el));
      mutations=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
        if(node.nodeType!==1)return;
        if(node.matches('[data-reveal]')&&!node.dataset.revealed)observer.observe(node);
        node.querySelectorAll('[data-reveal]:not([data-revealed])').forEach(el=>observer.observe(el));
      })));
      mutations.observe(document.getElementById('main'),{childList:true,subtree:true});
    });
    return ()=>{cancelAnimationFrame(frame);observer?.disconnect();mutations?.disconnect();};
  }, [path]);
  let page;
  if(path==='/')page=<Home onProjectSelect={setProject}/>;
  else if(path==='/work')page=<WorkPage onProjectSelect={setProject}/>;
  else if(path==='/services')page=<><ServicesSection expanded asPage/><PageNext heading="A clear next step." copy="See how an idea moves from the first conversation to launch." href="/process" label="Explore the process"/></>;
  else if(path==='/about')page=<><AboutSection expanded asPage/><TechnologyStrip/><ApprovedReviews/><PageNext heading="Worked with Arlotech?" copy="Share a few words about your experience." href="/reviews" label="Leave a review"/></>;
  else if(path==='/contact')page=<FullContact asPage/>;
  else if(path==='/process')page=<><FullProcess asPage/><FAQSection/></>;
  else if(path==='/blog')page=<BlogPage/>;
  else if(path.startsWith('/blog/')) {
    let slug;
    try { slug = decodeURIComponent(path.slice(6)); } catch { slug = ''; }
    page=<BlogArticle slug={slug} onPostResolved={onPostResolved}/>;
  }
  else if(path==='/admin')page=<Suspense fallback={<section className="page-intro container" role="status"><p className="section-kicker">Content manager</p><h1>Opening your<br /><em>workspace.</em></h1></section>}><AdminPage/></Suspense>;
  else if(path==='/privacy')page=<LegalPage type="privacy"/>;
  else if(path==='/terms')page=<LegalPage type="terms"/>;
  else if(path==='/infrastructure')page=<InfrastructurePage/>;
  else if(path==='/reviews')page=<ReviewPage/>;
  else if(path==='/client-reviews')page=<ApprovedReviews asPage/>;
  else page=<section className="page-intro container not-found"><p className="section-kicker">Page not found</p><h1>A different<br /><em>way back.</em></h1><p>Let’s get you back to the work.</p><a className="button" href="/work">Explore projects</a></section>;
  return <MotionConfig reducedMotion="user"><a href="#main" className="skip-link">Skip to content</a><Header path={path}/><main id="main" key={path} className={path==='/'?'home-page fraxbit-home':'inner-page'} tabIndex={-1}>{page}</main><ArlotechFooter/><ProjectDialog project={project} onClose={()=>setProject(null)}/><CookieNotice path={path}/><SmoothScroll path={path}/></MotionConfig>;
}

createRoot(document.getElementById('root')).render(<App/>);
