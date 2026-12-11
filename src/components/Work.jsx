import { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { archivedProjects, projects, serviceItems } from '../content.js';
import './Work.css';

/* Original Arlotech composition: manually controlled radial project reveals and
 * physical project folders. Informed by public visual references; no gated source
 * copied and no claim of using another creator's exact component implementation.
 * Project descriptions and links come exclusively from the shared content file. */

const groups = ['Creative & media', 'Business & community', 'Stores & brands', 'Web apps'];
const colors = {
  'Creative & media': '#d9ddd5',
  'Business & community': '#bfd2c7',
  'Stores & brands': '#e5da84',
  'Web apps': '#b8d7e2',
};
const folderColors = {
  'Creative & media': '#006989',
  'Business & community': '#b8cbbf',
  'Stores & brands': '#dace7d',
  'Web apps': '#9ec6d5',
};

function projectServices(project) {
  if (Array.isArray(project.services) && project.services.length) return { label: 'Services', items: project.services };
  const indexes = project.group === 'Web apps' ? [2, 3] : project.group === 'Stores & brands' ? [1, 3] : [0, 3];
  return { label: 'Related services', items: indexes.map((index) => serviceItems[index].title) };
}

function StageComposition({ project }) {
  return (
    <div className="work-stage-composition" style={{ '--work-field': colors[project.group] || '#d9ddd5' }}>
      <div className="work-stage-note"><span>{project.category}</span><p>{project.summary}</p></div>
      <div className="work-stage-print"><img src={project.image} alt="" decoding="async" /></div>
      <h3 className="work-stage-title">{project.title}</h3>
      <span className="work-stage-stamp">Made with intention.</span>
    </div>
  );
}

function FeaturedStage({ onProjectSelect }) {
  const featured = projects.filter((project) => project.featured);
  const [activeIndex, setActiveIndex] = useState(0);
  const [previousIndex, setPreviousIndex] = useState(null);
  const reduceMotion = useReducedMotion();
  const selectors = useRef([]);
  const stageId = useId();
  const active = featured[activeIndex];

  function select(index) {
    const next = (index + featured.length) % featured.length;
    if (next === activeIndex) return;
    setPreviousIndex(activeIndex);
    setActiveIndex(next);
  }

  function selectWithKeys(event, index) {
    let next;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % featured.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + featured.length) % featured.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = featured.length - 1;
    else return;
    event.preventDefault();
    select(next);
    selectors.current[next]?.focus();
  }

  return (
    <div className="work-featured">
      <div className="work-stage" id={`${stageId}-panel`} role="tabpanel" aria-labelledby={`${stageId}-tab-${activeIndex}`}>
        <div className="work-stage-layer" aria-hidden="true"><StageComposition project={featured[previousIndex ?? activeIndex]} /></div>
        <motion.div
          key={active.title}
          className="work-stage-layer work-stage-current"
          initial={{ clipPath: previousIndex === null || reduceMotion ? 'circle(150% at 72% 42%)' : 'circle(0% at 72% 42%)' }}
          animate={{ clipPath: 'circle(150% at 72% 42%)' }}
          transition={{ duration: reduceMotion ? 0 : 1.05, ease: [0.76, 0, 0.24, 1] }}
          onAnimationComplete={() => setPreviousIndex(null)}
        >
          <StageComposition project={active} />
        </motion.div>
        <div className="work-stage-toolbar">
          <button type="button" className="work-stage-open" onClick={() => onProjectSelect(active)}>Open project</button>
          <div className="work-stage-navigation" aria-label="Featured project controls">
            <button type="button" onClick={() => select(activeIndex - 1)}>Previous</button>
            <span className="work-stage-control-rule" aria-hidden="true" />
            <button type="button" onClick={() => select(activeIndex + 1)}>Next</button>
          </div>
        </div>
      </div>
      <div className="work-stage-picker container" role="tablist" aria-label="Choose a featured project">
        {featured.map((project, index) => (
          <button
            key={project.title}
            ref={(node) => { selectors.current[index] = node; }}
            type="button"
            role="tab"
            id={`${stageId}-tab-${index}`}
            aria-selected={index === activeIndex}
            aria-controls={`${stageId}-panel`}
            tabIndex={index === activeIndex ? 0 : -1}
            className={index === activeIndex ? 'work-stage-tab work-stage-tab-active' : 'work-stage-tab'}
            onClick={() => select(index)}
            onKeyDown={(event) => selectWithKeys(event, index)}
          >{project.title}</button>
        ))}
      </div>
      <p className="work-screen-reader" role="status" aria-live="polite">Selected project: {active.title}. {active.category}.</p>
    </div>
  );
}

function ProjectFolder({ group, onProjectSelect }) {
  const [isOpen, setOpen] = useState(false);
  const listId = useId();
  const items = projects.filter((project) => project.group === group);
  const previews = items.filter((project) => project.image).slice(0, 3);
  return (
    <article className={`work-folder${isOpen ? ' work-folder-open' : ''}`} style={{ '--work-folder-color': folderColors[group], '--work-folder-ink': group === 'Creative & media' ? '#fff' : '#121314' }}>
      <button className="work-folder-button" type="button" aria-expanded={isOpen} aria-controls={listId} onClick={() => setOpen((open) => !open)}>
        <span className="work-folder-back" aria-hidden="true" />
        <span className="work-folder-tab" aria-hidden="true" />
        <span className="work-folder-sheets" aria-hidden="true">
          {previews.map((project, index) => <span className="work-folder-sheet" key={project.title} style={{ '--work-sheet-angle': `${(index - (previews.length - 1) / 2) * 13}deg`, '--work-sheet-shift': `${(index - (previews.length - 1) / 2) * 23}px`, zIndex: index + 1 }}><img src={project.image} alt="" loading="lazy" decoding="async" /></span>)}
        </span>
        <span className="work-folder-front"><span className="work-folder-small">Arlotech project files</span><span className="work-folder-name">{group}</span><span className="work-folder-action">{isOpen ? 'Close folder' : 'Open folder'}</span></span>
      </button>
      <div className="work-folder-list" id={listId} hidden={!isOpen}>
        {items.map((project) => <button type="button" key={project.title} onClick={() => onProjectSelect(project)}>{project.image && <img src={project.image} alt="" loading="lazy" />}<span><strong>{project.title}</strong><small>{project.category}</small></span><span className="work-folder-view">View</span></button>)}
      </div>
    </article>
  );
}

function FolderCollection({ onProjectSelect, visibleGroups = groups, heading = true }) {
  return (
    <section className={`work-folders-section${heading ? '' : ' work-folders-inline'}`} aria-label="Project files">
      <div className="container">
        {heading && <div className="work-folder-heading" data-reveal><div><p className="section-kicker">The collection</p><h2>Open a<br /><em>project file.</em></h2></div><p>Different ideas. Different worlds.<br />Pull out a folder and take a look inside.</p></div>}
        <div className="work-folder-grid" data-reveal>{visibleGroups.map((group) => <ProjectFolder key={group} group={group} onProjectSelect={onProjectSelect} />)}</div>
        {heading && <div className="work-folder-footer"><span>A little curiosity goes a long way.</span><a className="work-underlined-link" href="/work">Explore all projects</a></div>}
      </div>
    </section>
  );
}

export function WorkSection({ onProjectSelect }) {
  return (
    <section className="work-section" id="work" aria-label="Selected work">
      <div className="work-intro container" data-reveal><p className="section-kicker">Selected work</p><h2>Worth a<br /><em>closer look.</em></h2><p className="work-intro-aside">Ideas made tangible.<br />Websites with a point of view.</p></div>
      <FeaturedStage onProjectSelect={onProjectSelect} />
      <FolderCollection onProjectSelect={onProjectSelect} />
    </section>
  );
}

function WorkArchive() {
  return (
    <section className="work-archive container" aria-labelledby="work-archive-heading" data-reveal>
      <div className="work-archive-intro">
        <p className="section-kicker">From the archive</p>
        <h2 id="work-archive-heading">Earlier work<br />and <em>product experiments.</em></h2>
        <a className="work-underlined-link" href="/contact">Ask about a project</a>
      </div>
      <ul className="work-archive-list">
        {archivedProjects.map((project) => (
          <li key={project.title}><h3>{project.title}</h3><span>{project.category}</span></li>
        ))}
      </ul>
    </section>
  );
}

export function WorkPage({ onProjectSelect }) {
  const [activeGroup, setActiveGroup] = useState('All work');
  const visible = activeGroup === 'All work' ? projects : projects.filter((project) => project.group === activeGroup);
  return (
    <section className="work-page work-page-compact" aria-label="Project portfolio">
      <header className="work-page-heading container" data-reveal><p className="section-kicker">The work</p><h1>Ideas with<br /><em>a place in the world.</em></h1><p>Websites and digital products I’ve made for businesses, creators and communities.</p></header>
      <div className="work-filter-row container" role="group" aria-label="Filter projects by type">
        {['All work', ...groups].map((group) => <button type="button" key={group} className={activeGroup === group ? 'work-filter work-filter-active' : 'work-filter'} aria-pressed={activeGroup === group} onClick={() => setActiveGroup(group)}>{group}</button>)}
      </div>
      <p className="work-screen-reader" role="status" aria-live="polite">{activeGroup === 'All work' ? 'Showing all projects' : `Showing ${activeGroup.toLowerCase()} projects`}</p>
      <div className="work-project-grid container">
        {visible.map((project) => (
          <article className="work-project-card" key={project.title} data-reveal>
            <button className="work-project-artwork" type="button" style={{ '--project-field': colors[project.group] }} onClick={() => onProjectSelect(project)} aria-label={`Open ${project.title}`}>
              {project.image
                ? <img src={project.image} alt={`${project.title} website preview`} loading="lazy" decoding="async" />
                : <span className="work-project-artwork-empty"><strong>{project.title}</strong><span>Preview unavailable</span></span>}
              <span className="work-project-open">View project</span>
            </button>
            <div className="work-project-copy">
              <p className="work-project-category">{project.category}</p>
              <h2><button type="button" onClick={() => onProjectSelect(project)}>{project.title}</button></h2>
              <p className="work-project-summary">{project.summary}</p>
              {project.availabilityNote && <p className="work-project-availability">{project.availabilityNote}</p>}
            </div>
          </article>
        ))}
      </div>
      <WorkArchive />
      <div className="work-page-contact container" data-reveal><h2>Yours could<br />be <em>next.</em></h2><a href="/contact" className="work-underlined-link">Let’s make something</a></div>
    </section>
  );
}

export function ProjectDialog({ project, onClose }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const callbackRef = useRef(onClose);
  const dialogId = useId();
  callbackRef.current = onClose;

  useEffect(() => {
    if (!project || !dialogRef.current) return undefined;

    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const hasNativeDialog = typeof dialog.showModal === 'function';
    document.body.style.overflow = 'hidden';

    if (!dialog.open) {
      if (hasNativeDialog) dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    closeRef.current?.focus({ preventScroll: true });

    // Native dialog supplies the focus trap. This is a fallback for older hosts.
    function handleFallbackKey(event) {
      if (hasNativeDialog) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        callbackRef.current();
      }
      if (event.key !== 'Tab') return;
      const focusable = [...dialog.querySelectorAll('button, a[href], [tabindex="0"]')];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    document.addEventListener('keydown', handleFallbackKey);
    return () => {
      document.removeEventListener('keydown', handleFallbackKey);
      document.body.style.overflow = previousOverflow;
      if (dialog.open && hasNativeDialog) dialog.close();
      else dialog.removeAttribute('open');
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [project]);

  if (!project) return null;
  const services = projectServices(project);

  return (
    <dialog
      ref={dialogRef}
      className="project-dialog"
      aria-modal="true"
      aria-labelledby={`${dialogId}-title`}
      aria-describedby={`${dialogId}-summary`}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="project-dialog-content">
        <div className="project-dialog-topbar">
          <span className="section-kicker">A closer look</span>
          <button ref={closeRef} className="project-close" type="button" onClick={onClose} aria-label="Close project details">
            <span>Close</span>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
          </button>
        </div>
        <header className="project-dialog-header">
          <p className="project-category">{project.category}</p>
          <h2 id={`${dialogId}-title`}>{project.title}</h2>
          <p className="project-dialog-summary" id={`${dialogId}-summary`}>{project.summary}</p>
        </header>

        {project.image && <figure className="project-dialog-image">
          <img src={project.image} alt={`${project.title} website`} decoding="async" />
        </figure>}

        {project.caseStudy && <section className="project-case-study" aria-label={`${project.title} case study`}>
          <p className="section-kicker">Case study</p>
          <div className="project-case-study-grid">
            <article><h3>Project focus</h3><p>{project.caseStudy.focus}</p></article>
            <article><h3>The experience</h3><p>{project.caseStudy.experience}</p></article>
            <article><h3>What it supports</h3><p>{project.caseStudy.outcome}</p></article>
          </div>
        </section>}

        {project.availabilityNote && <p className="project-availability-note">{project.availabilityNote}</p>}
        {project.previousTitle && <p className="project-previous-name">Previously listed as {project.previousTitle}.</p>}

        <div className="project-details-grid">
          <div className="project-detail-block">
            <h3>Project type</h3>
            <p>{project.category}</p>
            <span>{project.group}</span>
          </div>
          <div className="project-detail-block">
            <h3>{services.label}</h3>
            <ul className="project-services">
              {services.items.map((service) => <li key={typeof service === 'string' ? service : service.title}>{typeof service === 'string' ? service : service.title}</li>)}
            </ul>
          </div>
          {project.href && <div className="project-live-link">
            <a className="button" href={project.href} target="_blank" rel="noopener noreferrer">Visit live site</a>
            <span>Opens in a new tab</span>
          </div>}
        </div>
      </div>
    </dialog>
  );
}
