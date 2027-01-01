'use client';

/* GLOBAL PAGE LOADER (29-12-2026)
   One circle spinner for the whole project, mounted once in app/layout.js.
   - Spinner           : also used by app/loading.js while a route loads.
   - Link click        : shows the circle from the click until the new page opens.
   - Slow API requests : shows the circle when an /api/ call takes longer than
                         SHOW_DELAY ms (quick calls never flash it). That overlay
                         does not block clicks or typing.
   No page file is changed. To stop the circle for an API, add a part of its URL
   to EXCLUDE_API; to stop it on a page, add the page path to EXCLUDE_PAGES.

   Stuck circle? In the browser console run  __pageLoader.pending()  to see
   which API request is still open. */

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

const SHOW_DELAY = 400; // ms an API call must still be running before the circle shows
const MAX_API_WAIT = 8000; // a request stops holding the circle after this
const NAV_TIMEOUT = 8000; // never keep the navigation circle longer than this

/* Background / as-you-type calls: never show the circle for these. */
const EXCLUDE_API = [
  'search',
  'suggest',
  'autocomplete',
  'lookup',
  '/api/notifications',
  '/api/user-activity',
  '/api/website-analytics',
  '/api/v1/admin/ecommerce-filters',
  'chatbot',
  'chat-bot',
  'assistant',
  'ai-assistant',
  'realtime',
  'heartbeat',
  'ping',
];

/* Pages where API calls must not show the circle (barcode scanning on POS). */
const EXCLUDE_PAGES = ['/admin/pos', '/admin/transaction/sell/pos'];

export function Spinner({ passThrough = false }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={
        'fixed inset-0 z-[9999] flex items-center justify-center bg-white/40 print:hidden ' +
        (passThrough ? 'pointer-events-none' : '')
      }
    >
      <div className="h-24 w-24 animate-spin rounded-full border-[7px] border-brand/20 border-t-brand" />
    </div>
  );
}

/* ---- fetch watcher: installed once per browser tab (safe with React strict mode) ---- */
const pending = new Map(); // id -> { url, started }
const listeners = new Set();
let installed = false;
let nextId = 1;

function notify() {
  const busy = pending.size > 0;
  listeners.forEach((fn) => fn(busy));
}

function apiUrlOf(input) {
  try {
    const raw = typeof input === 'string' ? input : input?.url || String(input || '');
    const u = new URL(raw, window.location.href);
    if (u.origin !== window.location.origin) return null;
    if (!u.pathname.startsWith('/api/')) return null;
    return u.pathname + u.search;
  } catch {
    return null;
  }
}

function installFetchWatcher() {
  if (installed || typeof window === 'undefined' || !window.fetch) return;
  installed = true;
  const original = window.fetch;

  window.fetch = function pageLoaderFetch(input, init) {
    const url = apiUrlOf(input);
    const page = window.location.pathname;
    const skip =
      !url ||
      EXCLUDE_PAGES.some((p) => page === p || page.startsWith(p + '/')) ||
      EXCLUDE_API.some((x) => url.toLowerCase().includes(x));
    if (skip) return original.apply(this, arguments);

    const id = nextId++;
    pending.set(id, { url, started: Date.now() });
    notify();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(cap);
      pending.delete(id);
      notify();
    };
    const cap = setTimeout(finish, MAX_API_WAIT);

    try {
      return Promise.resolve(original.apply(this, arguments)).finally(finish);
    } catch (err) {
      finish();
      throw err;
    }
  };

  window.__pageLoader = {
    pending: () =>
      [...pending.values()].map((p) => ({ url: p.url, seconds: Math.round((Date.now() - p.started) / 1000) })),
  };
}

export default function PageLoader() {
  const pathname = usePathname();
  const [navLoading, setNavLoading] = useState(false);
  // const [apiLoading, setApiLoading] = useState(false); // API circle off (01-01-2027)
  const navTimer = useRef(null);

  /* New page opened: hide the navigation circle. */
  useEffect(() => {
    setNavLoading(false);
    if (navTimer.current) clearTimeout(navTimer.current);
  }, [pathname]);

  /* Link clicks. */
  useEffect(() => {
    function onClick(e) {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const a = e.target?.closest?.('a[href]');
      if (!a) return;
      if (a.target && a.target !== '_self') return;
      if (a.hasAttribute('download')) return;
      const href = a.getAttribute('href') || '';
      if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href)) return;
      let url;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return;
      setNavLoading(true);
      if (navTimer.current) clearTimeout(navTimer.current);
      navTimer.current = setTimeout(() => setNavLoading(false), NAV_TIMEOUT);
    }
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      if (navTimer.current) clearTimeout(navTimer.current);
    };
  }, []);

  /* PAGE-LOAD ONLY (01-01-2027): the circle no longer waits on API responses -
     it shows once while a page opens (link click above + app/loading.js).
     The API watcher below is switched off; uncomment to bring it back. */
  // /* Slow /api/ requests: show only if still busy after SHOW_DELAY. */
  // useEffect(() => {
  //   installFetchWatcher();
  //   let showTimer = null;
  //   const onBusy = (busy) => {
  //     if (busy) {
  //       if (!showTimer) {
  //         showTimer = setTimeout(() => {
  //           showTimer = null;
  //           setApiLoading(pending.size > 0);
  //         }, SHOW_DELAY);
  //       }
  //     } else {
  //       if (showTimer) clearTimeout(showTimer);
  //       showTimer = null;
  //       setApiLoading(false);
  //     }
  //   };
  //   listeners.add(onBusy);
  //   return () => {
  //     listeners.delete(onBusy);
  //     if (showTimer) clearTimeout(showTimer);
  //   };
  // }, []);

  if (navLoading) return <Spinner />;
  // if (apiLoading) return <Spinner passThrough />; // API circle off (01-01-2027)
  return null;
}
