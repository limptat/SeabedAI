/* ──────────────────────────────────────────────────────────────────────────
   SeabedAI shared runtime (prototype)

   Every page loads theme.js (head), then app.js and its own script. The prototype has the login page
   only so far; this file holds what the login page needs and what every later page will share.

   Angular mapping
     session          → SessionService (auth guard + current user)
     ROLES            → the Role type and its labels
     tooltips         → MatTooltip / CDK overlay (they flip the same way)
     toast            → ToastService + <app-toast-outlet>
     copy             → CDK Clipboard
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  const KEY = 'seabedai.session';

  /* ── Roles: four seats, one for each of SeabedAI's working modules (Geophysics, Hydrography, Positioning, DataHub),
     from the ASH product portfolio. To confirm against SeabedAI's role guides. ── */
  const ROLES = {
    geophysicist: { label: 'Geophysicist', does: 'Reviews side-scan and sub-bottom picks, and approves each one with its evidence.' },
    hydrographer: { label: 'Hydrographic surveyor', does: 'Checks bathymetry and seabed mapping, line by line.' },
    positioning: { label: 'Positioning surveyor', does: 'QCs GNSS and INS positioning, and fixes asset positions.' },
    'data-manager': { label: 'Data manager', does: 'Brings in survey data, and keeps its metadata and provenance.' },
  };
  const ROLE_LABEL = Object.fromEntries(Object.entries(ROLES).map(([k, v]) => [k, v.label]));

  /* ── Session (this browser tab): { user, demo: false } or { role, demo: true } ── */
  const session = {
    get() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } },
    set(value) { try { sessionStorage.setItem(KEY, JSON.stringify({ ...value, at: new Date().toISOString() })); } catch {} },
    clear() { try { sessionStorage.removeItem(KEY); } catch {} },
  };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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

  window.SeabedAI = { ...(window.SeabedAI || {}), ROLES, ROLE_LABEL, session, esc, toast, copy };
})();
