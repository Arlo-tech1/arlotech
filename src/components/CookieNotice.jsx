import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import './CookieNotice.css';

const PREFERENCE_KEY = 'arlotech:cookie-preference';
const PREFERENCE_VERSION = 1;

function hasSavedPreference() {
  if (typeof window === 'undefined') return false;
  try {
    const stored = JSON.parse(window.localStorage.getItem(PREFERENCE_KEY) || 'null');
    return stored?.version === PREFERENCE_VERSION && stored?.preference === 'essential-only';
  } catch {
    return false;
  }
}

export function CookieNotice({ path = typeof window === 'undefined' ? '/' : window.location.pathname } = {}) {
  const route = path.replace(/\/$/, '') || '/';
  const [mode, setMode] = useState(() => hasSavedPreference() ? null : 'notice');
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const bannerRef = useRef(null);
  const headingRef = useRef(null);
  const returnFocusRef = useRef(null);
  const previousRouteRef = useRef(route);
  const headingId = useId();
  const descriptionId = useId();
  const settings = mode === 'settings';
  const adminRoute = route === '/admin';
  // An initial privacy notice must not cover the administrator's save controls.
  // Explicitly opening Cookie settings still works on every route.
  const visible = Boolean(mode) && (!adminRoute || settings);

  useLayoutEffect(() => {
    if (previousRouteRef.current === route) return;
    previousRouteRef.current = route;
    returnFocusRef.current = null;
    // Settings belong to the page where they were explicitly opened. The
    // initial notice keeps its existing public-page/admin deferral behavior.
    setMode((current) => current === 'settings' ? null : current);
  }, [route]);

  useEffect(() => {
    let focusFrame;
    const openSettings = () => {
      returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setMode('settings');
      window.cancelAnimationFrame(focusFrame);
      focusFrame = window.requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
    };
    const syncPreference = (event) => {
      if (event.key !== null && event.key !== PREFERENCE_KEY) return;
      setMode((current) => current === 'settings' ? current : hasSavedPreference() ? null : 'notice');
    };
    window.addEventListener('arlotech:cookie-settings', openSettings);
    window.addEventListener('storage', syncPreference);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener('arlotech:cookie-settings', openSettings);
      window.removeEventListener('storage', syncPreference);
    };
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const banner = bannerRef.current;
    if (!visible || !banner) {
      root.style.setProperty('--arlotech-cookie-height', '0px');
      return undefined;
    }
    const measure = () => {
      const gap = Number.parseFloat(window.getComputedStyle(banner).bottom) || 16;
      root.style.setProperty('--arlotech-cookie-height', `${Math.ceil(banner.getBoundingClientRect().height + gap)}px`);
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(banner);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      root.style.setProperty('--arlotech-cookie-height', '0px');
    };
  }, [visible, mode]);

  function close() {
    setMode(null);
    const previousFocus = returnFocusRef.current;
    returnFocusRef.current = null;
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
  }

  function savePreference() {
    let remembered = false;
    try {
      window.localStorage.setItem(PREFERENCE_KEY, JSON.stringify({ version: PREFERENCE_VERSION, preference: 'essential-only' }));
      remembered = true;
    } catch {
      // The notice remains dismissible when browser storage is restricted.
    }
    setStorageUnavailable(!remembered);
    setAnnouncement(remembered ? 'Your essential-only storage preference has been saved.' : 'Preference applied for this visit. Your browser is not allowing it to be remembered.');
    close();
  }

  return <>
    <span className="arl-cookie__announcement" role="status" aria-live="polite">{announcement}</span>
    {visible && <section
      ref={bannerRef}
      className={`arl-cookie${settings ? ' arl-cookie--settings' : ''}`}
      aria-labelledby={headingId}
      aria-describedby={descriptionId}
      onKeyDown={(event) => {
        if (event.key === 'Escape') { event.stopPropagation(); close(); }
      }}
    >
      <button className="arl-cookie__close" type="button" aria-label={settings ? 'Close cookie settings' : 'Dismiss privacy notice'} onClick={close}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
      </button>
      <p className="arl-cookie__eyebrow"><span aria-hidden="true" /> YOUR PRIVACY</p>
      <h2 ref={headingRef} id={headingId} tabIndex={-1}>{settings ? 'Cookies & storage.' : 'Only the essentials.'}</h2>
      <p className="arl-cookie__description" id={descriptionId}>We use browser storage to remember this notice. There are no analytics or advertising trackers on this site.</p>
      {settings && <div className="arl-cookie__details">
        <div><strong>Essential storage</strong><span>Always active</span></div>
        <p>Remembers your preference in this browser. It does not track you across websites.</p>
        {storageUnavailable && <p className="arl-cookie__storage-note">Your browser is blocking storage, so this preference can only last for your current visit.</p>}
      </div>}
      <div className="arl-cookie__actions">
        <button className="arl-cookie__save" type="button" onClick={savePreference}>{settings ? 'Save preferences' : 'Continue with essentials'}<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 12 4 4L18 8" /></svg></button>
        <a className="arl-cookie__privacy" href="/privacy">Privacy policy <ArrowUpRight size={14} aria-hidden="true" /></a>
      </div>
    </section>}
  </>;
}

export default CookieNotice;
