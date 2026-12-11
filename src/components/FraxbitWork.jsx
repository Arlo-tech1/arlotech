import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Pause, Play } from 'lucide-react';
import { projects } from '../content';
import './FraxbitWork.css';

const services = [
  { title: 'Web design', detail: 'Interfaces & visual direction', tags: ['Website design', 'UI / UX', 'Landing pages', 'Visual identity', 'Responsive design', 'Prototyping'] },
  { title: 'Development', detail: 'Websites, products & platforms', tags: ['React & Next.js', 'Custom websites', 'Web applications', 'Dashboards', 'API integrations', 'Learning platforms'] },
  { title: 'E-commerce', detail: 'A better way to browse & buy', tags: ['Shopify', 'Custom storefronts', 'Product pages', 'Store redesign', 'Shopping experiences'] },
  { title: 'SEO & support', detail: 'Performance & ongoing care', tags: ['Technical SEO', 'On-page SEO', 'Speed optimisation', 'Local SEO', 'Mobile performance', 'Website updates'] },
];

export function FullServices() {
  return <section className="fbw-services" aria-labelledby="fbw-services-heading">
    <div className="fbw-container">
      <div className="fbw-section-heading" data-reveal>
        <div><p className="fbw-kicker">What Arlotech does</p><h2 id="fbw-services-heading">Four disciplines.<br />Built around you<span>.</span></h2></div>
        <p>Thoughtful design, dependable development and a clear purpose. Every piece shaped around your business.</p>
      </div>
      <ol className="fbw-service-list">
        {services.map((service, index) => <li key={service.title}><a href="/services" className="fbw-service">
          <span className="fbw-service-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
          <span className="fbw-service-name"><strong>{service.title}</strong><span>{service.detail}</span></span>
          <span className="fbw-service-tags">{service.tags.map(tag => <span key={tag}>{tag}</span>)}</span>
          <span className="fbw-service-arrow"><ArrowUpRight size={22} aria-hidden="true" /></span>
        </a></li>)}
      </ol>
    </div>
  </section>;
}

const featured = ['H.O.F Studio', 'Recalro', 'SNUPIBG', 'Havenly Realtors'].map(title => projects.find(project => project.title === title)).filter(Boolean);

export function FullSelectedWork({ onProjectSelect }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const selectorRefs = useRef([]);
  const project = featured[activeIndex];

  function changeWithKeyboard(event, index) {
    let next = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % featured.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + featured.length) % featured.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = featured.length - 1;
    else return;
    event.preventDefault();
    setActiveIndex(next);
    selectorRefs.current[next]?.focus();
  }

  return <section className="fbw-featured" id="featured-work" aria-labelledby="fbw-work-heading">
    <div className="fbw-container">
      <div className="fbw-section-heading" data-reveal>
        <div><p className="fbw-kicker">The portfolio</p><h2 id="fbw-work-heading">Selected work<span>.</span></h2></div>
        <p>Distinctive websites. Useful digital products. Explore a few projects, then take a closer look.</p>
      </div>
      <div className="fbw-showcase" data-reveal>
        <div className="fbw-project-index">
          <p className="fbw-index-label">Choose a project</p>
          <div className="fbw-project-tabs" role="tablist" aria-label="Featured projects">
            {featured.map((item, index) => <button
              key={item.title}
              ref={node => { selectorRefs.current[index] = node; }}
              id={`fbw-project-tab-${index}`}
              className={`fbw-project-tab${activeIndex === index ? ' is-selected' : ''}`}
              type="button"
              role="tab"
              aria-selected={activeIndex === index}
              aria-controls="fbw-project-panel"
              tabIndex={activeIndex === index ? 0 : -1}
              onClick={() => setActiveIndex(index)}
              onKeyDown={event => changeWithKeyboard(event, index)}
            >
              <span className="fbw-tab-name">{item.title}</span>
              <span className="fbw-tab-category">{item.category}</span>
              <span className="fbw-tab-indicator" aria-hidden="true" />
            </button>)}
          </div>
          <a className="fbw-index-all" href="/work">View more projects <ArrowUpRight size={20} aria-hidden="true" /></a>
        </div>
        <div className="fbw-project-panel" id="fbw-project-panel" role="tabpanel" aria-labelledby={`fbw-project-tab-${activeIndex}`} tabIndex={0}>
          <div className="fbw-screen-heading">
            <span>{project.category}</span>
            <a href={project.href} target="_blank" rel="noopener noreferrer" aria-label={`Visit ${project.title} website`}>Visit live website</a>
          </div>
          <button key={project.title} type="button" className="fbw-project-screen" onClick={() => onProjectSelect(project)} aria-label={`View ${project.title} project`}>
            <img src={project.image} alt={`${project.title} website homepage`} loading="lazy" decoding="async" width="1348" height="928" />
            <span className="fbw-screen-action">Explore the project</span>
          </button>
          <div className="fbw-project-description">
            <div><h3>{project.title}</h3><p>{project.summary}</p></div>
            <button type="button" className="fbw-project-details" onClick={() => onProjectSelect(project)}>Project details</button>
          </div>
        </div>
      </div>
    </div>
  </section>;
}

const liveProjects = projects.filter(project => project.image);
const wallColumns = Array.from({ length: 3 }, (_, column) => liveProjects.filter((_, index) => index % 3 === column));
const archiveProjects = projects.filter(project => !project.image);

export function FullWorkWall({ onProjectSelect }) {
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [visible, setVisible] = useState(false);
  const section = useRef(null);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const preference = () => setReduced(media.matches);
    media.addEventListener('change', preference);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '100px' });
    if (section.current) observer.observe(section.current);
    return () => { media.removeEventListener('change', preference); observer.disconnect(); };
  }, []);
  return <section ref={section} className={`fbw-wall${paused || !visible ? ' fbw-wall-paused' : ''}${reduced ? ' fbw-wall-reduced' : ''}`} id="selected-work" aria-labelledby="fbw-wall-heading">
    <div className="fbw-wall-gallery" aria-label="Arlotech website previews">
      <div className="fbw-wall-perspective">
        {wallColumns.map((column, index) => <div key={index} className={`fbw-wall-column fbw-wall-column-${index + 1}`}>
          {[false, true].map(duplicate => <div className="fbw-wall-group" key={String(duplicate)} aria-hidden={duplicate || undefined}>{column.map(project => <div className="fbw-wall-tile" key={project.title}>
            <span className="fbw-wall-browser" aria-hidden="true"><i /><i /><i /></span><img src={project.image} alt={duplicate ? '' : `${project.title} website preview`} loading="lazy" decoding="async" width="640" height="440" /><span className="fbw-wall-title" aria-hidden="true">{project.title}</span>
          </div>)}</div>)}
        </div>)}
      </div>
    </div>
    <div className="fbw-wall-copy">
      <p className="fbw-kicker">The work</p>
      <h2 id="fbw-wall-heading">Different ideas.<br />Made to matter<span>.</span></h2>
      <p>Websites, stores and digital products. A collection of projects shaped around the people behind them.</p>
      <a className="fbw-pill fbw-pill-light" href="/work">View more projects <span><ArrowUpRight size={24} aria-hidden="true" /></span></a>
      {archiveProjects.map(project => <button type="button" key={project.title} className="fbw-archive" onClick={() => onProjectSelect(project)}>From the archive: {project.title} <ArrowUpRight size={15} aria-hidden="true" /></button>)}
    </div>
    {!reduced && <button type="button" className="fbw-wall-pause" onClick={() => setPaused(value => !value)} aria-pressed={paused} aria-label={paused ? 'Play portfolio wall animation' : 'Pause portfolio wall animation'}>{paused ? <Play size={17} aria-hidden="true" /> : <Pause size={17} aria-hidden="true" />}<span>{paused ? 'Play' : 'Pause'} motion</span></button>}
  </section>;
}
