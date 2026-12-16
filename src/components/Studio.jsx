import { useId, useRef, useState } from 'react';
import { projects } from '../content';
import { founderPortrait } from '../data/identity.js';
import './Studio.css';

// Original Arlotech sections: editorial service rows, a keyboard-operable
// process accordion and a layered founder portrait. No gated source is used.
const SERVICES = [
  { title: 'Websites.', descriptor: 'A presence with a point of view.', copy: 'Expressive websites that make your business easy to understand and hard to forget. Designed around your content, built to feel right on every screen.', tags: ['Web design', 'React & Next.js', 'Responsive development'], project: 'H.O.F Studio', mood: 'web' },
  { title: 'Stores.', descriptor: 'Make the browsing part of the experience.', copy: 'Shopify and e-commerce experiences that give the products room to speak. Clear collections, considered product pages and a straightforward path to checkout.', tags: ['Shopify', 'E-commerce', 'Storefront design'], project: 'Itan Clothing', mood: 'store' },
  { title: 'Web apps.', descriptor: 'Useful ideas, brought to life.', copy: 'Dashboards, platforms and custom interfaces built around real tasks. Clear flows and considered details turn an idea into something people can use.', tags: ['Web applications', 'Dashboards', 'User journeys'], project: 'Aurum Project Controls', mood: 'app' },
  { title: 'Interfaces.', descriptor: 'Every detail says something.', copy: 'Distinctive layouts, thoughtful typography and coherent interface systems. A visual language that belongs to your brand and keeps working as the product grows.', tags: ['UI / UX', 'Visual design', 'Design systems'], project: 'Havenly Realtors', mood: 'design' },
  { title: 'Better foundations.', descriptor: 'Good looks. Considered performance.', copy: 'Technical and on-page SEO, mobile usability and practical performance improvements. Identify the friction in an existing website and give the next version a clearer direction.', tags: ['Technical SEO', 'On-page SEO', 'Performance & support'], project: 'Olumide Adeyemi', mood: 'seo' },
];

function moveThrough(event, index, length, refs, select) {
  let next;
  if (event.key === 'ArrowDown') next = (index + 1) % length;
  else if (event.key === 'ArrowUp') next = (index - 1 + length) % length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = length - 1;
  if (next === undefined) return;
  event.preventDefault();
  select(next);
  refs.current[next]?.focus();
}

export function ServicesSection({ expanded = false, asPage = false }) {
  const Heading = asPage ? 'h1' : 'h2';
  const [active, setActive] = useState(0);
  const controls = useRef([]);
  const uid = useId();
  const service = SERVICES[active];
  const project = projects.find(item => item.title === service.project) || projects[0];
  return (
    <section className="studio-v2 studio-services" id="services" aria-labelledby={`${uid}-heading`}>
      <div className="container">
        <div className="studio-editorial-heading" data-reveal>
          <div><p className="section-kicker">What Arlotech can build with you</p><Heading className="section-title" id={`${uid}-heading`}>Thoughtfully designed.<br /><em>Precisely built.</em></Heading></div>
          <p className="studio-introduction">A website. A store. The next big idea. Design and development, in the same conversation.</p>
        </div>
        <div className="studio-service-composition">
          <div className="studio-service-list" aria-label="Explore services">
            {SERVICES.map((item, index) => <div className={`studio-service-row${active === index ? ' is-active' : ''}`} key={item.title} data-reveal onPointerEnter={event => { if (event.pointerType === 'mouse') setActive(index); }}>
              <h3><button ref={el => { controls.current[index] = el; }} id={`${uid}-service-${index}`} type="button" aria-expanded={active === index} aria-controls={`${uid}-description-${index}`} onFocus={() => setActive(index)} onClick={() => setActive(index)} onKeyDown={event => moveThrough(event, index, SERVICES.length, controls, setActive)}><span>{item.title}</span><span className="studio-service-toggle" aria-hidden="true" /></button></h3>
              <div id={`${uid}-description-${index}`} role="region" aria-labelledby={`${uid}-service-${index}`} className="studio-service-description" hidden={active !== index}>
                <p>{item.copy}</p><ul>{item.tags.map(tag => <li key={tag}>{tag}</li>)}</ul>
              </div>
            </div>)}
          </div>
          <div className={`studio-service-art studio-service-art--${service.mood}`} data-reveal>
            <div className="studio-service-art-lines" aria-hidden="true"><span /><span /><span /></div>
            <div className="studio-service-art-top"><span>Made by Arlotech</span><span>{project.category}</span></div>
            <div className="studio-service-visual" key={project.title}>
              <div className="studio-project-shadow" aria-hidden="true" />
              <div className="studio-project-print"><div className="studio-project-browser" aria-hidden="true"><i /><i /><i /><span>{new URL(project.href).hostname}</span></div><img src={project.image} alt={`${project.title} website, an Arlotech project`} width="706" height="594" loading="lazy" /></div>
              <span className="studio-service-art-stamp" aria-hidden="true">Made with<br /><em>intention.</em></span>
            </div>
            <div className="studio-service-art-bottom"><p>{service.descriptor}</p><a href="/work">Explore the work</a></div>
          </div>
        </div>
        <div className="studio-services-closing" data-reveal><p>{expanded ? 'Already have a website? Find out what is working, what is holding it back and where to begin.' : 'Different starting points. The same attention to detail.'}</p><a className="text-link" href="/contact">Tell us what you have in mind</a></div>
      </div>
    </section>
  );
}

const PROCESS_STAGES = [
  { label: 'Discover', word: 'Understand.', title: 'The right questions come first.', text: 'You tell me about the business, the audience and what you want people to do. I turn that conversation into a clear brief for your review.', outcome: 'A shared direction', details: ['Your audience and goals', 'Content and functionality', 'Scope and priorities'] },
  { label: 'Design', word: 'Explore.', title: 'Give the idea a point of view.', text: 'I explore the page structure, visual language and key interactions. You see the direction, share your thoughts and help shape what comes next.', outcome: 'An agreed visual direction', details: ['Page structure', 'Visual exploration', 'Key layouts and interactions'] },
  { label: 'Build', word: 'Make.', title: 'Make every part work together.', text: 'The design becomes a responsive website or application. Content, interfaces and movement come together in a working preview you can explore.', outcome: 'A working website preview', details: ['Responsive development', 'Content and integrations', 'Interactions and accessibility'] },
  { label: 'Refine', word: 'Consider.', title: 'The finishing details matter.', text: 'You and I review the experience together. I test the important journeys and refine the details, with room for your feedback before the work goes live.', outcome: 'A reviewed, refined experience', details: ['Device and browser checks', 'Content and journey review', 'Feedback and final refinements'] },
  { label: 'Launch', word: 'Begin.', title: 'Ready to meet the world.', text: 'I prepare the agreed launch setup, check the live website and walk you through the handover. You know how the site works and what happens next.', outcome: 'A live website and handover', details: ['Launch preparation', 'Live website checks', 'Handover and next steps'] },
];

export function ProcessSection({ asPage = false } = {}) {
  const Heading = asPage ? 'h1' : 'h2';
  const [active, setActive] = useState(0);
  const controls = useRef([]);
  const uid = useId();
  const stage = PROCESS_STAGES[active];
  return (
    <section className="studio-v2 studio-process" id="process" aria-labelledby={`${uid}-heading`}>
      <div className="container">
        <div className="studio-process-heading" data-reveal><p className="section-kicker">How I work</p><Heading className="section-title" id={`${uid}-heading`}>A conversation.<br />Then <em>something real.</em></Heading><p>You bring the idea. I guide it from the first conversation to the final detail.</p></div>
        <div className="studio-process-composition">
          <div className="studio-process-list">
            {PROCESS_STAGES.map((item, index) => <div className={`studio-process-step${active === index ? ' is-active' : ''}`} key={item.label} data-reveal>
              <h3><button ref={el => { controls.current[index] = el; }} id={`${uid}-step-${index}`} type="button" aria-expanded={active === index} aria-controls={`${uid}-detail-${index}`} onClick={() => setActive(index)} onKeyDown={event => moveThrough(event, index, PROCESS_STAGES.length, controls, setActive)}><span>{item.label}</span><span className="studio-service-toggle" aria-hidden="true" /></button></h3>
              <div className="studio-process-detail" id={`${uid}-detail-${index}`} aria-labelledby={`${uid}-step-${index}`} role="region" hidden={active !== index}><h4>{item.title}</h4><p>{item.text}</p></div>
            </div>)}
          </div>
          <aside className="studio-process-art" aria-label="What this stage brings" data-reveal>
            <div className="studio-process-word" key={stage.word} aria-hidden="true">{stage.word}</div>
            <div className="studio-process-orbit" aria-hidden="true"><span /><span /><span /><i style={{ '--stage-angle': `${active * 68 - 45}deg` }} /></div>
            <div className="studio-process-deliverable" key={stage.label}><p className="studio-small-label">What this gives you</p><h3>{stage.outcome}</h3><ul>{stage.details.map(detail => <li key={detail}>{detail}</li>)}</ul></div>
            <p className="studio-process-footnote">A clear next step, at every stage.</p>
          </aside>
        </div>
      </div>
    </section>
  );
}

const PRINCIPLES = [
  ['Start with people.', 'The best decisions begin with understanding who the website is for and what they need.'],
  ['Care about the craft.', 'Typography, movement and the small details deserve the same care as the big idea.'],
  ['Make it useful.', 'A strong first impression should lead to an experience that works in everyday use.'],
];

export function AboutSection({ expanded = false, asPage = false }) {
  const Heading = asPage ? 'h1' : 'h2';
  return (
    <section className="studio-v2 studio-about" id="about" aria-labelledby="studio-about-title">
      <div className="container">
        <div className="studio-about-heading" data-reveal><p className="section-kicker">Meet the founder</p><Heading className="section-title" id="studio-about-title">{asPage ? <>Christopher Segun.<br /><em>Known as Arlo.</em></> : <>Built with purpose.<br /><em>Made for people.</em></>}</Heading></div>
        <div className="studio-about-composition">
          <figure className="studio-founder-stage studio-founder-stage--portrait" data-reveal>
            <div className="studio-founder-photo"><img {...founderPortrait} alt="Christopher Segun, founder of Arlotech" loading="lazy" decoding="async" /></div>
            <figcaption><span>Christopher Segun</span><span>Designer &amp; developer</span></figcaption>
          </figure>
          <div className="studio-founder-copy" data-reveal><span className="studio-founder-hello">Hello, I’m Arlo.</span><h3>Designer.<br />Developer.<br /><em>In your corner.</em></h3><p>My name is Christopher Segun. I’m a frontend developer and visual designer based in Nigeria, and I founded Arlotech. I started out as a graphic designer, and that still shapes how I build websites: I think about what people notice first, what they need to understand, and where they’ll go next.</p><p>I’m in my fourth year of studying Mechanical Engineering at Ekiti State University. What I enjoy about engineering is the same thing that drew me to design: taking an idea, figuring out the details, and making it work.</p><p>My background in digital marketing taught me to think beyond how a site looks. I want visitors to understand what a business offers and find it easy to take the next step, whether that’s exploring its work or getting in touch.</p><p>Alongside client work, I build projects of my own, including Recalro, a learning platform. My own projects give me room to experiment and bring what I learn into the next build.</p><a className="text-link" href={expanded ? '/contact' : '/about'}>{expanded ? 'Let’s talk about your idea' : 'A little more about me'}</a></div>
        </div>
        {expanded && <div className="studio-founder-principles">{PRINCIPLES.map(([title, text]) => <article key={title} data-reveal><h3>{title}</h3><p>{text}</p></article>)}</div>}
        {expanded && <section className="studio-arlotech" aria-labelledby="studio-arlotech-heading" data-reveal><div><p className="section-kicker">About the studio</p><h2 className="section-title" id="studio-arlotech-heading">About Arlotech</h2></div><div className="studio-arlotech-copy"><p>Arlotech is a web design and development studio founded by Christopher Segun. It helps businesses build websites that make it easy for people to understand what they offer, see their work, and get in touch.</p><p>Arlotech builds custom websites and Shopify stores, redesigns existing sites, and improves site speed and search visibility. The details depend on the business: a photographer needs a gallery that puts the images first, while a service business needs a straightforward way for customers to request a quote.</p><p>The goal is a website that feels like your brand, works well on a phone, and gives visitors a clear next step.</p></div></section>}
      </div>
    </section>
  );
}
