import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/bricolage-grotesque/wght.css';
import { contact, posts as starterPosts, projects, serviceItems } from './content.js';
import './styles.css';

const navItems = [
  ['/work', 'Work'],
  ['/services', 'Services'],
  ['/process', 'Process'],
  ['/about', 'Studio'],
  ['/blog', 'Journal'],
];

function useReveal() {
  useEffect(() => {
    const elements = [...document.querySelectorAll('[data-reveal]')];
    if (!('IntersectionObserver' in window)) {
      elements.forEach((element) => element.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -30px 0px' });
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);
}

function usePageMeta(title, description, path) {
  useEffect(() => {
    document.title = title;
    const url = `https://arlotech.com.ng${path}`;
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.content = description;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical && path) canonical.href = url;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.content = document.title;
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.content = description;
    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.content = url;
    const twitterTitle = document.querySelector('meta[name="twitter:title"]');
    if (twitterTitle) twitterTitle.content = document.title;
    const twitterDescription = document.querySelector('meta[name="twitter:description"]');
    if (twitterDescription) twitterDescription.content = description;
  }, [title, description, path]);
}

function Reveal({ children, className = '', delay = 0, ...props }) {
  return <div data-reveal className={className} style={{ '--reveal-delay': `${delay}ms` }} {...props}>{children}</div>;
}

function Arrow({ diagonal = false }) {
  return <span aria-hidden="true" className="arrow">{diagonal ? '↗' : '→'}</span>;
}

function Brand({ light = false }) {
  return <a className={`brand${light ? ' brand--light' : ''}`} href="/" aria-label="Arlotech home">
    <span className="brand__name">Arlotech</span>
  </a>;
}

function Header() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const closeOnEscape = (event) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, []);

  return <header className="site-header">
    <div className="header__inner">
      <Brand />
      <button className="menu-toggle" type="button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span /><span />
      </button>
      <nav className={`main-nav${open ? ' is-open' : ''}`} aria-label="Main navigation">
        {navItems.map(([href, label]) => <a href={href} key={href} onClick={() => setOpen(false)}>{label}</a>)}
        <a className="nav-cta" href="/contact" onClick={() => setOpen(false)}>Let’s talk <Arrow diagonal /></a>
      </nav>
    </div>
  </header>;
}

function Footer() {
  return <footer className="site-footer">
    <div className="footer__top wrap">
      <div className="footer__lead">
        <p className="eyebrow eyebrow--light">Have a good one in mind?</p>
        <h2>Let’s make<br /><span>it matter.</span></h2>
        <a className="button button--lime" href="/contact">Start a project <Arrow diagonal /></a>
      </div>
      <div className="footer__details">
        <Brand light />
        <p>Independent digital studio<br />Lagos, Nigeria · Working worldwide</p>
        <a href={`mailto:${contact.email}`}>{contact.email}</a>
        <a href={contact.whatsapp} target="_blank" rel="noreferrer">WhatsApp · {contact.phone}</a>
      </div>
    </div>
    <div className="footer__bottom wrap">
      <span>© {new Date().getFullYear()} Arlotech Studio</span>
      <nav aria-label="Footer navigation">
        <a href="/work">Work</a><a href="/services">Services</a><a href="/blog">Journal</a>
        <a href="/privacy">Privacy</a><a href="/terms">Terms</a>
      </nav>
      <a className="back-top" href="#top">Back to top ↑</a>
    </div>
  </footer>;
}

function Shell({ children }) {
  useReveal();
  return <><a className="skip-link" href="#main">Skip to content</a><Header /><main id="main">{children}</main><Footer /></>;
}

function Kicker({ children }) {
  return <p className="eyebrow"><span className="eyebrow__dot" />{children}</p>;
}

function ProjectCard({ project, index = 0, compact = false }) {
  return <Reveal className={`project-card${compact ? ' project-card--compact' : ''}`} delay={(index % 3) * 80}>
    <a className="project-card__link" href={project.href} target="_blank" rel="noreferrer" aria-label={`Visit ${project.title} website`}>
      <div className={`project-card__image project-card__image--${project.number}`}>
        <img src={project.image} alt={`${project.title} website preview`} loading="lazy" />
        <span className="project-card__visit">View project <Arrow diagonal /></span>
      </div>
      <div className="project-card__caption">
        <div><span className="project-card__category">{project.category}</span><h3>{project.title}</h3></div>
        <span className="project-card__number">{project.number}</span>
      </div>
      {!compact && <p className="project-card__summary">{project.summary}</p>}
    </a>
  </Reveal>;
}

function HeroVideo({ className = 'hero-art__video' }) {
  const videoRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPlayback = () => {
      if (motionPreference.matches) {
        video.pause();
        return;
      }
      video.play().catch(() => {});
    };

    syncPlayback();
    motionPreference.addEventListener('change', syncPlayback);
    return () => motionPreference.removeEventListener('change', syncPlayback);
  }, []);

  return <video ref={videoRef} className={className} muted loop playsInline preload="none" poster="/media/hero-abstract-blue-poster.jpeg" aria-hidden="true">
    <source src="/media/hero-abstract-blue.mp4" type="video/mp4" />
  </video>;
}

function HomePage() {
  usePageMeta('Web Design & Digital Products in Lagos | Arlotech', 'Arlotech is an independent Lagos studio building clear, fast websites and digital products for ambitious businesses across Nigeria and beyond.', '/');
  const featured = projects.filter((project) => project.featured).slice(0, 6);
  return <Shell>
    <section className="hero" id="top">
      <HeroVideo className="hero__video" />
      <div className="hero__inner wrap">
        <div className="hero__copy">
          <Kicker>Independent digital studio · Lagos, Nigeria</Kicker>
          <h1>Digital work<br />with <span className="type-accent">a point of view.</span></h1>
          <p className="hero__intro">We build clear, considered websites and digital products that help good businesses move forward.</p>
          <div className="hero__actions"><a className="button button--dark" href="/work">See our work <Arrow diagonal /></a><a className="text-link" href="/services">What we do <Arrow /></a></div>
          <div className="hero__note"><span className="status-dot" /> Available for select projects</div>
        </div>
        <div className="hero-art" aria-label="Selected Arlotech projects">
          <HeroVideo />
          <div className="hero-art__orbit" aria-hidden="true">Arlotech · design that works · </div>
          <a className="hero-shot hero-shot--main" href="https://havenlyrealtors.vercel.app/" target="_blank" rel="noreferrer" aria-label="Visit Havenly project">
            <img src="/previews/havenly.png" alt="Havenly property discovery website" fetchPriority="high" />
            <span className="hero-shot__label"><b>Havenly</b><small>Property discovery</small></span>
          </a>
          <a className="hero-shot hero-shot--side" href="https://www.aurumite.com/" target="_blank" rel="noreferrer" aria-label="Visit Aurum project">
            <img src="/previews/aurum.png" alt="Aurum web application preview" />
            <span className="hero-shot__tag">Aurum · product</span>
          </a>
          <div className="hero-art__stamp"><span>Good ideas<br />deserve good<br />digital homes.</span><i>↗</i></div>
          <div className="hero-art__index">01 — 04<br /><span>Selected work</span></div>
        </div>
      </div>
    </section>

    <section className="signal-bar" aria-label="Studio facts">
      <div className="wrap signal-bar__inner"><p>Small studio. Serious attention.</p><span>20+ projects delivered</span><span>15+ happy clients</span><span>Building since 2022</span></div>
    </section>

    <section className="section wrap work-preview">
      <div className="section-heading"><div><Kicker>Selected work</Kicker><h2>Different briefs.<br /><span>One clear standard.</span></h2></div><a className="text-link" href="/work">Explore all work <Arrow diagonal /></a></div>
      <div className="project-grid">{featured.map((project, index) => <ProjectCard project={project} index={index} key={project.title} />)}</div>
    </section>

    <section className="manifesto">
      <div className="wrap manifesto__inner"><Kicker>How we think</Kicker><h2>Make it clear.<br />Make it useful.<br /><span>Make it feel like you.</span></h2><p>Good digital work is more than a polished screen. It gives people confidence, makes the next step obvious, and helps a business show up as its best self.</p><a className="text-link" href="/about">Meet the studio <Arrow diagonal /></a></div>
    </section>

    <section className="section wrap services-preview">
      <div className="section-heading"><div><Kicker>What we do</Kicker><h2>Built around<br /><span>what you need.</span></h2></div><p>From the first sketch to a site that is live and earning its keep, we bring design and development together.</p></div>
      <div className="service-list">{serviceItems.slice(0, 4).map((service) => <a className="service-row" href="/services" key={service.number}><span>{service.number}</span><h3>{service.title}</h3><p>{service.text}</p><Arrow diagonal /></a>)}</div>
      <a className="text-link service-more" href="/services">See all services <Arrow /></a>
    </section>

    <section className="journal-preview">
      <div className="wrap journal-preview__inner"><div><Kicker>From the journal</Kicker><h2>Useful thoughts<br /><span>for the long game.</span></h2></div><a className="journal-feature" href={`/blog/${starterPosts[0].slug}`}><span>{starterPosts[0].category} · {starterPosts[0].readTime}</span><h3>{starterPosts[0].title}</h3><p>{starterPosts[0].excerpt}</p><b>Read the article <Arrow diagonal /></b></a></div>
    </section>
  </Shell>;
}

function PageIntro({ label, title, description, side }) {
  return <section className="page-intro wrap"><div><Kicker>{label}</Kicker><h1>{title}</h1><p>{description}</p></div>{side && <div className="page-intro__side">{side}</div>}</section>;
}

function WorkPage() {
  usePageMeta('Web Design Portfolio & Selected Projects | Arlotech', 'Explore websites and digital products Arlotech built for food brands, businesses, communities, creatives, and startups.', '/work');
  const [filter, setFilter] = useState('All work');
  const filters = ['All work', 'Stores & brands', 'Web apps', 'Business & community', 'Creative & media'];
  const filtered = useMemo(() => filter === 'All work' ? projects : projects.filter((project) => project.group === filter), [filter]);
  return <Shell><PageIntro label="Selected work · 2022—now" title={<>A good idea,<br /><span>made real.</span></>} description="A growing collection of websites and digital products made with good people. Each one starts with a real business goal." side={<span>8 projects<br />across 5 industries</span>} />
    <section className="section wrap work-archive"><div className="filter-bar" role="group" aria-label="Filter projects">{filters.map((item) => <button type="button" className={filter === item ? 'is-active' : ''} onClick={() => setFilter(item)} aria-pressed={filter === item} key={item}>{item}</button>)}</div><div className="project-grid">{filtered.map((project, index) => <ProjectCard project={project} index={index} key={project.title} />)}</div></section>
    <section className="strip-cta wrap"><p>Have a project with a purpose?</p><a className="text-link" href="/contact">Let’s talk about it <Arrow diagonal /></a></section>
  </Shell>;
}

function ServicesPage() {
  usePageMeta('Website Design & Development Services | Arlotech', 'Explore Arlotech website design, e-commerce, web app development, brand design, SEO foundations, and ongoing support.', '/services');
  return <Shell><PageIntro label="Services · thoughtfully connected" title={<>The right work<br /><span>for what’s next.</span></>} description="We bring strategy, design, and development into one small, focused team. Choose a clear starting point; we’ll help shape the rest." side={<a className="text-link" href="/contact">Tell us what you need <Arrow diagonal /></a>} />
    <section className="services-page wrap section"><div className="service-list service-list--large">{serviceItems.map((service) => <article className="service-row" key={service.number}><span>{service.number}</span><h2>{service.title}</h2><p>{service.text}</p><a href="/contact" aria-label={`Ask about ${service.title}`}><Arrow diagonal /></a></article>)}</div>
      <div className="service-note"><Kicker>One team, end to end</Kicker><p>Strategy sets the direction. Design makes the experience feel right. Development makes sure it works on every screen. We stay close through launch and after.</p></div>
    </section><section className="strip-cta wrap"><p>Not sure which service fits?</p><a className="text-link" href="/contact">Start with a conversation <Arrow diagonal /></a></section>
  </Shell>;
}

function ProcessPage() {
  usePageMeta('Our Web Design Process | Arlotech', 'See how Arlotech takes a project from first conversation through design, development, launch, and ongoing improvement.', '/process');
  const steps = [
    ['01', 'Listen & frame', 'We start with a conversation about your goals, audience, constraints, and what success should look like. Then we agree on a focused plan.'],
    ['02', 'Design the experience', 'We organise the content and shape the visual direction before development begins. You see the important decisions early and can steer them.'],
    ['03', 'Build with care', 'We develop responsive pages, connect the features you need, and check the details across real screen sizes.'],
    ['04', 'Launch & improve', 'We help your site go live, walk you through the handover, and stay available for the next round of improvements.'],
  ];
  return <Shell><PageIntro label="Process · clear at every step" title={<>Good work comes<br /><span>from good rhythm.</span></>} description="A simple, collaborative process keeps the work moving and makes sure every decision serves the people who will use it." />
    <section className="section wrap"><div className="process-list">{steps.map(([number, title, text]) => <article className="process-step" key={number}><span className="process-step__number">{number}</span><div><h2>{title}</h2><p>{text}</p></div><span className="process-step__symbol">↗</span></article>)}</div></section>
    <section className="manifesto manifesto--small"><div className="wrap manifesto__inner"><Kicker>Good collaboration is built in</Kicker><h2>Clear timelines.<br /><span>Honest updates.</span></h2><p>You will know what is happening, what we need from you, and what comes next. No mystery hand-offs or surprise scope.</p><a className="button button--lime" href="/contact">Talk through a project <Arrow diagonal /></a></div></section>
  </Shell>;
}

function InfrastructurePage() {
  usePageMeta('Website Performance & Security | Arlotech', 'Learn how Arlotech builds for website speed, secure connections, maintainability, and dependable operations.', '/infrastructure');
  const details = [
    ['Performance', 'Lean pages, well-sized imagery, and careful loading help the important content show up quickly.'],
    ['Security', 'HTTPS, sensible access controls, and regular updates are part of a responsible launch and maintenance plan.'],
    ['Maintainability', 'Clear structure and documented handover make it easier to update your content and grow the site over time.'],
    ['Measurement', 'We can connect analytics and search tools so you can understand what people use and where to improve.'],
  ];
  return <Shell><PageIntro label="Infrastructure · the details matter" title={<>A good site should<br /><span>work quietly.</span></>} description="The visible design is only part of the experience. We pay attention to the foundations that keep a website fast, safe, and useful after launch." />
    <section className="section wrap infrastructure-grid">{details.map(([title, text], index) => <Reveal className="infra-card" delay={index * 60} key={title}><span>0{index + 1}</span><h2>{title}</h2><p>{text}</p></Reveal>)}</section>
    <section className="strip-cta wrap"><p>Need help with an existing website?</p><a className="text-link" href="/contact">Tell us what is happening <Arrow diagonal /></a></section>
  </Shell>;
}

function AboutPage() {
  usePageMeta('About Arlotech | Independent Digital Studio in Lagos', 'Meet Arlotech, an independent design and development studio in Lagos building thoughtful digital experiences for businesses and communities.', '/about');
  return <Shell><PageIntro label="The studio · Lagos, Nigeria" title={<>Small by choice.<br /><span>Serious about the work.</span></>} description="Arlotech is an independent team of designers and developers. We work closely with people who care about the business they are building." side={<span>Since 2022<br />Working worldwide</span>} />
    <section className="about-story wrap section"><div className="about-story__label"><Kicker>Why Arlotech</Kicker></div><div><h2>Good businesses deserve a digital presence that feels as considered as the work they do.</h2><p>We started Arlotech after seeing too many businesses settle for websites that were hard to use, slow to load, or did not reflect the quality of their work. We wanted to make something better, with close collaboration from the first conversation to launch.</p><p>We are a small team, so projects get our attention directly. We have worked with food brands, legal practices, churches, fashion labels, property businesses, photographers, and digital products.</p><a className="text-link" href="/work">See the projects <Arrow diagonal /></a></div></section>
    <section className="about-values"><div className="wrap about-values__inner"><Kicker>What we believe</Kicker><div className="values-grid"><article><span>01</span><h3>Clarity over noise</h3><p>Make the useful thing obvious. Let the work speak without making people hunt for it.</p></article><article><span>02</span><h3>Craft with a reason</h3><p>Every detail should earn its place, from the first headline to the final interaction.</p></article><article><span>03</span><h3>People first</h3><p>Good technology feels thoughtful because it starts with the person on the other side.</p></article></div></div></section>
    <section className="strip-cta wrap"><p>Let’s make something useful together.</p><a className="text-link" href="/contact">Meet us on a call <Arrow diagonal /></a></section>
  </Shell>;
}

function getBlogPosts() {
  const [items, setItems] = useState(starterPosts);
  useEffect(() => {
    let active = true;
    fetch('/api/posts.php').then((response) => response.ok ? response.json() : null).then((data) => {
      if (active && Array.isArray(data) && data.length) setItems(data);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  return items;
}

function PostCard({ post, index }) {
  return <Reveal className="post-card" delay={(index % 3) * 70}><a href={`/blog/${post.slug}`}>
    <span className="post-card__meta">{post.category} <i /> {post.readTime || '5 min read'}</span>
    <h2>{post.title}</h2><p>{post.excerpt}</p><span className="post-card__date">{post.date}</span><span className="post-card__arrow"><Arrow diagonal /></span>
  </a></Reveal>;
}

function BlogPage() {
  usePageMeta('Digital Studio Journal | Arlotech', 'Practical notes from Arlotech on web design, SEO, branding, technology, and growing a business online.', '/blog');
  const items = getBlogPosts();
  return <Shell><PageIntro label="Journal · ideas for the long game" title={<>Thoughts for<br /><span>building online.</span></>} description="Notes on making websites clearer, businesses easier to find, and digital work more useful." side={<span>Ideas, practical guides<br />and studio notes</span>} />
    <section className="section wrap blog-grid">{items.map((post, index) => <PostCard post={post} index={index} key={post.slug} />)}</section>
  </Shell>;
}

function BlogPostPage({ slug }) {
  const [post, setPost] = useState(() => starterPosts.find((item) => item.slug === slug));
  useEffect(() => {
    let active = true;
    fetch(`/api/posts.php?slug=${encodeURIComponent(slug)}`).then((response) => response.ok ? response.json() : null).then((data) => {
      if (active && data && !data.error) setPost(data);
    }).catch(() => {});
    return () => { active = false; };
  }, [slug]);
  useEffect(() => {
    if (!post) {
      document.title = 'Article not found | Arlotech Journal';
      const description = document.querySelector('meta[name="description"]');
      if (description) description.content = 'This article could not be found. Browse the Arlotech journal for more studio notes.';
      const canonical = document.querySelector('link[rel="canonical"]');
      if (canonical) canonical.href = `https://arlotech.com.ng/blog/${slug}`;
      return;
    }
    document.title = `${post.title} | Arlotech Journal`;
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = post.excerpt || post.title;
    const url = `https://arlotech.com.ng/blog/${slug}`;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = url;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.content = document.title;
    const ogDescription = document.querySelector('meta[property="og:description"]');
    if (ogDescription) ogDescription.content = post.excerpt || post.title;
    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.content = url;
    const twitterTitle = document.querySelector('meta[name="twitter:title"]');
    if (twitterTitle) twitterTitle.content = document.title;
    const twitterDescription = document.querySelector('meta[name="twitter:description"]');
    if (twitterDescription) twitterDescription.content = post.excerpt || post.title;
  }, [post, slug]);
  if (!post) return <Shell><PageIntro label="Journal" title={<>That article<br /><span>has moved.</span></>} description="The article may have been renamed or removed. Browse the journal for more studio notes." /><div className="wrap section"><a className="button button--dark" href="/blog">Back to journal <Arrow /></a></div></Shell>;
  const paragraphs = Array.isArray(post.content) ? post.content : post.paragraphs || [];
  return <Shell><article className="article-page wrap"><a className="back-link" href="/blog">← Back to journal</a><header className="article-head"><Kicker>{post.category} · {post.readTime || '5 min read'}</Kicker><h1>{post.title}</h1><p>{post.excerpt}</p><div className="article-head__byline">{post.date} <span>·</span> {post.author || 'Arlotech Studio'}</div></header><div className="article-body">{post.image && <img className="article-body__image" src={post.image} alt="" />}{paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}<div className="article-end"><span>Have a project in mind?</span><a className="text-link" href="/contact">Let’s talk <Arrow diagonal /></a></div></div></article></Shell>;
}

function ContactPage() {
  usePageMeta('Contact Arlotech | Start a Website Project', 'Talk with Arlotech about a website, online store, or digital product. Based in Lagos and working with clients worldwide.', '/contact');
  const [brief, setBrief] = useState({ name: '', company: '', email: '', type: '', budget: '', timeline: '', details: '' });
  const [notice, setNotice] = useState('');
  const update = (event) => setBrief((current) => ({ ...current, [event.target.name]: event.target.value }));
  const message = () => `Name: ${brief.name}\nCompany: ${brief.company}\nProject: ${brief.type}\nBudget: ${brief.budget}\nTimeline: ${brief.timeline}\nEmail: ${brief.email}\n\nDetails:\n${brief.details}`;
  const send = (channel) => (event) => {
    event.preventDefault();
    if (!brief.name.trim() || !brief.details.trim()) {
      setNotice('Add your name and a few words about the project first.');
      return;
    }
    setNotice('');
    if (channel === 'email') window.location.href = `mailto:${contact.email}?subject=${encodeURIComponent(`Project enquiry from ${brief.name}`)}&body=${encodeURIComponent(message())}`;
    else window.open(`${contact.whatsapp}?text=${encodeURIComponent(`Hi Arlotech,\n\n${message()}`)}`, '_blank', 'noopener,noreferrer');
  };
  return <Shell><PageIntro label="Contact · tell us what you have in mind" title={<>Let’s make<br /><span>the next move.</span></>} description="Share a little about your project. We’ll get back to you within one working day with a few useful next steps." side={<span>{contact.location}<br /><a href={`mailto:${contact.email}`}>{contact.email}</a></span>} />
    <section className="section wrap contact-layout"><form className="contact-form" onSubmit={(event) => event.preventDefault()}>
      <h2>Start with the basics</h2>
      <div className="field-grid"><label>Your name<input name="name" value={brief.name} onChange={update} autoComplete="name" required placeholder="Full name" /></label><label>Company or brand<input name="company" value={brief.company} onChange={update} autoComplete="organization" placeholder="If you have one" /></label></div>
      <label>Your email<input name="email" type="email" value={brief.email} onChange={update} autoComplete="email" placeholder="you@example.com" /></label>
      <label>What are you looking to build?<input name="type" value={brief.type} onChange={update} placeholder="Website, online store, web app…" /></label>
      <div className="field-grid"><label>Budget (optional)<input name="budget" value={brief.budget} onChange={update} placeholder="A rough range is helpful" /></label><label>Timing (optional)<input name="timeline" value={brief.timeline} onChange={update} placeholder="When would you like to start?" /></label></div>
      <label>Tell us a little more<textarea name="details" rows="5" value={brief.details} onChange={update} required placeholder="What is the goal? Who is it for? What should the site help people do?" /></label>
      {notice && <p className="form-notice" role="alert">{notice}</p>}
      <div className="contact-actions"><button className="button button--dark" onClick={send('email')}>Send by email <Arrow diagonal /></button><button className="button button--outline" onClick={send('whatsapp')}>Send on WhatsApp <Arrow diagonal /></button></div>
    </form><aside className="contact-aside"><div className="contact-aside__card"><Kicker>What happens next</Kicker><ol><li>We read your brief and reply within one working day.</li><li>We set up a short, no-pressure conversation.</li><li>You get a clear plan and a quote before work begins.</li></ol></div><div className="contact-aside__note"><span className="status-dot" /> No commitment. No pressure. Just a good first conversation.</div></aside></section>
  </Shell>;
}

function NotFoundPage() {
  usePageMeta('Page Not Found | Arlotech', 'The page could not be found. Browse Arlotech projects and services.', '/');
  return <Shell><PageIntro label="404 · not found" title={<>A little off<br /><span>the map.</span></>} description="We cannot find that page. It may have moved or the link may be incomplete." /><section className="wrap section"><a className="button button--dark" href="/">Back home <Arrow /></a></section></Shell>;
}

function App() {
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  if (path === '/') return <HomePage />;
  if (path === '/work') return <WorkPage />;
  if (path === '/services') return <ServicesPage />;
  if (path === '/process') return <ProcessPage />;
  if (path === '/infrastructure') return <InfrastructurePage />;
  if (path === '/about') return <AboutPage />;
  if (path === '/contact') return <ContactPage />;
  if (path === '/blog') return <BlogPage />;
  if (path.startsWith('/blog/')) return <BlogPostPage slug={path.slice('/blog/'.length)} />;
  return <NotFoundPage />;
}

createRoot(document.getElementById('root')).render(<App />);
