import { useLayoutEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import './SmoothScroll.css';

// Verified against the official README and installed lenis@1.3.30 source:
// https://github.com/darkroomengineering/lenis
// Touch, form fields and nested scrollers keep their native behavior.
const nativeFields = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [data-lenis-prevent]';

function hasScrollLock() {
  const rootStyle = getComputedStyle(document.documentElement);
  const bodyStyle = getComputedStyle(document.body);
  if (/^(hidden|clip)$/.test(rootStyle.overflowY) || /^(hidden|clip)$/.test(bodyStyle.overflowY) || bodyStyle.position === 'fixed') return true;
  return [...document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]')]
    .some(element => !element.hidden && element.getAttribute('aria-hidden') !== 'true'
      && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden');
}

function focusMain() {
  document.getElementById('main')?.focus({ preventScroll: true });
}

export default function SmoothScroll({ path = '/', children = null }) {
  const lenisRef = useRef(null);
  const [pastTop, setPastTop] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const isAdmin = path === '/admin' || path.startsWith('/admin/');

  useLayoutEffect(() => {
    if (isAdmin) return undefined;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let disposed = false;
    let visibilityFrame = 0;

    function removeInstance() {
      const instance = lenisRef.current;
      if (!instance) return;
      lenisRef.current = null;
      instance.reset();
      instance.destroy();
    }

    function sync() {
      if (disposed) return;
      const locked = hasScrollLock() || document.hidden;
      setSuspended(locked);
      if (locked || reducedMotion.matches) {
        // Destroying while a modal owns scrolling also removes Lenis's event
        // interception. The modal and its nested content stay fully native.
        removeInstance();
        return;
      }
      if (!lenisRef.current) {
        lenisRef.current = new Lenis({
          autoRaf: true,
          autoResize: true,
          smoothWheel: true,
          lerp: 0.12,
          wheelMultiplier: 1,
          syncTouch: false,
          anchors: true,
          allowNestedScroll: true,
          respectReducedMotion: true,
          stopInertiaOnNavigate: true,
          prevent: node => node instanceof HTMLElement && node.matches(nativeFields),
          virtualScroll: ({ event }) => !event.ctrlKey && !event.shiftKey,
        });
      }
    }

    function readPosition() {
      visibilityFrame = 0;
      if (!disposed) setPastTop(window.scrollY > 500);
    }

    function queuePosition() {
      if (!visibilityFrame) visibilityFrame = requestAnimationFrame(readPosition);
    }

    function resetInertia() {
      lenisRef.current?.reset();
    }

    function restorePage() {
      sync();
      lenisRef.current?.resize();
      resetInertia();
      readPosition();
    }

    // The navbar and project dialog already lock body overflow. Watch only the
    // root styles, not animated descendant styles, to avoid per-frame DOM work.
    const locks = new MutationObserver(sync);
    locks.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
    locks.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
    const modals = new MutationObserver(sync);
    modals.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'aria-modal', 'aria-hidden'] });

    reducedMotion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('scroll', queuePosition, { passive: true });
    window.addEventListener('arlotech:before-navigate', resetInertia);
    window.addEventListener('popstate', resetInertia, true);
    window.addEventListener('pageshow', restorePage);
    sync();
    readPosition();

    return () => {
      disposed = true;
      cancelAnimationFrame(visibilityFrame);
      locks.disconnect();
      modals.disconnect();
      reducedMotion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('scroll', queuePosition);
      window.removeEventListener('arlotech:before-navigate', resetInertia);
      window.removeEventListener('popstate', resetInertia, true);
      window.removeEventListener('pageshow', restorePage);
      removeInstance();
    };
    // A new route gets an instance synced to the router's actual native position.
    // Do not impose another scroll-to-zero: that would break Back restoration.
  }, [path, isAdmin]);

  function backToTop() {
    if (hasScrollLock()) return;
    const immediate = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate, onComplete: focusMain });
    } else {
      window.scrollTo({ top: 0, behavior: immediate ? 'instant' : 'smooth' });
      focusMain();
    }
  }

  return <>
    {children}
    {!isAdmin && pastTop && !suspended && <button type="button" className="arlotech-back-to-top" onClick={backToTop} aria-label="Back to top" title="Back to top">
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>}
  </>;
}
