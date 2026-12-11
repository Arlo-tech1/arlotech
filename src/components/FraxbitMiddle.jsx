import { useEffect, useRef, useState } from 'react';
import './FraxbitMiddle.css';

const capabilities = ['Business websites', 'Landing pages', 'Online stores', 'Personal portfolios', 'Web applications', 'Useful dashboards', 'Learning platforms', 'Digital experiences'];
const stages = [
  { title: 'Discover', copy: 'We talk through your business, your audience and what a useful outcome looks like.' },
  { title: 'Design & build', copy: 'The direction takes shape, the experience comes together and your feedback guides the details.' },
  { title: 'Launch', copy: 'We check the details across devices, connect the essentials and get your project live.' },
  { title: 'Support', copy: 'A clear handover, with updates and ongoing improvements available when you need them.' },
];

function Arrow() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/** Scroll changes visual emphasis only; every word remains available to readers. */
function useSectionProgress(reference, property) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const section = reference.current;
    if (!section) return undefined;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let currentStep = -1;
    function paint() {
      frame = 0;
      const bounds = section.getBoundingClientRect();
      const progress = preference.matches ? 1 : Math.max(0, Math.min(1, (window.innerHeight * .85 - bounds.top) / Math.max(1, bounds.height * .8)));
      section.style.setProperty(property, String(progress));
      const nextStep = Math.min(3, Math.floor(progress * 4));
      if (nextStep !== currentStep) { currentStep = nextStep; setStep(nextStep); }
    }
    function queue() { if (!frame) frame = requestAnimationFrame(paint); }
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    preference.addEventListener('change', queue);
    paint();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      preference.removeEventListener('change', queue);
    };
  }, [reference, property]);
  return step;
}

export function FullProcess({ asPage = false }) {
  const section = useRef(null);
  const timeline = useRef(null);
  useSectionProgress(section, '--fbm-progress');
  const active = useSectionProgress(timeline, '--fbm-progress');
  const Heading = asPage ? 'h1' : 'h2';
  return (
    <section ref={section} className={`fbm-process${asPage ? ' fbm-process--page' : ''}`} id="process-overview" aria-labelledby="fbm-process-title">
      <div className="fbm-container">
        <div className="fbm-heading-row">
          <div><p className="fbm-kicker">The Arlotech approach</p><Heading id="fbm-process-title">A clear path.<br />From idea to live<span>.</span></Heading></div>
          <div className="fbm-heading-aside"><p>Your project follows a shared direction, with clear communication and a thoughtful route to launch.</p><a className="fbm-pill" href={asPage ? '/contact' : '#get-started'}>Talk through your idea <span><Arrow /></span></a></div>
        </div>

        <div className="fbm-capabilities">
          <p className="fbm-row-label"><span aria-hidden="true">01</span>What Arlotech builds</p>
          <p className="fbm-capability-list">{capabilities.map((capability, index) => <span className="fbm-capability" style={{ '--fbm-word-index': index }} key={capability}>{capability}{index < capabilities.length - 1 && <span className="fbm-capability-dot" aria-hidden="true"> · </span>}</span>)}</p>
        </div>

        <div ref={timeline} className="fbm-timeline-area">
          <p className="fbm-row-label"><span aria-hidden="true">02</span>The process</p>
          <ol className="fbm-timeline">
            {stages.map((stage, index) => <li key={stage.title} data-active={active >= index}><span className="fbm-step-dot" aria-hidden="true" /><span className="fbm-step-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span><h3>{stage.title}</h3><p>{stage.copy}</p></li>)}
          </ol>
        </div>
      </div>
    </section>
  );
}

const reasons = [
  { title: 'Design that belongs to your brand', copy: 'Your story, identity and goals shape the direction.' },
  { title: 'A clear next step for your visitors', copy: 'A considered route to enquire, explore, learn or buy.' },
  { title: 'Comfortable on every screen', copy: 'Thoughtful layouts and interactions across devices.' },
  { title: 'Clarity from start to launch', copy: 'Shared milestones, useful feedback and a handover that makes sense.' },
];

export function WhyArlotech() {
  const section = useRef(null);
  useSectionProgress(section, '--why-progress');
  return (
    <section ref={section} className="why-arlotech" aria-labelledby="why-arlotech-title">
      <div className="why-content">
        <header className="why-heading"><p className="fbm-kicker">Why Arlotech</p><h2 id="why-arlotech-title">A better first impression.<br />A clearer way forward<span>.</span></h2><p className="why-introduction">Founded by <a href="/about">Christopher Segun, known as Arlo</a>, Arlotech brings design and development together. A thoughtful experience gives people a reason to stay, explore and take the next step.</p><a className="why-start" href="#get-started">Start a conversation <span><Arrow /></span></a></header>
        <ul className="why-reasons">{reasons.map((reason, index) => <li key={reason.title} style={{ '--why-reason-index': index }}><span className="why-reason-mark" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none"><path d="m4 10 4 4 8-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span><h3>{reason.title}</h3><p>{reason.copy}</p></li>)}</ul>
      </div>
    </section>
  );
}
