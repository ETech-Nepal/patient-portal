// Small pieces shared by the login and record screens (same as the staff PRS UI).
import { useLayoutEffect, useRef } from 'react';

const ICONS = {
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 8a8 8 0 0 1 16 0',
  cal: 'M4 7h16v13H4zM4 11h16M8 4v4m8-4v4',
  pin: 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z',
  mail: 'M3 6h18v12H3zm0 0 9 7 9-7',
  building: 'M5 21V5l7-2v18M12 8h7v13M8 9h1m-1 4h1m-1 4h1m6-5h1m-1 4h1M3 21h18',
  chevron: 'm6 9 6 6 6-6',
  pulse: 'M3 12h4l3-8 4 16 3-8h4',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5',
  out: 'M15 4h4v16h-4M10 8l-4 4 4 4m-4-4h10',
  report: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9',
  document: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6m-6 4h6',
};

export function Icon({ name, size = 18, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
  );
}

export function Brand({ label }) {
  return (
    <div className="prs-brand">
      <span className="prs-mark" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 14 14"><path d="M7 1.5v11M1.5 7h11" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
      </span>
      <span className="prs-label">{label}</span>
    </div>
  );
}

// Sliding highlight behind the active button of a segmented control / tab row.
// The button marked data-on="true" is measured; CSS moves a ::before to it.
export function useIndicator(active) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const place = () => {
      const b = el.querySelector('[data-on="true"]');
      if (!b) return;
      el.style.setProperty('--ix', `${b.offsetLeft}px`);
      el.style.setProperty('--iw', `${b.offsetWidth}px`);
    };
    place();
    const raf = requestAnimationFrame(() => { el.dataset.ready = '1'; });
    const ro = new ResizeObserver(place);
    ro.observe(el);
    [...el.children].forEach((c) => ro.observe(c));
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [active]);
  return ref;
}
