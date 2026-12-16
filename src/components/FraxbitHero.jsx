import { useEffect, useRef, useState } from 'react';
import Threads from './Threads';
import { founderPortrait } from '../data/identity.js';
import './FraxbitHero.css';

const words = ['websites', 'stores', 'platforms', 'graphics'];

function Arrow() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

export default function FraxbitHero() {
  const sectionRef = useRef(null);
  const [activeWord, setActiveWord] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [smallScreen, setSmallScreen] = useState(() => window.matchMedia('(max-width: 700px)').matches);
  const motionStopped = paused || reduced;

  useEffect(() => {
    const media = window.matchMedia('(max-width: 700px)');
    const sync = () => setSmallScreen(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let interval;
    let inView = true;
    function sync() {
      clearInterval(interval);
      setReduced(media.matches);
      if (media.matches) { setActiveWord(0); return; }
      if (!paused && !document.hidden && inView) interval = setInterval(() => setActiveWord((value) => (value + 1) % words.length), 4200);
    }
    const observer = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); });
    if (sectionRef.current) observer.observe(sectionRef.current);
    document.addEventListener('visibilitychange', sync);
    media.addEventListener('change', sync);
    sync();
    return () => { clearInterval(interval); observer.disconnect(); document.removeEventListener('visibilitychange', sync); media.removeEventListener('change', sync); };
  }, [paused]);

  return (
    <section ref={sectionRef} className={`fbh-hero${motionStopped ? ' fbh-motion-paused' : ''}`} aria-labelledby="fbh-heading">
      <div className="fbh-scene" aria-hidden="true">
        <Threads
          className="fbh-threads"
          color="#d6edf4"
          accentColor="#006989"
          lineCount={smallScreen ? 40 : 64}
          thickness={0.65}
          softness={1.1}
          amplitude={1.55}
          distance={0.36}
          waves={1.05}
          speed={0.18}
          split={0.06}
          fray={0.56}
          angle={25}
          taper={0.78}
          brightness={1.25}
          fade={0.18}
          opacity={smallScreen ? 0.6 : 0.86}
          enableMouseInteraction={!smallScreen && !motionStopped}
          parting={0}
          paused={motionStopped}
        />
      </div>
      <div className="fbh-scene-shade" aria-hidden="true" />
      <div className="fbh-center">
        <h1 id="fbh-heading" aria-label="Custom websites, stores, platforms and graphics for your next chapter.">
          <span className="fbh-heading-line" aria-hidden="true">Custom <span className="fbh-word-space"><span className="fbh-changing-word" key={activeWord}>{words[activeWord]}</span></span></span>
          <span className="fbh-heading-line" aria-hidden="true">for your next chapter<span className="fbh-full-stop">.</span></span>
        </h1>
        <p className="fbh-description">Arlotech turns ambitious ideas into thoughtful websites, online stores and useful digital products. Designed and built around your brand, from the first conversation.</p>
        <div className="fbh-actions">
          <a className="fbh-cta fbh-cta-primary" href="#get-started">Start a project <span><Arrow /></span></a>
          <a className="fbh-cta fbh-cta-secondary" href="#featured-work">Explore the work <span><Arrow /></span></a>
        </div>
      </div>
      {!reduced && <button className="fbh-motion-control" type="button" onClick={() => setPaused(value => !value)} aria-pressed={paused} aria-label={paused ? 'Play hero animation' : 'Pause hero animation'}>
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">{paused ? <path d="m7 4 9 6-9 6V4Z" fill="currentColor" /> : <path d="M7 4v12M13 4v12" stroke="currentColor" strokeWidth="2" />}</svg>
        <span>{paused ? 'Play' : 'Pause'} motion</span>
      </button>}
      <div className="fbh-bottom">
        <dl className="fbh-stats">
          <div><dt>Projects delivered</dt><dd>20<span>+</span></dd></div>
          <div><dt>Countries reached</dt><dd>10<span>+</span></dd></div>
          <div><dt>Years in business</dt><dd>3<span>+</span></dd></div>
        </dl>
        <a className="fbh-scroll" href="#featured-work"><span>Scroll to explore</span><i aria-hidden="true" /></a>
        <a className="fbh-founder" href="/about" aria-label="Meet Christopher Segun, the designer and developer behind Arlotech">
          <span className="fbh-founder-photo"><img src={founderPortrait.src} alt="" width="44" height="44" decoding="async" /></span>
          <span className="fbh-founder-name"><strong>Christopher Segun</strong><span>Designer & developer</span></span>
          <Arrow />
        </a>
      </div>
    </section>
  );
}
