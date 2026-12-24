/* ──────────────────────────────────────────────────────────────────────────
   SeabedAI shared runtime (prototype)

   Every page loads theme.js (head), then app.js and its own script. This file holds what the pages share.

   Angular mapping
     session          → SessionService (auth guard + current user)
     icon             → <app-icon name="…"> (Lucide)
     initMenu         → CDK Menu
     tooltips         → MatTooltip / CDK overlay (they flip the same way)
     toast            → ToastService + <app-toast-outlet>
     copy             → CDK Clipboard
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  const KEY = 'seabedai.session';

  /* ── Session (this browser tab): { user, demo: false } or { demo: true }.
     Kept in sessionStorage, and in window.name where storage is blocked, so signing in still reaches the next page. ── */
  const TAG = `${KEY}=`;
  const session = {
    get() {
      try { const v = JSON.parse(sessionStorage.getItem(KEY)); if (v) return v; } catch {}
      try { return window.name.startsWith(TAG) ? JSON.parse(window.name.slice(TAG.length)) : null; } catch { return null; }
    },
    set(value) {
      const v = JSON.stringify({ ...value, at: new Date().toISOString() });
      try { sessionStorage.setItem(KEY, v); } catch { window.name = TAG + v; }
    },
    clear() { try { sessionStorage.removeItem(KEY); } catch {} if (window.name.startsWith(TAG)) window.name = ''; },
  };

  // One message for the next page, such as "You’re signed out." on the login page
  const notice = {
    leave(text) { try { sessionStorage.setItem('seabedai.notice', text); } catch {} },
    take() { try { const t = sessionStorage.getItem('seabedai.notice'); sessionStorage.removeItem('seabedai.notice'); return t; } catch { return null; } },
  };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ── Icons: Lucide (lucide.dev, ISC License), 24px grid, 2px stroke ── */
  const ICON = {
    'settings-2': '<path d="M20 7h-9"/><path d="M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
    'ship': '<path d="M12 2v2"/><path d="M12 9.189V13"/><path d="M19 12V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6"/><path d="M19.38 19A11.6 11.6 0 0 0 21 13l-8.188-3.639a2 2 0 0 0-1.624 0L3 13.001a11.6 11.6 0 0 0 2.81 7.76"/><path d="M2 20c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
    'scan-search': '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/><path d="m16 16-1.9-1.9"/>',
    'waves': '<path d="M2 12q2.5 2 5 0t5 0 5 0 5 0"/><path d="M2 19q2.5 2 5 0t5 0 5 0 5 0"/><path d="M2 5q2.5 2 5 0t5 0 5 0 5 0"/>',
    'magnet': '<path d="m12 15 4 4"/><path d="M2.352 10.648a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l6.029-6.029a1 1 0 1 1 3 3l-6.029 6.029a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l6.365-6.367A1 1 0 0 0 8.716 4.282z"/><path d="m5 8 4 4"/>',
    'compass': '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/>',
    'chart-column': '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    'workflow': '<rect width="8" height="8" x="3" y="3" rx="2"/><path d="M7 11v4a2 2 0 0 0 2 2h4"/><rect width="8" height="8" x="13" y="13" rx="2"/>',
    'activity': '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
    'layers': '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>',
    'maximize-2': '<path d="M15 3h6v6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/><path d="M9 21H3v-6"/>',
    'minimize-2': '<path d="m14 10 7-7"/><path d="M20 10h-6V4"/><path d="m3 21 7-7"/><path d="M4 14h6v6"/>',
    'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    'plus': '<path d="M5 12h14"/><path d="M12 5v14"/>',
    'minus': '<path d="M5 12h14"/>',
    'scan': '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>',
    'locate-fixed': '<line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',
    'lock': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    'lock-open': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
    'layout-grid': '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'check': '<path d="M20 6 9 17l-5-5"/>',
    'rotate-ccw': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    'maximize': '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
    'eye': '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.8 10.8 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
    'log-out': '<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>',
    'play': '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
    'circle-alert': '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
    'triangle-alert': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    'circle-check': '<circle cx="12" cy="12" r="10"/><path d="m16 9-5.5 5.5L8 12"/>',
    'map-pin-plus': '<path d="M19.914 11.105A7 7 0 0 0 20 10a8 8 0 0 0-16 0c0 4.993 5.539 10.193 7.399 11.799a1 1 0 0 0 1.202 0 32 32 0 0 0 .824-.738"/><circle cx="12" cy="10" r="3"/><path d="M16 18h6"/><path d="M19 15v6"/>',
    'map-pinned': '<path d="M18 8c0 3.613-3.869 7.429-5.393 8.795a1 1 0 0 1-1.214 0C9.87 15.429 6 11.613 6 8a6 6 0 0 1 12 0"/><path d="M4.474 15h-.197a1 1 0 0 0-.969.753l-1.097 4.35a1.5 1.5 0 0 0 1.444 1.898L20.344 22a1.5 1.5 0 0 0 1.446-1.897l-1.098-4.35a1 1 0 0 0-.969-.753h-.197"/><circle cx="12" cy="8" r="2"/>',
    'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    'crosshair': '<circle cx="12" cy="12" r="10"/><line x1="22" x2="18" y1="12" y2="12"/><line x1="6" x2="2" y1="12" y2="12"/><line x1="12" x2="12" y1="6" y2="2"/><line x1="12" x2="12" y1="22" y2="18"/>',
    'database': '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
    'image': '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
    'sparkles': '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/><path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/>',
    'map': '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
    'radio-tower': '<path d="M4.9 16.1C1 12.2 1 5.8 4.9 1.9"/><path d="M7.8 4.7a6.14 6.14 0 0 0-.8 7.5"/><circle cx="12" cy="9" r="2"/><path d="M16.2 4.8c2 2 2.26 5.11.8 7.47"/><path d="M19.1 1.9a9.96 9.96 0 0 1 0 14.1"/><path d="M9.5 18h5"/><path d="m8 22 4-11 4 11"/>',
    'map-pin': '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    'chart-spline': '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M7 16c.5-2 1.5-7 4-7 2 0 2 3 4 3 2.5 0 4.5-5 5-7"/>',
  };
  const icon = (name, cls = 'size-4', width = 2) => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name] || ''}</svg>`;

  /* ── Menus (menu button pattern, as on AIROV and Smart GeoRisk) ───────────
     [data-menu] holds [data-menu-trigger] and [data-menu-panel]. Click or Enter / Space / ↓ opens it.
     ↑ ↓ Home End move between items, Esc, Tab or a click outside closes it. */
  // hover: it also opens when a mouse points at the button, and closes when the mouse leaves both. A click or a key keeps it open. Touch taps, as before.
  function initMenu(root, { onOpen, hover = false } = {}) {
    let peek = false, timer = 0;   // peek: open only because the mouse is there
    const trigger = root.querySelector('[data-menu-trigger]'), panel = root.querySelector('[data-menu-panel]');
    const items = () => [...panel.querySelectorAll('[role^="menuitem"]:not([disabled])')];
    const open = (where) => { clearTimeout(timer); peek = false; onOpen?.(); panel.hidden = false; trigger.setAttribute('aria-expanded', 'true'); if (where === 'first') items()[0]?.focus(); if (where === 'last') items().at(-1)?.focus(); };
    const close = ({ restoreFocus = false } = {}) => { clearTimeout(timer); peek = false; if (panel.hidden) return; panel.hidden = true; trigger.setAttribute('aria-expanded', 'false'); if (restoreFocus) trigger.focus(); };
    trigger.addEventListener('click', (e) => { if (panel.hidden || (peek && e.detail === 0)) open(e.detail === 0 ? 'first' : null); else if (peek) peek = false; else close(); });
    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); open('first'); }
      if (e.key === 'ArrowUp') { e.preventDefault(); open('last'); }
      if (e.key === 'Escape' && !panel.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
    });
    panel.addEventListener('keydown', (e) => {
      peek = false;
      const list = items(), i = list.indexOf(document.activeElement), to = { ArrowDown: (i + 1) % list.length, ArrowUp: i <= 0 ? list.length - 1 : i - 1, Home: 0, End: list.length - 1 }[e.key];
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close({ restoreFocus: true }); } else if (e.key === 'Tab') close(); else if (to !== undefined) { e.preventDefault(); list[to]?.focus(); }
    });
    document.addEventListener('pointerdown', (e) => { if (!root.contains(e.target)) close(); });
    root.addEventListener('focusout', (e) => { if (e.relatedTarget && !root.contains(e.relatedTarget)) close(); });
    if (hover) {
      const enter = (e) => {
        if (e.pointerType !== 'mouse' || e.buttons) return;   // not while a card is being dragged past
        clearTimeout(timer);
        if (panel.hidden && !document.querySelector('[data-menu-panel]:not([hidden])')) timer = setTimeout(() => { open(); peek = true; }, 80);
      };
      const leave = () => { clearTimeout(timer); if (peek) timer = setTimeout(close, 220); };   // time to cross the gap to the menu
      for (const el of [trigger, panel]) { el.addEventListener('pointerenter', enter); el.addEventListener('pointerleave', leave); }
      document.addEventListener('keydown', (e) => { if (peek && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }, true);
    }
    return { open, close };
  }

  /* ── Tooltips ────────────────────────────────────────────────────────────
     The tips are AIROV's: CSS only, text in data-tip, shown on hover and keyboard focus, placed by data-tip-up,
     -left, -right, -center, -start. This only moves a tip that would be cut off: just before it shows, its box is
     worked out for the side the markup asks for, and if that crosses the window or a scrolling or clipping parent
     (a table, a rounded panel), the first side that fits is used. Angular: MatTooltip / CDK overlay flip the same way. */
  const TIP_ATTRS = ['data-tip-up', 'data-tip-left', 'data-tip-right', 'data-tip-center', 'data-tip-start'];
  const tipRuler = Object.assign(document.createElement('span'), { className: 'pointer-events-none fixed -top-96 left-0 px-2 py-1 font-sans text-xs font-medium whitespace-nowrap opacity-0' });
  tipRuler.setAttribute('aria-hidden', 'true');
  function clipBox(el) {
    let box = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const r = p.getBoundingClientRect();
        box = { left: Math.max(box.left, r.left), top: Math.max(box.top, r.top), right: Math.min(box.right, r.right), bottom: Math.min(box.bottom, r.bottom) };
      }
    }
    return box;
  }
  function placeTip(el) {
    if (!el.dataset.tipPref) el.dataset.tipPref = TIP_ATTRS.filter((a) => el.hasAttribute(a)).join(' ') || 'below';
    if (!tipRuler.isConnected) document.body.append(tipRuler);
    tipRuler.textContent = el.dataset.tip;
    const w = tipRuler.offsetWidth, h = tipRuler.offsetHeight;
    const r = el.getBoundingClientRect(), clip = clipBox(el), gap = 6;
    const pref = el.dataset.tipPref.split(' ');
    const sideOf = (list) => (list.includes('data-tip-left') ? 'left' : list.includes('data-tip-right') ? 'right' : list.includes('data-tip-up') ? 'up' : 'below');
    const alignOf = (list) => (list.includes('data-tip-center') ? 'center' : list.includes('data-tip-start') ? 'start' : 'end');
    const box = (side, align) => {
      if (side === 'left' || side === 'right') {
        const left = side === 'left' ? r.left - 8 - w : r.right + 8, top = r.top + r.height / 2 - h / 2;
        return { left, right: left + w, top, bottom: top + h };
      }
      const top = side === 'up' ? r.top - gap - h : r.bottom + gap;
      const left = align === 'center' ? r.left + r.width / 2 - w / 2 : align === 'start' ? r.left : r.right - w;
      return { left, right: left + w, top, bottom: top + h };
    };
    const fits = (b) => b.left >= clip.left && b.right <= clip.right && b.top >= clip.top && b.bottom <= clip.bottom;
    const sides = [sideOf(pref), 'below', 'up', 'left', 'right'];
    const aligns = [alignOf(pref), 'end', 'center', 'start'];
    let pick = null;
    for (const side of sides) {
      for (const align of side === 'left' || side === 'right' ? ['end'] : aligns) if (fits(box(side, align))) { pick = [side, align]; break; }
      if (pick) break;
    }
    const [side, align] = pick || [sideOf(pref), alignOf(pref)];
    TIP_ATTRS.forEach((a) => el.removeAttribute(a));
    if (side !== 'below') el.setAttribute(`data-tip-${side}`, '');
    if (side === 'below' || side === 'up') { if (align === 'center') el.setAttribute('data-tip-center', ''); if (align === 'start') el.setAttribute('data-tip-start', ''); }
  }
  const onTip = (e) => { const el = e.target.closest?.('[data-tip]'); if (el) placeTip(el); };
  document.addEventListener('pointerover', onTip);
  document.addEventListener('focusin', (e) => { const host = e.target.closest?.('[data-tip]') || e.target.querySelector?.(':scope > [data-tip]'); if (host) placeTip(host); });

  /* ── Toasts ──────────────────────────────────────────────────────────── */
  const TOAST_TONE = { info: 'text-info', success: 'text-ok', alert: 'text-alert' };
  const TOAST_ICON = {
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    success: '<path d="M20 6 9 17l-5-5"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  };
  function toast(message, { tone = 'info', duration = 3600 } = {}) {
    let outlet = document.querySelector('[data-toast-outlet]');
    if (!outlet) {
      outlet = document.createElement('div');
      outlet.dataset.toastOutlet = '';
      outlet.setAttribute('role', 'status');
      outlet.setAttribute('aria-live', 'polite');
      outlet.className = 'pointer-events-none fixed inset-x-4 bottom-6 z-[100] flex flex-col items-center gap-2';
      document.body.append(outlet);
    }
    const item = document.createElement('div');
    item.className = 'flex max-w-md translate-y-2 items-start gap-3 rounded-xl border border-ice/10 bg-hull/95 px-4 py-3 text-sm text-ice opacity-0 shadow-2xl shadow-shade/40 backdrop-blur transition duration-300';
    item.innerHTML = `<svg class="mt-px size-4 shrink-0 ${TOAST_TONE[tone]}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TOAST_ICON[tone]}</svg><span>${esc(message)}</span>`;
    while (outlet.children.length) outlet.firstChild.remove();   // one at a time: the newest says what matters
    outlet.append(item);
    requestAnimationFrame(() => item.classList.remove('opacity-0', 'translate-y-2'));
    setTimeout(() => { item.classList.add('opacity-0', 'translate-y-2'); setTimeout(() => item.remove(), 320); }, duration);
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const area = Object.assign(document.createElement('textarea'), { value: text });
      area.style.position = 'fixed'; area.style.opacity = '0';
      document.body.append(area); area.select();
      try { document.execCommand('copy'); } catch {}
      area.remove();
    }
    toast('Copied');
  }

  window.SeabedAI = { ...(window.SeabedAI || {}), session, notice, esc, icon, initMenu, toast, copy };
})();
