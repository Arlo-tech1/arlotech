import { useId, useState } from 'react';
import { contact, projects } from '../content';
import './FraxbitClosing.css';
import { TechnologyLogos } from './TechnologyLogos';

function Arrow({ horizontal = false }) {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={horizontal ? 'M5 12h14M13 6l6 6-6 6' : 'M6 18 18 6M6 6h12v12'} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function EmailCopy({ className = '' }) {
  const [status, setStatus] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(contact.email); setStatus('Copied'); }
    catch { setStatus('Select the email address to copy it.'); }
  }
  return <span className={`fbc-email-copy ${className}`}><a href={`mailto:${contact.email}`}>{contact.email}</a><button type="button" onClick={copy} aria-label={`Copy ${contact.email}`}>{status === 'Copied' ? 'Copied' : 'Copy'}</button><span className="sr-only" role="status" aria-live="polite">{status}</span></span>;
}

const stories = projects.filter((project) => project.image);

function MovingNames({ names, reverse = false, paused, label }) {
  return <div className={`fbc-name-strip${reverse ? ' fbc-name-strip--reverse' : ''}`} data-paused={paused ? 'true' : undefined}>
    <p className="fbc-strip-label">{label}</p>
    <div className="fbc-name-window"><div className="fbc-name-track"><ul>{names.map((name) => <li key={name}>{name}</li>)}</ul><ul aria-hidden="true">{names.map((name) => <li key={name}>{name}</li>)}</ul></div></div>
  </div>;
}

export function ProjectStories({ onProjectSelect }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const project = stories[active];
  const storyId = useId();
  function move(direction) { setActive((index) => (index + direction + stories.length) % stories.length); }
  function handleKeys(event) {
    if (event.key === 'ArrowLeft') { event.preventDefault(); move(-1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); move(1); }
  }
  return <section className="fbc-stories" aria-labelledby="fbc-stories-heading">
    <div className="container">
      <header className="fbc-stories-heading" data-reveal><p className="fbc-kicker">Behind the work</p><h2 id="fbc-stories-heading">A story behind every build<span>.</span></h2></header>
      <div className="fbc-story-carousel" role="region" aria-roledescription="carousel" aria-label="Project stories" onKeyDown={handleKeys}>
        <div className="fbc-story-content" key={project.title} id={storyId} aria-live="polite" aria-atomic="true">
          <div className="fbc-story-meta"><p className="fbc-story-type">Project note</p><h3>{project.title}</h3><p>{project.category}</p><span>{project.group}</span></div>
          <div className="fbc-story-note"><span className="fbc-story-mark" aria-hidden="true"><Arrow /></span><p>{project.summary}</p><button type="button" className="fbc-story-open" onClick={() => onProjectSelect?.(project)}>Take a closer look <Arrow /></button></div>
        </div>
        <div className="fbc-story-controls"><div className="fbc-story-progress" aria-hidden="true"><span style={{ width: `${((active + 1) / stories.length) * 100}%` }} /></div><span className="fbc-story-count" aria-label={`Project ${active + 1} of ${stories.length}`}><b>{String(active + 1).padStart(2, '0')}</b><span>/</span>{String(stories.length).padStart(2, '0')}</span><div className="fbc-story-arrows"><button type="button" onClick={() => move(-1)} aria-label="Previous project story" aria-controls={storyId}><Arrow horizontal /></button><button type="button" onClick={() => move(1)} aria-label="Next project story" aria-controls={storyId}><Arrow horizontal /></button></div></div>
      </div>
      <div className="fbc-name-strips">
        <MovingNames names={stories.map((item) => item.title)} paused={paused} label="Projects" />
        <div className="fbc-name-strip"><p className="fbc-strip-label">The toolkit</p><TechnologyLogos paused={paused} showControl={false} /></div>
        <button className="fbc-motion-toggle" type="button" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? 'Resume motion' : 'Pause motion'}<span aria-hidden="true">{paused ? '▷' : 'Ⅱ'}</span></button>
      </div>
    </div>
  </section>;
}

const enquiryChoices = ['Web design', 'Development', 'E-commerce', 'SEO & support', 'Something else'];

export function FullContact({ asPage = false }) {
  const [draftStatus, setDraftStatus] = useState(null);
  const formId = useId();
  const Heading = asPage ? 'h1' : 'h2';

  function openDraft(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const email = String(data.get('email') || '').trim();
    const details = String(data.get('details') || '').trim();
    form.elements.namedItem('name').setCustomValidity(name ? '' : 'Please enter your name.');
    form.elements.namedItem('details').setCustomValidity(details ? '' : 'Please add a little about your project.');
    if (!form.reportValidity()) return;
    const services = data.getAll('services').join(', ') || 'I would like help choosing';
    const budget = String(data.get('budget') || '').trim() || 'To discuss';
    const message = `Hello Arlotech,\n\nI would like to discuss a project.\n\nName: ${name}\nEmail: ${email}\nInterested in: ${services}\nBudget: ${budget}\n\nAbout the project:\n${details}`;
    const channel = event.nativeEvent.submitter?.value === 'whatsapp' ? 'whatsapp' : 'email';
    if (channel === 'whatsapp') {
      const url = `${contact.whatsapp}?text=${encodeURIComponent(message)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
      setDraftStatus({ channel, url, text: 'Your WhatsApp draft is ready. Review it there and send when you’re ready.' });
    } else {
      const url = `mailto:${contact.email}?subject=${encodeURIComponent(`Project enquiry from ${name}`)}&body=${encodeURIComponent(message)}`;
      window.location.href = url;
      setDraftStatus({ channel, url, text: 'Your email draft is ready. Review it in your email app before sending.' });
    }
  }

  return <section className={`fbc-contact${asPage ? ' fbc-contact--page' : ''}`} id="get-started" aria-labelledby="fbc-contact-heading">
    <div className="container fbc-contact-layout">
      <div className="fbc-contact-copy">
        <p className="fbc-kicker">A good place to start</p>
        <Heading id="fbc-contact-heading">Let’s make your next idea real.</Heading>
        <p className="fbc-contact-intro">A new website, a useful product or a fresh direction. Tell us what you’re thinking, and we’ll work out the next step together.</p>
        <div className="fbc-contact-direct"><div><p>Write to us</p><EmailCopy /></div><div><p>Prefer a chat?</p><a href={contact.whatsapp} target="_blank" rel="noopener noreferrer">Talk on WhatsApp <Arrow /></a></div></div>
        <p className="fbc-personal-note"><span aria-hidden="true" />Your project. Every detail considered.</p>
      </div>
      <form className="fbc-enquiry-form" onSubmit={openDraft}>
        <header><h2>What do you have in mind?</h2><p>A little context is all it takes to get the conversation started.</p></header>
        <div className="fbc-field-row">
          <label className="fbc-field" htmlFor={`${formId}-name`}><span>Your name <span aria-hidden="true">*</span></span><input id={`${formId}-name`} name="name" autoComplete="name" required maxLength={100} onInput={(event) => event.currentTarget.setCustomValidity('')} /></label>
          <label className="fbc-field" htmlFor={`${formId}-email`}><span>Email <span aria-hidden="true">*</span></span><input id={`${formId}-email`} name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        </div>
        <fieldset className="fbc-enquiry-choices"><legend>I’m interested in</legend><div>{enquiryChoices.map((choice) => <label key={choice}><input type="checkbox" name="services" value={choice} /><span>{choice}</span></label>)}</div></fieldset>
        <label className="fbc-field fbc-budget-field" htmlFor={`${formId}-budget`}><span>Budget range <small>Optional</small></span><input id={`${formId}-budget`} name="budget" maxLength={100} placeholder="Your range and currency" /></label>
        <label className="fbc-field fbc-details-field" htmlFor={`${formId}-details`}><span>Tell us about your project <span aria-hidden="true">*</span></span><textarea id={`${formId}-details`} name="details" required maxLength={3000} rows={3} onInput={(event) => event.currentTarget.setCustomValidity('')} /></label>
        <div className="fbc-enquiry-actions"><button className="fbc-draft-submit" type="submit" name="draftChannel" value="email">Open email draft <span><Arrow /></span></button><button className="fbc-whatsapp-draft" type="submit" name="draftChannel" value="whatsapp">Use WhatsApp <Arrow /></button></div>
        <p className="fbc-form-note">Your message opens in your email app or WhatsApp for you to review and send. Name, email and project details are required.</p>
        {draftStatus && <div className="fbc-draft-status" role="status" aria-live="polite"><p>{draftStatus.text}</p><a href={draftStatus.url} target={draftStatus.channel === 'whatsapp' ? '_blank' : undefined} rel={draftStatus.channel === 'whatsapp' ? 'noopener noreferrer' : undefined}>Open the draft again <Arrow /></a></div>}
      </form>
    </div>
  </section>;
}

const footerNav = [['Home', '/'], ['Work', '/work'], ['Services', '/services'], ['Meet Arlo', '/about'], ['Leave a review', '/reviews'], ['Process', '/process'], ['Blog', '/blog'], ['Contact', '/contact']];
const footerServices = ['Web design', 'Development', 'E-commerce', 'SEO & support'];

export function FraxbitFooter() {
  function backToTop() { window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }
  return <footer className="fbc-footer">
    <div className="container fbc-footer-grid">
      <div className="fbc-footer-brand"><a href="/" aria-label="Arlotech home">Arlotech</a><p>Design and development for ambitious brands. Websites, stores and digital products made with care, from the first idea to the final detail.</p><a className="fbc-footer-hello" href="/contact"><span aria-hidden="true" />Let’s talk about your project</a></div>
      <nav aria-labelledby="fbc-footer-nav"><h2 id="fbc-footer-nav">Navigation</h2>{footerNav.map(([label, href]) => <a href={href} key={label}>{label}</a>)}</nav>
      <nav aria-labelledby="fbc-footer-services"><h2 id="fbc-footer-services">Services</h2>{footerServices.map((label) => <a href="/services" key={label}>{label}</a>)}<a href="/infrastructure">Performance & security</a></nav>
      <div className="fbc-footer-connect"><h2>Connect</h2><EmailCopy /><a href={contact.whatsapp} target="_blank" rel="noopener noreferrer">Talk on WhatsApp <Arrow /></a></div>
    </div>
      <div className="container fbc-footer-bottom"><span>© 2025 Arlotech.</span><nav className="fbc-footer-legal" aria-label="Website information"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><button type="button" onClick={() => window.dispatchEvent(new CustomEvent('arlotech:cookie-settings'))}>Cookie settings</button><a href="/admin" rel="nofollow">Admin</a></nav><span>{contact.location}</span><button type="button" onClick={backToTop}>Back to top <Arrow horizontal /></button></div>
  </footer>;
}
