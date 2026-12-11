import { useEffect, useRef, useState } from 'react';
import { AppWindow, Check, Copy, Mail, MessageCircle, PanelsTopLeft, Search, ShoppingBag } from 'lucide-react';
import { contact, projects } from '../content';
import './Conversion.css';

// Original editorial adaptations of the selected public component patterns.
// The interactive print stack and halftone canvas are implemented for Arlotech.
// Draft actions execute only after a visitor validates and submits the form.

const questions = [
  {
    question: 'What can you build for me?',
    answer: 'A new website, a considered redesign, an online store or a useful web application. The starting point is what your business needs and what your visitors should be able to do. Your project scope brings the design, development and any supporting work into one clear plan.',
  },
  {
    question: 'What should I prepare?',
    answer: 'Bring your idea, a little context about your business and any examples you like. Existing brand files, copy and photography are helpful, but you do not need to have everything figured out. I can help you identify the missing pieces before agreeing the scope.',
  },
  {
    question: 'How long will my project take?',
    answer: 'That depends on the scope, the content and any integrations the site needs. Share your preferred launch date in your enquiry so I can propose a realistic schedule, including time for your feedback and final checks.',
  },
  {
    question: 'How is the project priced?',
    answer: 'Pricing depends on the pages, features, content and integrations your project needs. Share a budget range if you have one; it is optional. After we discuss the brief, I will outline the scope, timeline, fees and any third-party costs before work begins.',
  },
  {
    question: 'What happens at handover?',
    answer: 'I will discuss ownership, source files, hosting, account access and any third-party licences with you as part of the project agreement. Tell me if you need to manage content yourself so the right editing and handover approach can be included in the scope.',
  },
  {
    question: 'Can you help after launch?',
    answer: 'Ongoing support can cover content updates, improvements and help keeping your site in good shape. The type of support, its cost and how requests are handled are agreed separately around what you actually need.',
  },
];


export function FAQSection() {
  const [openIndex, setOpenIndex] = useState(0);
  const questionButtons = useRef([]);
  function moveFocus(event, index) {
    const destinations = { ArrowDown: (index + 1) % questions.length, ArrowUp: (index - 1 + questions.length) % questions.length, Home: 0, End: questions.length - 1 };
    if (destinations[event.key] !== undefined) { event.preventDefault(); questionButtons.current[destinations[event.key]]?.focus(); }
  }
  return (
    <section className="faq-section" aria-labelledby="faq-heading">
      <div className="container faq-layout">
        <div className="faq-heading-side" data-reveal>
          <p className="section-kicker">Before getting started</p>
          <h2 className="faq-heading" id="faq-heading">Good<br />questions.<br /><em>Clear answers.</em></h2>
          <p className="faq-introduction">A little clarity on the practical things. There’s room for the rest in a conversation.</p>
          <a className="faq-contact-link" href="/contact">Ask me something else</a>
        </div>
        <div className="faq-list" data-reveal>
          {questions.map((item, index) => {
            const isOpen = index === openIndex;
            return (
              <div className={`faq-item${isOpen ? ' faq-item-open' : ''}`} key={item.question}>
                <h3 className="faq-question-heading"><button className="faq-question" type="button" ref={(element) => { questionButtons.current[index] = element; }} id={`faq-question-${index}`} aria-expanded={isOpen} aria-controls={`faq-answer-${index}`} onClick={() => setOpenIndex(isOpen ? null : index)} onKeyDown={(event) => moveFocus(event, index)}><span>{item.question}</span><span className="faq-toggle" aria-hidden="true" /></button></h3>
                <div className="faq-answer-grid" id={`faq-answer-${index}`} role="region" aria-labelledby={`faq-question-${index}`} aria-hidden={!isOpen} inert={!isOpen ? true : undefined}><div className="faq-answer-inner"><p className="faq-answer">{item.answer}</p></div></div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const closingProjects = ['Recalro', 'SNUPIBG', 'H.O.F Studio', 'Havenly Realtors']
  .map((title) => projects.find((project) => project.title === title)
    || (title === 'Havenly Realtors' ? projects.find((project) => /^Havenly/i.test(project.title)) : null))
  .filter(Boolean);

export function ClosingCTA() {
  const [selectedPrint, setSelectedPrint] = useState(-1);
  const [copyStatus, setCopyStatus] = useState('');
  async function copyEmail() {
    try { await navigator.clipboard.writeText(contact.email); setCopyStatus('Email address copied.'); }
    catch { setCopyStatus(`You can copy this address: ${contact.email}`); }
  }
  return (
    <section className="closing-section" aria-labelledby="closing-heading">
      <div className="container">
        <div className="closing-overline"><p className="section-kicker">A good idea deserves a good beginning</p><a href="/work">Explore the work</a></div>
        <div className="closing-stage">
          <div className="closing-copy" data-reveal>
            <h2 className="closing-heading" id="closing-heading">LET’S MAKE<br />SOMETHING<br /><em>MATTER.</em></h2>
            <p className="closing-description">A business with ambition. A story worth telling.<br />A new chapter waiting to happen.</p>
            <div className="closing-actions"><a className="button closing-primary" href="/contact">Start a conversation</a><button className="closing-email" type="button" onClick={copyEmail} aria-label={`Copy email address ${contact.email}`}>{copyStatus === 'Email address copied.' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}<span>{contact.email}</span></button></div>
            <p className="closing-copy-status" role="status" aria-live="polite">{copyStatus}</p>
          </div>
          <div className="closing-prints" aria-label="Interactive project prints">
            {closingProjects.map((project, index) => <button type="button" key={project.title} className={`closing-print closing-print-${index + 1}`} aria-label={`Select ${project.title} project print`} aria-pressed={selectedPrint === index} onClick={() => setSelectedPrint(selectedPrint === index ? -1 : index)}><span className="closing-print-image"><img src={project.image} alt="" loading="lazy" width="706" height="594" /></span><span className="closing-print-caption"><span>{project.title}</span><small>{project.category}</small></span></button>)}
            <span className="closing-print-note">Pick one up.</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function HalftoneWordmark() {
  const canvasRef = useRef(null);
  const surfaceRef = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const canvas = canvasRef.current;
    const surface = surfaceRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !surface) return undefined;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduceMotion = media.matches;
    let inView = true;
    let width = 0, height = 0, particles = [], frame = 0, alive = true, touchTimer;
    const pointer = { x: -1000, y: -1000, active: false };
    function paint() {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#121314';
      ctx.beginPath();
      const dot = width < 600 ? 1.2 : 1.65;
      particles.forEach((p) => { ctx.moveTo(p.x + dot, p.y); ctx.arc(p.x, p.y, dot, 0, Math.PI * 2); });
      ctx.fill();
    }
    function animate() {
      frame = 0;
      if (!alive || reduceMotion || !inView) return;
      let moving = false;
      const radius = Math.max(58, Math.min(125, width * .11));
      particles.forEach((p) => {
        if (pointer.active) {
          const dx = p.x - pointer.x, dy = p.y - pointer.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance < radius) {
            const force = (1 - distance / radius) * 2.2;
            p.vx += dx / (distance || 1) * force;
            p.vy += dy / (distance || 1) * force;
          }
        }
        p.vx = (p.vx + (p.ox - p.x) * .055) * .82;
        p.vy = (p.vy + (p.oy - p.y) * .055) * .82;
        p.x += p.vx; p.y += p.vy;
        if (Math.abs(p.vx) + Math.abs(p.vy) + Math.abs(p.ox - p.x) + Math.abs(p.oy - p.y) > .08) moving = true;
      });
      paint();
      if (pointer.active || moving) frame = requestAnimationFrame(animate);
    }
    function wake() { if (!frame && !reduceMotion && alive && inView) frame = requestAnimationFrame(animate); }
    function rebuild() {
      if (!alive) return;
      const rect = surface.getBoundingClientRect();
      width = Math.round(rect.width); height = Math.round(rect.height);
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const mask = document.createElement('canvas'); mask.width = width; mask.height = height;
      const maskCtx = mask.getContext('2d');
      if (!maskCtx) return;
      const fontName = '"Bricolage Grotesque Variable", "Bricolage Grotesque", sans-serif';
      maskCtx.font = `800 200px ${fontName}`;
      const fontSize = Math.min(height * 1.03, (width - 8) / maskCtx.measureText('ARLOTECH').width * 200);
      maskCtx.font = `800 ${fontSize}px ${fontName}`;
      maskCtx.textAlign = 'center'; maskCtx.textBaseline = 'middle'; maskCtx.fillStyle = '#000';
      maskCtx.fillText('ARLOTECH', width / 2, height * .53);
      const pixels = maskCtx.getImageData(0, 0, width, height).data;
      const gap = width < 600 ? 4 : 5.5;
      particles = [];
      for (let y = 2; y < height; y += gap) {
        for (let x = 2; x < width; x += gap) {
          if (pixels[(Math.floor(y) * width + Math.floor(x)) * 4 + 3] > 100) particles.push({ x, y, ox: x, oy: y, vx: 0, vy: 0 });
        }
      }
      paint(); setReady(true);
    }
    function move(event) {
      if (reduceMotion) return;
      const bounds = surface.getBoundingClientRect();
      pointer.x = event.clientX - bounds.left; pointer.y = event.clientY - bounds.top; pointer.active = true; wake();
    }
    function leave() { pointer.active = false; wake(); }
    function press(event) {
      move(event);
      if (event.pointerType === 'touch') { clearTimeout(touchTimer); touchTimer = setTimeout(leave, 500); }
    }
    function preferenceChanged() {
      reduceMotion = media.matches; pointer.active = false;
      if (frame) cancelAnimationFrame(frame); frame = 0;
      particles.forEach((p) => { p.x = p.ox; p.y = p.oy; p.vx = 0; p.vy = 0; }); paint();
    }
    const observer = new ResizeObserver(rebuild); observer.observe(surface);
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (!inView) { pointer.active = false; cancelAnimationFrame(frame); frame = 0; }
      else wake();
    }, { rootMargin: '100px' });
    visibility.observe(surface);
    surface.addEventListener('pointermove', move); surface.addEventListener('pointerdown', press); surface.addEventListener('pointerleave', leave); surface.addEventListener('pointerup', leave); media.addEventListener('change', preferenceChanged);
    rebuild(); document.fonts?.ready.then(() => { if (alive) rebuild(); });
    return () => { alive = false; observer.disconnect(); visibility.disconnect(); cancelAnimationFrame(frame); clearTimeout(touchTimer); surface.removeEventListener('pointermove', move); surface.removeEventListener('pointerdown', press); surface.removeEventListener('pointerleave', leave); surface.removeEventListener('pointerup', leave); media.removeEventListener('change', preferenceChanged); };
  }, []);
  return <div className={`footer-wordmark${ready ? ' footer-wordmark-ready' : ''}`} ref={surfaceRef} role="img" aria-label="Arlotech"><span className="footer-wordmark-fallback" aria-hidden="true">ARLOTECH</span><canvas ref={canvasRef} aria-hidden="true" /></div>;
}

export function Footer() {
  function backToTop() { window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  return (
    <footer className="footer-section"><div className="container">
      <div className="footer-top"><p className="footer-motto">Thoughtful design.<br /><em>A lasting impression.</em></p><nav className="footer-navigation" aria-label="Footer navigation"><a href="/work">My work</a><a href="/services">Services</a><a href="/about">Meet Arlo</a><a href="/reviews">Leave a review</a><a href="/process">Process</a><a href="/contact">Contact</a></nav><div className="footer-contact"><p className="footer-label">Have something in mind?</p><a href={`mailto:${contact.email}`}>{contact.email}</a><a href={contact.whatsapp} target="_blank" rel="noopener noreferrer">Talk on WhatsApp</a></div></div>
      <HalftoneWordmark />
      <div className="footer-bottom"><span>© 2025 Arlotech.</span><span>{contact.location}</span><button type="button" onClick={backToTop}>Back to top</button></div>
    </div></footer>
  );
}

const enquiryServices = [
  { value: 'Website design & development', title: 'A website', description: 'A new home for your business.', icon: PanelsTopLeft },
  { value: 'E-commerce / Shopify', title: 'An online store', description: 'A better way to browse and buy.', icon: ShoppingBag },
  { value: 'Web application', title: 'A web application', description: 'A useful idea, brought to life.', icon: AppWindow },
  { value: 'SEO & ongoing support', title: 'SEO & support', description: 'Make more of what you have.', icon: Search },
];

export function ContactPage() {
  const [draftStatus, setDraftStatus] = useState(null);

  function openDraft(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const email = String(data.get('email') || '').trim();
    const details = String(data.get('details') || '').trim();
    form.elements.namedItem('name').setCustomValidity(name ? '' : 'Please enter your name.');
    form.elements.namedItem('details').setCustomValidity(details ? '' : 'Please add a little context about your project.');
    if (!form.reportValidity()) return;
    const services = data.getAll('services').join(', ') || 'I would like help choosing';
    const budget = String(data.get('budget') || '').trim() || 'To discuss';
    const timeline = String(data.get('timeline') || '').trim() || 'To discuss';
    const message = `Hello Arlotech,\n\nI would like to discuss a project.\n\nName: ${name}\nEmail: ${email}\nInterested in: ${services}\nBudget: ${budget}\nPreferred timeline: ${timeline}\n\nAbout the project:\n${details}`;
    const channel = event.nativeEvent.submitter?.value === 'whatsapp' ? 'whatsapp' : 'email';

    if (channel === 'whatsapp') {
      const draftUrl = `${contact.whatsapp}?text=${encodeURIComponent(message)}`;
      window.open(draftUrl, '_blank', 'noopener,noreferrer');
      setDraftStatus({ channel, url: draftUrl, text: 'Draft opened in WhatsApp. Review it and send when you’re ready.' });
    } else {
      const draftUrl = `mailto:${contact.email}?subject=${encodeURIComponent(`Project enquiry from ${name}`)}&body=${encodeURIComponent(message)}`;
      window.location.href = draftUrl;
      setDraftStatus({ channel, url: draftUrl, text: 'Draft opened in your email app. Review it and send when you’re ready.' });
    }
  }

  return (
    <div className="contact-page">
      <section className="container contact-layout" aria-labelledby="contact-heading">
        <div className="contact-intro">
          <p className="section-kicker">Start a conversation</p>
          <h1 className="contact-heading" id="contact-heading">A GOOD<br />START IS<br /><span>A HELLO.</span></h1>
          <p className="contact-intro-text">Tell me what you have in mind. A fresh idea, a website that needs a new direction, or a business ready for its next chapter.</p>
          <div className="contact-direct">
            <a href={`mailto:${contact.email}`}><Mail size={19} aria-hidden="true" /><span>{contact.email}</span></a>
            <a href={contact.whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle size={19} aria-hidden="true" /><span>Talk on WhatsApp</span></a>
          </div>
          <div className="contact-small-note"><span className="contact-note-mark" aria-hidden="true" /><p>You do not need a perfect brief.<br />A little context is a good start.</p></div>
        </div>

        <form className="contact-form" onSubmit={openDraft}>
          <div className="contact-form-heading"><h2>A little about your project.</h2><p>Give me the shape of it. I’ll help you work out the details.</p></div>
          <fieldset className="contact-services">
            <legend>What are you thinking?<span>Choose any that fit.</span></legend>
            <div className="contact-service-grid">
              {enquiryServices.map(({ value, title, description, icon: Icon }) => (
                <label className="contact-service-choice" key={value}>
                  <input className="contact-service-checkbox" type="checkbox" name="services" value={value} />
                  <Icon className="contact-service-icon" size={21} strokeWidth={1.5} aria-hidden="true" />
                  <span className="contact-service-title">{title}</span>
                  <span className="contact-service-description">{description}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="contact-field-row">
            <label className="contact-field" htmlFor="contact-name"><span>Your name <span className="contact-required" aria-hidden="true">*</span></span><input id="contact-name" name="name" autoComplete="name" required maxLength={100} onInput={(event) => event.currentTarget.setCustomValidity('')} placeholder="What should I call you?" /></label>
            <label className="contact-field" htmlFor="contact-email"><span>Email address <span className="contact-required" aria-hidden="true">*</span></span><input id="contact-email" name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@company.com" /></label>
          </div>
          <div className="contact-field-row">
            <label className="contact-field" htmlFor="contact-budget"><span>Budget range <span className="contact-optional">Optional</span></span><input id="contact-budget" name="budget" maxLength={100} placeholder="A range you’re comfortable with" /></label>
            <label className="contact-field" htmlFor="contact-timeline"><span>Preferred timeline <span className="contact-optional">Optional</span></span><select id="contact-timeline" name="timeline" defaultValue=""><option value="">Choose if you know</option><option>As soon as possible</option><option>Within 1–2 months</option><option>Within 3–6 months</option><option>I’m exploring options</option></select></label>
          </div>
          <label className="contact-field" htmlFor="contact-details"><span>Tell me about it <span className="contact-required" aria-hidden="true">*</span></span><textarea id="contact-details" name="details" required rows={5} maxLength={3000} onInput={(event) => event.currentTarget.setCustomValidity('')} placeholder="What are you building, who is it for, and what would a good result look like?" /></label>
          <p className="contact-required-note">Name, email and project details are required.</p>
          <div className="contact-submit-actions"><button className="button contact-email-submit" type="submit" name="draftChannel" value="email"><Mail size={17} aria-hidden="true" />Open email draft</button><button className="contact-whatsapp-submit" type="submit" name="draftChannel" value="whatsapp"><MessageCircle size={17} aria-hidden="true" />Open WhatsApp draft</button></div>
          <p className="contact-draft-note">Your message opens in your email app or WhatsApp. You can review it there before sending.</p>
          {draftStatus && <div className="contact-feedback" role="status" aria-live="polite"><Check size={19} aria-hidden="true" /><div><p>{draftStatus.text}</p><a href={draftStatus.url} target={draftStatus.channel === 'whatsapp' ? '_blank' : undefined} rel={draftStatus.channel === 'whatsapp' ? 'noopener noreferrer' : undefined}>Open the draft again</a></div></div>}
        </form>
      </section>
    </div>
  );
}
