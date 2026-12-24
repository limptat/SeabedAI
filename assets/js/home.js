/* ──────────────────────────────────────────────────────────────────────────
   Dashboard (prototype): what the cards show, and the flow between them

     no project  →  choose or create a project  →  run a process  →  its log fills, and its layer lands on the cards

   Signing in opens the board with no project, as a first visit does. The demo opens the sample project, already under way.

   Angular mapping
     DashboardPage            the board and the store below as signals
     <app-card>               shell(): header, body, resize corner
     <app-vessel-card>, <app-mosaic-card>, <app-profile-card>, <app-magnetometer-card>, <app-positioning-card>,
     <app-progress-card>, <app-processes-card>, <app-log-card>, <app-layers-card>
     ProjectService, ProcessService, TelemetryService, LayoutService (the layout is kept per person)
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  const S = window.SeabedAI;
  const { session, notice, icon, esc, initMenu, toast, colorMode, Board, Chart, link, SURVEYS, WORKFLOWS, TOTALS, echogram, SONAR, PROFILE } = S;
  const { toXY, toLL, noise, clamp, depthAt, ink, reduced } = S.geoTools;

  // Not signed in: back to the login page
  const me = session.get();
  const leave = () => location.replace(colorMode.carry('login.html'));
  if (!me) { leave(); return; }
  addEventListener('pageshow', (e) => { if (e.persisted && !session.get()) leave(); });   // Back, after signing out: the browser may have kept the page

  const $ = (sel, root = document) => root.querySelector(sel);
  const num = (v) => v.toLocaleString('en-GB');
  // The layout is kept on the device; the demo keeps it for the tab only
  const area = me.demo ? 'sessionStorage' : 'localStorage';
  const store = { get(k) { try { return JSON.parse(window[area].getItem(k)); } catch { return null; } }, set(k, v) { try { window[area].setItem(k, JSON.stringify(v)); } catch {} } };
  const LAYOUT_KEY = 'seabedai.dashboard';

  /* ══ Store ═══════════════════════════════════════════════════════════════ */
  const ORDER = ['sss', 'sbp', 'mag', 'pos'];                       // the order the processes are listed in
  let entryId = 0;
  const run = (kind, p = 0, state = 'running') => ({ kind, p, state, entries: [], next: 0 });
  function project({ id, name, survey, sample = false, live = false, blank = false, runs = [] }) { return { id, name, survey, sample, live, blank, runs, age: 0 }; }

  function pushEntries(prj, r, when = () => Date.now()) {
    const script = WORKFLOWS[r.kind].log(SURVEYS[prj.survey]);
    while (r.next < script.length && script[r.next][0] <= r.p + 1e-6) { const [at, type, text, place] = script[r.next++]; r.entries.push({ id: ++entryId, kind: r.kind, type, text: text.replace(/(\d) (?=(m|nT|s|h|Coda|XTF|Maggy)\b)/g, '$1\u00a0'), place, time: when(at) }); }
  }
  const sample = project({ id: 'sandakan', name: 'Sandakan Harbour', survey: 'a', sample: true, live: true });
  [['pos', 1, 58, 5], ['sss', 1, 47, 17], ['mag', 1, 26, 9], ['sbp', 0.77, 14, 18]].forEach(([kind, p, ago, took]) => {
    const r = run(kind, p, p === 1 ? 'done' : 'running'); pushEntries(sample, r, (at) => Date.now() - (ago - at * took) * 6e4); r.slow = 9; sample.runs.push(r);
  });

  // A project with no survey files: pick it to see every card in its empty state
  const blank = project({ id: 'empty', name: 'Empty State', survey: 'b', blank: true });

  const db = { projects: [sample, blank], current: me.demo ? 'sandakan' : null, scope: me.demo ? 'project' : 'all', off: new Set(), opacity: 85, minConf: 30, logRun: 'all', logType: 'all', follow: true, line: 1, sbpView: 'profile' };
  const picked = () => db.projects.find((p) => p.id === db.current) || null;            // the project named in the bar
  const cur = () => { const p = picked(); return p?.blank ? null : p; };                // the project the cards draw: none while it has no files
  const howFar = (prj, r) => { const n = TOTALS(SURVEYS[prj.survey])[r.kind]; return r.kind === 'pos' ? `${Math.floor(r.p * 100)}%` : `${Math.floor(r.p * n)} of ${n} lines`; };   // the same words in the bar and on the progress card
  const runOf = (prj, kind) => prj?.runs.find((r) => r.kind === kind);
  const has = (prj, kind) => { const r = runOf(prj, kind); return !!r && (r.state === 'done' || (kind === 'sbp' && r.p > 0.08)); };

  // The layers a card can draw. Released mosaics are there for everyone under "All released"; the rest stays with its project.
  const PUBLISHED = { id: 'pub-sss', kind: 'sss', survey: 'a', name: 'Subsea survey', from: 'Sandakan Harbour', released: true, when: '22 Dec 14:14' };
  function layers(kind) {
    const prj = cur(), out = [];
    if (prj && has(prj, kind)) out.push(prj.sample && kind === 'sss' ? { ...PUBLISHED, own: true } : { id: `${prj.id}-${kind}`, kind, survey: prj.survey, name: WORKFLOWS[kind].name, from: prj.name, own: true });
    if (kind === 'sss' && db.scope === 'all' && !prj?.sample) out.push(PUBLISHED);
    return out;
  }
  const visible = (kind) => layers(kind).filter((l) => !db.off.has(l.id));

  /* ══ Cards ═══════════════════════════════════════════════════════════════ */
  const CARDS = {
    vessel: { title: 'Vessel position', icon: 'ship', min: [5, 4], want: [6, 7], tall: 380 },
    sss: { title: 'Side-scan mosaic', tag: 'XTF', icon: 'scan-search', min: [5, 4], want: [7, 7], tall: 400 },
    sbp: { title: 'Sub-bottom profiler', tag: 'Coda', icon: 'chart-spline', min: [5, 4], want: [6, 7], tall: 360 },
    mag: { title: 'Magnetometer', tag: 'Maggy', icon: 'magnet', min: [5, 4], want: [6, 5], tall: 360 },
    pos: { title: 'Positioning quality', icon: 'compass', min: [4, 4], want: [4, 5], small: true, tall: 330 },
    prog: { title: 'Processing progress', icon: 'chart-column', min: [4, 4], want: [4, 5], small: true, tall: 330 },
    proc: { title: 'Processes', icon: 'workflow', min: [4, 4], want: [5, 5], small: true, tall: 330 },
    log: { title: 'AI QC log', icon: 'activity', min: [4, 5], want: [5, 12], tall: 420 },
    layers: { title: 'Layers', icon: 'layers', min: [4, 3], want: [5, 5], tall: 260, off: true },
  };
  const CARD_ORDER = ['vessel', 'sss', 'sbp', 'mag', 'pos', 'prog', 'proc', 'log', 'layers'];

  const tool = (name, label, attr, extra = '') => `<button type="button" class="map-tool" aria-label="${label}" data-tip="${label}" data-tip-left ${attr} ${extra}>${icon(name)}</button>`;
  const chartBody = (id, more = '') => `
    <div class="chart" data-chart>
      <div class="map-tools" data-tools role="group" aria-label="Map tools">
        ${tool('plus', 'Zoom in', 'data-zoom="1.8"')}${tool('minus', 'Zoom out', 'data-zoom="0.5556"')}${tool('scan', id === 'vessel' ? 'Zoom to survey' : 'Zoom to layers', 'data-fit')}${id === 'vessel' ? tool('locate-fixed', 'Follow vessel', 'data-follow', 'aria-pressed="true"') : ''}
      </div>
      <div class="chart-tip" data-chart-tip hidden></div>${more}
    </div>`;
  const BODY = {
    vessel: `${chartBody('vessel')}<dl class="card-foot readings" data-foot></dl>`,
    sss: `${chartBody('sss')}<div class="card-foot" data-foot></div>`,
    sbp: `<div class="card-stage"><div class="chart" data-profile><canvas class="chart-canvas" data-profile-canvas tabindex="0" role="img"></canvas></div>${chartBody('sbp')}<div class="stage-bar" data-stage-bar></div></div><div class="card-foot" data-foot></div>`,
    mag: `${chartBody('mag')}<div class="card-foot" data-foot></div>`,
    pos: '<div class="card-fill" data-fill></div>', prog: '<div class="card-fill" data-fill></div>', proc: '<div class="card-fill card-list scroll-thin" data-fill></div>',
    log: '<div class="log-bar" data-log-bar></div><div class="card-fill card-list scroll-thin" data-fill></div>', layers: '<div class="card-fill card-list scroll-thin" data-fill></div>',
  };
  function shell(id) {
    const c = CARDS[id], el = document.createElement('section');
    el.className = 'card'; el.dataset.card = id; el.setAttribute('aria-labelledby', `card-${id}`);
    el.innerHTML = `
      <header class="card-head" data-drag>
        <span class="card-icon">${icon(c.icon)}</span>
        <h2 class="card-title" id="card-${id}">${c.title}</h2>
        ${c.tag ? `<span class="card-tag">${c.tag}</span>` : ''}<span class="count" data-count hidden></span>
        <span class="card-acts">
          <button type="button" class="card-move" data-move aria-label="Move ${c.title}. Arrow keys swap it with the card beside it, Shift and arrow keys change its size.">Move</button>
          <button type="button" class="card-act" data-expand aria-label="Expand ${c.title}" data-tip="Expand">${icon('maximize-2')}</button>
          <button type="button" class="card-act" data-hide aria-label="Hide ${c.title}" data-tip="Hide">${icon('x')}</button>
        </span>
      </header>
      <div class="card-body">${BODY[id]}</div>
      <div class="card-empty" data-empty hidden></div>
      <span class="card-grip" data-resize aria-hidden="true"></span>`;
    return el;
  }
  const root = $('[data-board]');
  CARD_ORDER.forEach((id, i) => { const el = shell(id); el.style.setProperty('--i', i); CARDS[id].el = el; root.append(el); });
  const card = (id) => CARDS[id].el, part = (id, name) => $(`[data-${name}]`, card(id));
  const setCount = (id, n, tip) => { const el = part(id, 'count'); el.hidden = !n; el.textContent = n || ''; if (tip) el.title = tip; };

  /* ── Empty states: each says what will be here, and gives the one thing to do about it. Behind it, a faint sketch of what comes. ── */
  const SKETCH = (() => {
    const wave = (y, a, f, o = 0) => { let d = ''; for (let x = 0; x <= 400; x += 8) d += `${x ? 'L' : 'M'}${x} ${(y + (noise(x / f + o, y) - 0.5) * a).toFixed(1)}`; return d; };
    const spike = (y, o) => { let d = ''; for (let x = 0; x <= 400; x += 5) { const p = (x - 150 - y * 0.18) / 13, q = (x - 292) / 9; d += `${x ? 'L' : 'M'}${x} ${(y - 26 * Math.exp(-p * p) + 11 * Math.exp(-((p - 1.6) ** 2)) - (o === 3 ? 34 : o === 2 ? 14 : 0) * Math.exp(-q * q) - (noise(x / 9, y) - 0.5) * 5).toFixed(1)}`; } return d; };
    const svg = (paths) => `<svg class="sketch" viewBox="0 0 400 240" preserveAspectRatio="none" aria-hidden="true">${paths.map((d) => `<path d="${d}"/>`).join('')}</svg>`;
    return {
      sbp: svg([wave(52, 34, 90), wave(92, 46, 80, 5), ...[108, 122, 138].map((y) => wave(y, 40, 84, 5)), wave(178, 52, 100, 9), wave(204, 52, 100, 9)]),
      mag: svg([44, 82, 120, 158, 196].map((y, i) => spike(y, i))),
      sss: svg([40, 66, 92, 118, 144, 170, 196].map((y) => wave(y, 12, 130, 2))),
    };
  })();
  function empty(id, { on, ico = CARDS[id].icon, title, text, action = '', sketch = '', lead = action.includes('btn-primary') }) {
    const el = part(id, 'empty'), html = on ? `${sketch}<div class="card-empty-in"><span class="empty-icon">${icon(ico, 'size-5')}</span><p class="card-empty-title">${title}</p>${text ? `<p class="card-empty-text">${text}</p>` : ''}${action}</div>` : '';
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
    el.hidden = !on; el.classList.toggle('is-lead', lead); card(id).classList.toggle('is-empty', !!on);
  }
  const act = (label, attr, primary) => `<button type="button" class="btn ${primary ? 'btn-primary' : 'btn-secondary'} btn-sm mt-4" ${attr}>${label}</button>`;
  // What an empty survey card can offer: run its process, or say that it is on its way
  const runAct = (kind) => { const r = runOf(cur(), kind); return !cur() ? '' : !r ? act(`${icon('play', 'size-3.5')}Run process`, `data-run="${kind}"`) : `<p class="card-empty-busy">${icon('activity', 'size-3.5')}${r.state === 'queued' ? 'Waiting for its turn' : `Running, ${Math.round(r.p * 100)}%`}</p>`; };

  /* ══ The map cards ═══════════════════════════════════════════════════════ */
  const REGION = [...toXY(100.4, 8.6), ...toXY(119.6, -1.2)];
  const charts = {};
  for (const id of ['vessel', 'sss', 'sbp', 'mag']) {
    const c = charts[id] = new Chart(part(id, 'chart'), { label: `${CARDS[id].title} map` }); c.reveal = 1;
    part(id, 'tools').addEventListener('click', (e) => { const z = e.target.closest('[data-zoom]'); if (z) c.zoomBy(+z.dataset.zoom); if (e.target.closest('[data-fit]')) { if (id === 'vessel') setFollow(false); c.fit(home(id)); } });
  }
  charts.mag.quiet = true;                                          // its own labels need the room
  // Where a map opens: on its layers, on the project's survey, or on the region while there is neither
  function home(id) {
    const own = id === 'vessel' ? [] : visible(id), prj = cur(); if (id === 'sbp' || id === 'mag' || id === 'sss') { if (own.length) { const b = own.map((l) => SURVEYS[l.survey].bounds); return [Math.min(...b.map((x) => x[0])), Math.min(...b.map((x) => x[1])), Math.max(...b.map((x) => x[2])), Math.max(...b.map((x) => x[3]))]; } }
    return prj ? SURVEYS[prj.survey].bounds : REGION;
  }
  function revealLayer(id) { const c = charts[id]; if (reduced()) { c.reveal = 1; c.draw(); return; } const t0 = performance.now() + 420; c.reveal = 0; const step = (now) => { const t = clamp((now - t0) / 1500, 0, 1); c.reveal = 1 - (1 - t) ** 2; c.draw(); if (t < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
  const clipTo = (ctx, c, sv) => {   // the part of the corridor surveyed so far, while a new layer is drawn in from one end
    if (c.reveal >= 1) return; const t = sv.main, end = t.length * c.reveal, w = sv.half + 0.7; ctx.beginPath();
    const n = 40; for (let i = 0; i <= n; i++) { const p = c.px(...t.at((end * i) / n, -w - 0.9)); i ? ctx.lineTo(...p) : ctx.moveTo(...p); } for (let i = n; i >= 0; i--) ctx.lineTo(...c.px(...t.at((end * i) / n, w))); ctx.closePath(); ctx.clip();
  };
  const trace = (ctx, c, track, d, from, to, step = 0.08) => { ctx.beginPath(); for (let s = from; s < to; s += step) { const p = c.px(...track.at(s, d)); s === from ? ctx.moveTo(...p) : ctx.lineTo(...p); } ctx.lineTo(...c.px(...track.at(to, d))); };

  // A place picked in the log: a ring that opens on it a few times
  let ping = null;
  const drawPing = (ctx, c, C) => { if (!ping || ping.chart !== c) return; const age = (performance.now() - ping.t0) / 1000; if (age > 5) { ping = null; return; } const [x, y] = c.px(...ping.p), u = (age % 1.25) / 1.25; ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.stroke(); if (!reduced()) { ctx.globalAlpha = 1 - u; ctx.beginPath(); ctx.arc(x, y, 5 + u * 26, 0, 7); ctx.stroke(); } c.draw(); };

  /* ── Vessel ── */
  const sail = { s: 1.35, lane: 3, dir: 1, sog: 4.2, drift: 0, trail: [] };
  const setFollow = (on) => { db.follow = on; $('[data-follow]', card('vessel')).setAttribute('aria-pressed', String(on)); if (on) charts.vessel.goTo({ ...where(), s: Math.max(charts.vessel.view.s, 62) }); };
  const where = () => { const sv = SURVEYS[cur().survey], l = sv.lanes[sail.lane], [x, y] = sv.main.at(sail.s, l.d + sail.drift); return { x, y }; };
  charts.vessel.panned = () => { if (db.follow) setFollow(false); };
  $('[data-follow]', card('vessel')).addEventListener('click', () => setFollow(!db.follow));
  charts.vessel.layers = [(ctx, c, C) => {
    const prj = cur(); if (!prj) return; const sv = SURVEYS[prj.survey];
    ctx.lineCap = 'round'; ctx.lineWidth = 1; ctx.strokeStyle = C.line; ctx.setLineDash([2, 5]);
    for (const l of sv.lanes) { trace(ctx, c, l.track, l.d, l.from, l.to); ctx.stroke(); } ctx.setLineDash([]);
    if (!prj.live) return;
    // Lines already sailed, then the wake of this one
    ctx.strokeStyle = C.signal; ctx.lineWidth = 1.75; for (let i = 0; i < sail.lane; i++) { ctx.globalAlpha = 0.34; const l = sv.lanes[i]; trace(ctx, c, l.track, l.d, l.from, l.to); ctx.stroke(); }
    const l = sv.lanes[sail.lane], a = sail.dir > 0 ? l.from : sail.s, b = sail.dir > 0 ? sail.s : l.to; ctx.globalAlpha = 0.95; ctx.lineWidth = 2.25; if (b > a) { trace(ctx, c, sv.main, l.d, a, b, 0.05); ctx.stroke(); }
    const p = where(), [x, y] = c.px(p.x, p.y), hdg = (sv.main.heading(sail.s) + (sail.dir < 0 ? 180 : 0)) * Math.PI / 180, far = 0.42;
    ctx.globalAlpha = 0.6; ctx.lineWidth = 1.25; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(...c.px(p.x + Math.sin(hdg) * far, p.y - Math.cos(hdg) * far)); ctx.stroke(); ctx.setLineDash([]);
    const u = reduced() ? 0.4 : (performance.now() % 2600) / 2600; ctx.globalAlpha = 0.5 * (1 - u); ctx.beginPath(); ctx.arc(x, y, 9 + u * 24, 0, 7); ctx.lineWidth = 1.5; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.translate(x, y); ctx.rotate(hdg); ctx.beginPath(); ctx.moveTo(0, -13); ctx.quadraticCurveTo(6.5, -5, 5.5, 8); ctx.quadraticCurveTo(0, 10.5, -5.5, 8); ctx.quadraticCurveTo(-6.5, -5, 0, -13); ctx.closePath();
    ctx.fillStyle = C.text; ctx.strokeStyle = C.sea; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fill();
  }];

  const deg = (v, n = 1) => `${v.toFixed(n)}°`;
  const withUnit = (v) => v.replace(/ (kn|m|s)$/, ' <i>$1</i>');   // the figure leads, its unit steps back
  const angle = (v, pos, neg) => { const a = Math.abs(v), d = Math.floor(a); return `${d}°${((a - d) * 60).toFixed(3).padStart(6, '0')}′${v < 0 ? neg : pos}`; };
  function readings() {
    const prj = cur(); let v = ['–', '–', '–', '–', '–', '–'];
    if (prj?.live) { const p = where(), sv = SURVEYS[prj.survey], [lon, lat] = toLL(p.x, p.y), cog = (sv.main.heading(sail.s) + (sail.dir < 0 ? 180 : 0) + 360) % 360; v = [angle(lat, 'N', 'S'), angle(lon, 'E', 'W'), `${sail.sog.toFixed(1)} kn`, deg(cog), deg((cog + 1.8 + Math.sin(Date.now() / 4000)) % 360), `${depthAt(p.x, p.y).toFixed(1)} m`]; }
    const LABEL = [['Latitude'], ['Longitude'], ['Speed', 'Speed over ground'], ['Course', 'Course over ground'], ['Heading'], ['Depth', 'Depth under the vessel']], el = part('vessel', 'foot');
    if (!el.children.length) el.innerHTML = LABEL.map(([k, t]) => `<div${t ? ` title="${t}"` : ''}><dt>${k}</dt><dd></dd></div>`).join('');
    [...el.children].forEach((d, i) => { if (d.lastChild.textContent !== v[i]) d.lastChild.innerHTML = withUnit(v[i]); }); el.classList.toggle('is-off', !prj?.live);
  }

  /* ── Side-scan mosaic ── */
  const lerp = (a, b, u) => a.map((v, i) => Math.round(v + (b[i] - v) * u)), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const confInk = (() => { let key = '', set = []; return (C) => { const k = C['conf-lo'] + C['conf-hi']; if (k !== key) { key = k; const [a, b, c] = ['conf-lo', 'conf-mid', 'conf-hi'].map((n) => rgb(C[n])); set = Array.from({ length: 8 }, (_, i) => { const u = i / 7; return `rgb(${(u < 0.5 ? lerp(a, b, u * 2) : lerp(b, c, u * 2 - 1)).join(' ')})`; }); } return set; }; })();
  const bucket = (conf) => clamp(Math.floor((conf - 30) / 7.2), 0, 7);
  let hot = null;
  charts.sss.layers = [(ctx, c, C) => {
    for (const layer of visible('sss')) {
      const sv = SURVEYS[layer.survey], [x0, y0, x1, y1] = sv.bounds, [ax, ay] = c.px(x0, y0), [bx, by] = c.px(x1, y1); ctx.save(); clipTo(ctx, c, sv);
      ctx.globalAlpha = db.opacity / 100; ctx.imageSmoothingEnabled = c.view.s < 420; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(sv.mosaic(SONAR[colorMode.get()]), ax, ay, bx - ax, by - ay); ctx.globalAlpha = 1;
      const s = c.view.s, cols = confInk(C), boxes = s >= 165, list = sv.contacts, seen = []; ctx.lineWidth = 1.4;
      const r = clamp(0.62 + s / 62, 0.8, 2.2);
      for (const k of list) {
        if (k.conf < db.minConf) continue; const [x, y] = c.px(k.x, k.y); if (x < -20 || y < -20 || x > c.w + 20 || y > c.h + 20) continue; const b = bucket(k.conf);
        if (!boxes) { ctx.globalAlpha = 0.34 + b * 0.094; ctx.fillStyle = cols[b]; ctx.beginPath(); ctx.arc(x, y, r + (b > 5 ? 0.7 : 0), 0, 7); ctx.fill(); }
        else { const q = clamp((k.size * s) / 1000 + 5, 5, 40); ctx.globalAlpha = k === hot ? 1 : 0.5 + b * 0.07; ctx.strokeStyle = cols[b]; ctx.setLineDash(k.conf < 75 ? [3, 2.5] : []); ctx.strokeRect(x - q, y - q, q * 2, q * 2); if (k.conf >= 75 || s > 330) seen.push([k, x, y, q]); }
      }
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      if (boxes && s > 200) {   // the strongest first; a label that would cover another is left out
        const taken = []; ctx.font = '500 10.5px "JetBrains Mono", monospace'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        for (const [k, x, y, q] of seen.reverse().slice(0, 60)) { const text = `${k.conf < 75 ? 'Possible ' + k.type.toLowerCase() : k.type} ${k.conf}%`, w = ctx.measureText(text).width + 10, lx = x - q, ly = y - q - 10; if (taken.some((t) => lx < t[0] + t[2] + 4 && lx + w + 4 > t[0] && Math.abs(ly - t[1]) < 19)) continue; taken.push([lx, ly, w]); ctx.fillStyle = C.ground; ctx.beginPath(); ctx.roundRect(lx - 1, ly - 8, w, 16, 4); ctx.fill(); ctx.fillStyle = C.signal; ctx.fillText(text, lx + 4, ly + 0.5); }
      }
      ctx.restore();
    }
    drawPing(ctx, c, C);
  }];
  const contactAt = (p) => { let best = 11, hit = null; for (const l of visible('sss')) for (const k of SURVEYS[l.survey].contacts) { if (k.conf < db.minConf) continue; const [x, y] = charts.sss.px(k.x, k.y), d = Math.hypot(x - p[0], y - p[1]) - (charts.sss.view.s >= 165 ? 4 : 0); if (d < best || (hit && d < best + 1 && k.conf > hit.conf)) { best = d; hit = k; } } return hit; };
  function tip(id, p, html) { const el = part(id, 'chart-tip'), c = charts[id]; el.hidden = !html; if (!html) return; el.innerHTML = html; const w = el.offsetWidth, h = el.offsetHeight; el.style.transform = `translate(${clamp(p[0] + 14, 6, c.w - w - 6)}px, ${p[1] + 16 + h > c.h - 6 ? Math.max(6, p[1] - h - 12) : p[1] + 16}px)`; }
  charts.sss.hover = (p) => { const k = p && !charts.sss.canvas.classList.contains('is-panning') ? contactAt(p) : null; if (k !== hot) { hot = k; charts.sss.draw(); } charts.sss.canvas.classList.toggle('is-over', !!k); tip('sss', p || [0, 0], k ? `<p class="font-medium">${k.conf < 75 ? `Possible ${k.type.toLowerCase()}` : k.type} <span class="font-mono text-electric light:text-sea">${k.conf}%</span></p><p class="mt-0.5 text-ice/60">${k.size} m · <span class="font-mono">${k.line}</span> · suggested by AI</p>` : ''); };
  charts.sss.tap = (p) => { const k = contactAt(p); if (k) charts.sss.goTo({ x: k.x, y: k.y, s: Math.max(320, charts.sss.view.s) }); };
  function mosaicFoot() {
    const list = visible('sss'), el = part('sss', 'foot'); el.hidden = !list.length; if (!list.length) return; const sv = list.map((l) => SURVEYS[l.survey]), all = sv.reduce((a, s) => a + s.contacts.length, 0), shown = sv.reduce((a, s) => a + s.contacts.filter((k) => k.conf >= db.minConf).length, 0);
    const key = list.map((l) => l.id).join(); if (el.dataset.key !== key) {
      el.dataset.key = key;
      el.innerHTML = `
        <div class="foot-row"><p class="foot-name">${list.length > 1 ? `${list.length} mosaics` : esc(list[0].name)}</p><p class="foot-meta">${list.length > 1 ? `${sv.reduce((a, s) => a + s.lanes.length, 0)} lines` : `${sv[0].lanes.length} lines · ${sv[0].res} m/px<span class="foot-extra"> · ${sv[0].cover}% covered</span>`}</p></div>
        <label class="conf"><span class="conf-label">Contacts from <b data-conf-value></b></span><span class="conf-count" data-conf-count></span><input type="range" class="conf-range" min="30" max="85" step="5" value="${db.minConf}" data-conf aria-label="Show contacts from this AI confidence" /></label>`;
    }
    $('[data-conf-value]', el).textContent = `${db.minConf}%`; $('[data-conf-count]', el).innerHTML = shown === all ? `<b>${num(all)}</b> shown` : `<b>${num(shown)}</b> of ${num(all)}`;
    const input = $('[data-conf]', el); input.style.setProperty('--value', `${((db.minConf - 30) / 55) * 100}%`); input.setAttribute('aria-valuetext', `${db.minConf} percent, ${num(shown)} contacts`);
  }

  /* ── Sub-bottom: the profile of one line, or all lines on the map ── */
  const lines = () => { const l = visible('sbp')[0]; if (!l) return null; const sv = SURVEYS[l.survey], r = runOf(cur(), 'sbp'); return { sv, ready: r.state === 'done' ? 12 : Math.max(1, Math.floor(r.p * 12)) }; };
  charts.sbp.layers = [(ctx, c, C) => {
    const L = lines(); if (!L) return; clipTo(ctx, c, L.sv); ctx.lineCap = 'round';
    L.sv.sbpLines.forEach((ln, i) => { const on = i === db.line, ok = i < L.ready; ctx.beginPath(); for (let k = 0; k <= 1.0001; k += ln.along ? 0.012 : 0.25) { const p = c.px(...ln.at(k * ln.len)); k ? ctx.lineTo(...p) : ctx.moveTo(...p); } ctx.strokeStyle = on ? C.signal : ok ? C.text : C.line; ctx.globalAlpha = on ? 1 : ok ? 0.42 : 1; ctx.lineWidth = on ? 2.75 : 1.5; ctx.setLineDash(ok ? [] : [2, 5]); ctx.stroke(); });
    ctx.setLineDash([]); ctx.globalAlpha = 1; drawPing(ctx, c, C);
  }];
  charts.sbp.tap = (p) => { const L = lines(); if (!L) return; let best = 16, hit = -1; L.sv.sbpLines.slice(0, L.ready).forEach((ln, i) => { for (let k = 0; k <= 1; k += 0.01) { const q = charts.sbp.px(...ln.at(k * ln.len)), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < best) { best = d; hit = i; } } }); if (hit >= 0) { db.line = hit; subBottom(); } };
  const prof = { canvas: part('sbp', 'profile-canvas'), host: part('sbp', 'profile'), cache: {}, k: null, MAX: 46 };
  new ResizeObserver(() => drawProfile()).observe(prof.host);
  function drawProfile() {
    const L = lines(), { canvas, host } = prof, w = host.clientWidth, h = host.clientHeight; if (!L || !w || !h) return; const C = ink(), dpr = Math.min(2, devicePixelRatio || 1), mode = colorMode.get(), ln = L.sv.sbpLines[db.line], ctx = canvas.getContext('2d');
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const key = `${L.sv.id}${ln.i}${mode}`; prof.cache[key] ||= echogram(L.sv, ln, PROFILE[mode]); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(prof.cache[key], 0, 0, w, h);
    const y = (z) => (z / prof.MAX) * h, x = (k) => (k / ln.len) * w;
    // What AI traced: the seabed and two horizons. The one it is less sure of is dashed, and says so.
    const H = [['Seabed', C.text, []], ['H1 91%', C.signal, []], ['Possible H2 68%', C.signal, [5, 4]]]; ctx.lineJoin = 'round';
    H.forEach(([, col, dash], n) => { ctx.beginPath(); for (let i = 0; i <= 120; i++) { const k = (i / 120) * ln.len, z = L.sv.horizons(ln, k)[n]; i ? ctx.lineTo(x(k), y(z)) : ctx.moveTo(x(k), y(z)); } ctx.setLineDash([]); ctx.strokeStyle = C.halo; ctx.lineWidth = 3.5; ctx.stroke(); ctx.setLineDash(dash); ctx.strokeStyle = col; ctx.lineWidth = n ? 1.6 : 1.3; ctx.stroke(); }); ctx.setLineDash([]);
    ctx.font = '500 10.5px "JetBrains Mono", monospace'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    H.forEach(([t, col], n) => { const tw = ctx.measureText(t).width + 10, k = ln.len * (1 - (tw + 10) / w), z = Math.min(L.sv.horizons(ln, k)[n], L.sv.horizons(ln, ln.len * 0.98)[n]), ly = clamp(y(z) - 12, 10, h - 10), lx = w - tw - 8; ctx.fillStyle = C.ground; ctx.beginPath(); ctx.roundRect(lx, ly - 8, tw, 16, 4); ctx.fill(); ctx.fillStyle = col; ctx.fillText(t, lx + 5, ly + 0.5); });
    // Depth down the side
    ctx.fillStyle = C.text; ctx.strokeStyle = C.halo; ctx.lineWidth = 3; ctx.textAlign = 'left'; for (let z = 10; z < prof.MAX - 2; z += 10) { const t = `${z} m`; ctx.globalAlpha = 0.9; ctx.strokeText(t, 10, y(z)); ctx.globalAlpha = 0.72; ctx.fillText(t, 10, y(z)); } ctx.globalAlpha = 1;
    if (prof.k !== null) { const px = x(prof.k), z = L.sv.horizons(ln, prof.k), t = `${prof.k.toFixed(2)} km · ${z[0].toFixed(1)} m`; ctx.strokeStyle = C.signal; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke(); ctx.fillStyle = C.signal; z.forEach((d) => { ctx.beginPath(); ctx.arc(px, y(d), 3, 0, 7); ctx.fill(); }); const tw = ctx.measureText(t).width + 12, tx = clamp(px - tw / 2, 6, w - tw - 6); ctx.fillStyle = C.ground; ctx.beginPath(); ctx.roundRect(tx, h - 24, tw, 18, 5); ctx.fill(); ctx.fillStyle = C.text; ctx.fillText(t, tx + 6, h - 14.5); }
    canvas.setAttribute('aria-label', `Sub-bottom profile of ${ln.name}, ${ln.len.toFixed(1)} km. AI traced the seabed, horizon H1 at 91 percent and a possible horizon H2 at 68 percent.`);
  }
  prof.canvas.addEventListener('pointermove', (e) => { const L = lines(); if (!L) return; const r = prof.canvas.getBoundingClientRect(), ln = L.sv.sbpLines[db.line]; prof.k = clamp((e.clientX - r.left) / r.width, 0, 1) * ln.len; link.set(ln.at(prof.k), prof); drawProfile(); });
  prof.canvas.addEventListener('pointerleave', () => { prof.k = null; link.set(null, prof); drawProfile(); });
  prof.canvas.addEventListener('keydown', (e) => { const L = lines(), d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!L || !d) return; e.preventDefault(); const ln = L.sv.sbpLines[db.line]; prof.k = clamp((prof.k ?? ln.len / 2) + d * ln.len / 60, 0, ln.len); link.set(ln.at(prof.k), prof); drawProfile(); });
  prof.canvas.addEventListener('blur', () => { prof.k = null; link.set(null, prof); drawProfile(); });
  link.subs.add((p, from) => { if (from === prof || db.sbpView !== 'profile') return; const L = lines(); if (!L) return; let k = null; if (p) { const ln = L.sv.sbpLines[db.line]; let best = 0.4; for (let i = 0; i <= 80; i++) { const q = ln.at((i / 80) * ln.len), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < best) { best = d; k = (i / 80) * ln.len; } } } if (k !== prof.k) { prof.k = k; drawProfile(); } });
  function subBottom() {
    const L = lines(), bar = part('sbp', 'stage-bar'), foot = part('sbp', 'foot'), profile = db.sbpView === 'profile'; prof.host.hidden = !L || !profile; part('sbp', 'chart').hidden = !!L && profile; bar.hidden = !L; foot.hidden = !L; if (!L) return;
    db.line = Math.min(db.line, L.ready - 1); const ln = L.sv.sbpLines[db.line];
    if (!bar.children.length) bar.innerHTML = '<div class="segmented is-floating" role="group" aria-label="View"><button type="button" data-view="profile">Profile</button><button type="button" data-view="map">Map</button></div>';
    bar.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === db.sbpView)));
    const key = `${ln.name}${L.ready}`; if (foot.dataset.key !== key) { foot.dataset.key = key; foot.innerHTML = `<div class="foot-row"><div class="stepper"><button type="button" class="card-act" data-line="-1" aria-label="Previous line" data-tip="Previous line" data-tip-up data-tip-start>${icon('chevron-left')}</button><span class="font-mono text-[13px] font-semibold">${ln.name}</span><button type="button" class="card-act" data-line="1" aria-label="Next line" data-tip="Next line" data-tip-up>${icon('chevron-right')}</button></div><p class="foot-meta"><span class="foot-extra">${ln.len.toFixed(1)} km · </span>${db.line + 1} of ${L.ready}${L.ready < 12 ? ` ready, ${12 - L.ready} to go` : ' lines'}</p></div>`; }
    drawProfile(); charts.sbp.draw();
  }
  card('sbp').addEventListener('click', (e) => { const v = e.target.closest('[data-view]'), l = e.target.closest('[data-line]'), L = lines(); if (v) { db.sbpView = v.dataset.view; subBottom(); if (db.sbpView === 'map') charts.sbp.fit(home('sbp'), { animate: false }); } if (l && L) { db.line = (db.line + +l.dataset.line + L.ready) % L.ready; subBottom(); part('sbp', 'foot').querySelector(`[data-line="${l.dataset.line}"]`)?.focus({ preventScroll: true }); } });

  /* ── Magnetometer: every line with its trace; iron lifts it ── */
  charts.mag.layers = [(ctx, c, C) => {
    for (const layer of visible('mag')) {
      const sv = SURVEYS[layer.survey], gain = clamp(0.1 * Math.sqrt(c.view.s / 24), 0.06, 0.5) / c.view.s; ctx.save(); clipTo(ctx, c, sv); ctx.lineJoin = 'round';
      for (const l of sv.magLines) {
        const pts = l.v.map(([s, v]) => c.px(...sv.main.at(s, l.d - v * gain))), base = l.v.filter((_, i) => i % 4 === 0 || i === l.v.length - 1).map(([s]) => c.px(...sv.main.at(s, l.d)));
        ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); [...base].reverse().forEach((p) => ctx.lineTo(...p)); ctx.closePath(); ctx.globalAlpha = 0.24; ctx.fillStyle = C.signal; ctx.fill();
        ctx.globalAlpha = 1; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.strokeStyle = C.signal; ctx.lineWidth = 1.15; ctx.stroke();
      }
      ctx.restore(); if (c.reveal < 1) continue;
      ctx.font = '500 10.5px "JetBrains Mono", monospace'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      const put = [];
      sv.anomalies.forEach((a, i) => {
        const [x, y] = c.px(a.x, a.y), t = `${a.name} ${a.nT} nT`, w = ctx.measureText(t).width + 12, up = i !== 2 || y + 40 > c.h - 44, lx = clamp(x - w / 2, 6, Math.max(6, c.w - w - 6)); let ly = y + (up ? -44 : 40); if (x < 0 || x > c.w) return;
        while (put.some((q) => lx < q[0] + q[2] + 4 && lx + w + 4 > q[0] && Math.abs(ly - q[1]) < 21)) ly += up ? -22 : 22; put.push([lx, ly, w]);
        ctx.strokeStyle = C.text; ctx.globalAlpha = 0.5; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, ly); ctx.stroke(); ctx.globalAlpha = 1; ctx.fillStyle = C.ground; ctx.beginPath(); ctx.roundRect(lx, ly - 9, w, 18, 5); ctx.fill(); ctx.fillStyle = C.text; ctx.fillText(t, lx + 6, ly + 0.5);
      });
    }
    drawPing(ctx, c, C);
  }];
  function magFoot() { const l = visible('mag')[0], el = part('mag', 'foot'); el.hidden = !l; if (!l) return; const sv = SURVEYS[l.survey]; el.innerHTML = `<div class="foot-row"><p class="foot-name">Residual field</p><p class="foot-meta">${sv.magLines.length} lines · up to ${Math.max(...sv.anomalies.map((a) => a.nT))} nT</p></div>`; }

  /* ══ The other cards ═════════════════════════════════════════════════════ */
  /* ── Positioning quality ── */
  const gnss = { hdop: 0.72, sats: 19, hist: Array.from({ length: 60 }, (_, i) => 0.62 + noise(i / 5, 90) * 0.42) };
  const GRADE = [[1, 'Excellent', 'ok'], [2, 'Good', 'ok'], [4, 'Fair', 'warn'], [99, 'Poor', 'alert']];
  const arc = (a0, a1, r = 82) => { const p = (a) => `${(100 - Math.cos(a) * r).toFixed(2)} ${(100 - Math.sin(a) * r).toFixed(2)}`; return `M${p(a0)}A${r} ${r} 0 0 1 ${p(a1)}`; };
  function positioning() {
    const prj = cur(), live = !!prj?.live, el = part('pos', 'fill'), g = GRADE.find(([m]) => gnss.hdop <= m), seg = 3 - GRADE.indexOf(g), T = Math.PI;
    empty('pos', { on: !prj, title: 'No positioning yet', text: 'The quality of the GNSS fix shows here.' }); el.hidden = !prj; if (!prj) return;
    if (!el.children.length) el.innerHTML = `<div class="gauge"><svg viewBox="0 0 200 112" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<path data-seg="${i}" d="${arc((i * T) / 4 + 0.035, ((i + 1) * T) / 4 - 0.035)}"/>`).join('')}<g data-needle><path d="M100 100L42 100" class="needle"/><circle cx="100" cy="100" r="6" class="hub"/></g></svg><p class="gauge-word" data-word></p><p class="gauge-sub" data-sub></p></div><div class="spark"><svg viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true"><path data-spark-fill/><path data-spark/></svg><p>HDOP, last 3 minutes</p></div><dl class="tiles" data-tiles></dl>`;
    el.dataset.tone = live ? g[2] : 'off'; el.querySelectorAll('[data-seg]').forEach((s) => s.classList.toggle('is-on', live && +s.dataset.seg === seg));
    const score = live ? (seg + clamp(1 - gnss.hdop * 0.62, 0.12, 0.88)) / 4 : 0; $('[data-needle]', el).style.transform = `rotate(${score * 180}deg)`;
    $('[data-word]', el).textContent = live ? g[1] : 'No signal'; $('[data-sub]', el).textContent = live ? `HDOP ${gnss.hdop.toFixed(2)} · ${gnss.sats} sats` : 'Waiting for GNSS';
    const pts = gnss.hist.map((v, i) => `${((i / (gnss.hist.length - 1)) * 240).toFixed(1)} ${(33 - clamp((v - 0.5) / 0.7, 0, 1) * 28).toFixed(1)}`); $('[data-spark]', el).setAttribute('d', live ? `M${pts.join('L')}` : 'M0 30L240 30'); $('[data-spark-fill]', el).setAttribute('d', live ? `M0 36L${pts.join('L')}L240 36Z` : '');
    $('[data-tiles]', el).innerHTML = [['Fix', live ? 'RTK' : '–'], ['Accuracy', live ? `${(gnss.hdop * 0.055).toFixed(2)} m` : '–'], ['Age', live ? `${prj.age} s` : '–']].map(([k, v]) => `<div><dt>${k}</dt><dd>${withUnit(v)}</dd></div>`).join('');
  }

  /* ── Processing progress ── */
  function progress() {
    const prj = cur(), el = part('prog', 'fill'), any = prj?.runs.length; empty('prog', { on: !any, title: picked() ? 'Nothing processed yet' : 'No project open', text: prj ? 'Run a process and follow it here.' : 'The progress of a project shows here.' }); el.hidden = !any; if (!any) return;
    const done = prj.runs.filter((r) => r.state === 'done').length, all = ORDER.reduce((a, k) => a + (runOf(prj, k)?.p || 0), 0) / ORDER.length, busy = prj.runs.find((r) => r.state === 'running');
    const left = busy ? Math.max(1, Math.round((1 - busy.p) * WORKFLOWS[busy.kind].seconds * (busy.slow || 1))) : 0, tail = busy ? (left > 60 ? `About ${Math.round(left / 60)} min left` : `About ${Math.ceil(left / 5) * 5} s left`) : done === 4 ? 'Everything is processed' : `${4 - done} still to run`;
    if (!el.children.length) el.innerHTML = `<div><p class="big-figure"><span data-all></span><span class="big-unit">%</span></p><p class="big-note" data-tail></p></div><ul class="bars">${ORDER.map((k) => `<li data-bar="${k}"><p><span>${WORKFLOWS[k].short}</span><span class="bar-value"></span></p><div class="progress"><span></span></div></li>`).join('')}</ul>`;
    $('[data-all]', el).textContent = Math.floor(all * 100); $('[data-tail]', el).textContent = tail;
    ORDER.forEach((k) => { const r = runOf(prj, k), li = $(`[data-bar="${k}"]`, el), p = r?.p || 0, bar = $('.progress', li); $('.bar-value', li).textContent = !r ? 'Not run' : r.state === 'queued' ? 'Waiting' : howFar(prj, r); $('span', bar).style.width = `${p * 100}%`; if (r?.state === 'done') bar.dataset.tone = 'done'; else delete bar.dataset.tone; li.classList.toggle('is-idle', !r); li.classList.toggle('is-busy', r?.state === 'running'); });
  }

  /* ── Processes ── */
  function processes() {
    const prj = cur(), el = part('proc', 'fill'); setCount('proc', prj?.runs.length || 0); el.hidden = !prj;
    if (picked()?.blank) { empty('proc', { on: true, title: 'No survey files yet', text: 'Processes run on the files of a project.', action: '<button type="button" class="link mt-3 text-[13px]" data-open="sandakan">Open the sample project</button>', lead: true }); return; }
    empty('proc', { on: !prj, ico: 'map-pin-plus', title: 'Start with a project', text: 'Create one, then run a process on its survey files.', action: `${act('New project', 'data-new', true)}<button type="button" class="link mt-3 text-[13px]" data-open="sandakan">Open the sample project</button>` }); if (!prj) return;
    const total = TOTALS(SURVEYS[prj.survey]), html = ORDER.map((k) => {
      const r = runOf(prj, k), w = WORKFLOWS[k], files = k === 'pos' ? w.files : `${total[k]} ${w.files}`;
      const right = !r ? `<button type="button" class="btn btn-secondary btn-sm" data-run="${k}" aria-label="Run ${w.name}">${icon('play', 'size-3')}Run</button>` : r.state === 'done' ? `<span class="proc-state text-ok"><span class="state-mark state-done">${icon('check', 'size-2.5', 3.5)}</span>Done</span>` : r.state === 'queued' ? '<span class="proc-state text-ice/60">Waiting</span>' : `<span class="proc-state is-busy"><span class="live-dot"></span><span data-run-p="${k}"></span></span>`;
      return `<li class="proc${db.logRun === k ? ' is-on' : ''}${r?.state === 'running' ? ' is-busy' : ''}"><button type="button" class="proc-main" ${r ? `data-log="${k}"` : 'disabled'}><span class="proc-name">${w.name}</span><span class="proc-sub">${files}</span>${r ? '<span class="sr-only">Show its log</span>' : ''}</button>${right}</li>`;
    }).join('');
    if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = `<ul>${html}</ul>`; }
    prj.runs.forEach((r) => { const e = $(`[data-run-p="${r.kind}"]`, el); if (e) e.textContent = `${Math.round(r.p * 100)}%`; });
  }

  /* ── AI QC log ── */
  const hhmm = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  let newest = 0;
  function log() {
    const prj = cur(), bar = part('log', 'log-bar'), el = part('log', 'fill'), any = prj?.runs.some((r) => r.entries.length); bar.hidden = el.hidden = !any; setCount('log', any ? prj.runs.reduce((a, r) => a + r.entries.length, 0) : 0);
    empty('log', { on: !any, title: 'Nothing logged yet', text: 'What AI reads, finds and doubts during a process is listed here.' }); if (!any) { bar.innerHTML = ''; return; }
    if (!runOf(prj, db.logRun)) db.logRun = 'all';
    const mine = prj.runs.filter((r) => db.logRun === 'all' || r.kind === db.logRun).flatMap((r) => r.entries), n = (t) => mine.filter((e) => e.type === t).length;
    // The two filters are filled apart, and only when they change: an open list must not close because an entry came in
    if (!bar.children.length) bar.innerHTML = '<select class="field log-select" data-log-run aria-label="Process"></select><div class="log-chips" role="group" aria-label="Show"></div>';
    const [select, chips] = bar.children, options = `<option value="all">All processes</option>${ORDER.filter((k) => runOf(prj, k)).map((k) => `<option value="${k}">${WORKFLOWS[k].name}</option>`).join('')}`;
    if (select.dataset.html !== options) { select.dataset.html = options; select.innerHTML = options; } if (select.value !== db.logRun) select.value = db.logRun;
    const types = `${[['all', 'All', 0], ['alert', 'Alerts', n('alert')], ['result', 'Results', n('result')]].map(([k, t, c]) => `<button type="button" class="chip" data-log-type="${k}" aria-pressed="${db.logType === k}">${t}${c ? `<span class="count">${c}</span>` : ''}</button>`).join('')}`;
    if (chips.dataset.html !== types) { const f = document.activeElement?.dataset?.logType; chips.dataset.html = types; chips.innerHTML = types; if (f) $(`[data-log-type="${f}"]`, chips)?.focus(); }
    const list = mine.filter((e) => db.logType === 'all' || e.type === db.logType).sort((a, b) => b.time - a.time || b.id - a.id), top = Math.max(0, ...mine.map((e) => e.id));
    const html = list.length ? `<ol>${list.map((e) => `<li class="entry" data-type="${e.type}"${newest && e.id > newest ? ' data-fresh' : ''}><span class="entry-mark">${e.type === 'alert' ? icon('triangle-alert', 'size-3.5') : e.type === 'result' ? icon('sparkles', 'size-3.5') : ''}</span><div class="min-w-0"><p class="entry-text">${e.type === 'alert' ? '<span class="sr-only">Alert: </span>' : ''}${esc(e.text)}</p><p class="entry-meta"><time>${hhmm(e.time)}</time>${db.logRun === 'all' ? `<span>${WORKFLOWS[e.kind].short}</span>` : ''}${e.place ? `<button type="button" class="link tap entry-place" data-place="${e.id}" aria-label="Show on map">${icon('map-pin', 'size-3')}Map</button>` : ''}</p></div></li>`).join('')}</ol>` : `<p class="px-4 py-8 text-center text-[13px] text-ice/55">No ${db.logType === 'alert' ? 'alerts' : 'results'} here.</p>`;
    const sig = html.replaceAll(' data-fresh', ''), of = `${prj.id} ${db.logRun} ${db.logType}`;
    if (el.dataset.html !== sig) {   // new entries come in at the top: what you are reading, and the focus, stay where they are
      const at = el.dataset.of === of ? el.scrollTop : 0, tall = el.scrollHeight, f = document.activeElement?.dataset?.place;
      el.dataset.html = sig; el.dataset.of = of; el.innerHTML = html; el.scrollTop = at > 4 ? at + el.scrollHeight - tall : 0; if (f) $(`[data-place="${f}"]`, el)?.focus({ preventScroll: true });
    }
    newest = Math.max(newest, top);
  }
  function showPlace(id) {
    const e = cur()?.runs.flatMap((r) => r.entries).find((x) => x.id === +id); if (!e?.place) return; let to = e.kind === 'pos' ? 'sss' : e.kind; if (!visible(to).length) to = ['sss', 'mag', 'sbp'].find((k) => visible(k).length); if (!to) { toast('Its layer is still on the way.'); return; }
    board.expand(null); board.show(to); if (to === 'sbp') { db.sbpView = 'map'; subBottom(); } const c = charts[to]; ping = { chart: c, p: e.place, t0: performance.now() }; requestAnimationFrame(() => c.goTo({ x: e.place[0], y: e.place[1], s: to === 'sss' ? 230 : 95 })); link.set(e.place, null); clearTimeout(showPlace.t); showPlace.t = setTimeout(() => { if (!link.from) link.set(null, null); }, 5000); if (board.mode !== 'wide') card(to).scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
  }

  /* ── Layers ── */
  function layerList() {
    const list = ['sss', 'sbp', 'mag'].flatMap(layers), el = part('layers', 'fill'); setCount('layers', list.length); el.hidden = !list.length; empty('layers', { on: !list.length, title: 'No layers yet', text: 'Each finished process adds one.' }); if (!list.length) return;
    if (!el.children.length) el.innerHTML = `<ul class="px-2 pt-1"></ul><label class="opacity"><span>Mosaic opacity</span><input type="range" class="range" min="10" max="100" step="5" value="${db.opacity}" style="--value:${((db.opacity - 10) / 90) * 100}%" data-opacity /><output class="font-mono">${db.opacity}%</output></label>`;
    const ul = el.firstElementChild, html = list.map((l) => { const on = !db.off.has(l.id); return `<li class="layer${on ? '' : ' is-off'}"><button type="button" class="card-act" data-eye="${l.id}" aria-pressed="${on}" aria-label="${on ? 'Hide' : 'Show'} ${esc(l.name)}" data-tip="${on ? 'Hide' : 'Show'}" data-tip-right>${icon(on ? 'eye' : 'eye-off')}</button><div class="layer-name"><p class="truncate text-[13px] font-medium">${esc(l.name)}</p><p class="truncate text-xs text-ice/55">${l.when ? `Side-scan<span class="foot-extra"> mosaic</span> · ${l.when}` : esc(l.from)}</p></div>${l.released ? '<span class="pill pill-live pill-sm">Released</span>' : ''}</li>`; }).join('');
    if (ul.dataset.html !== html) { const f = document.activeElement?.dataset?.eye; ul.dataset.html = html; ul.innerHTML = html; if (f) $(`[data-eye="${f}"]`, ul)?.focus(); }
  }

  /* ══ Header ══════════════════════════════════════════════════════════════ */
  function header() {
    const prj = picked();
    $('[data-project-name]').textContent = prj ? prj.name : 'Select a project'; $('[data-project-icon]').innerHTML = icon('map-pinned', 'size-[14px]'); $('[data-project-menu] [data-menu-trigger]').classList.toggle('is-unset', !prj);
    projectStatus(); if (viewOpen()) viewItems();
    document.title = `${prj ? prj.name : 'Dashboard'} · SeabedAI`;
  }
  // Under the project's name: what is running and how far it is, or how much is done. The ring is the same process.
  // Both take their colour from how far it is, in the system colours: red to 33%, amber to 66%, green from 67%.
  const toneAt = (p) => { const pct = Math.floor(p * 100); return pct < 34 ? 'alert' : pct < 67 ? 'warn' : 'ok'; };
  function projectStatus() {
    const prj = picked(), busy = prj?.runs.find((r) => r.state === 'running'), done = prj ? `${prj.runs.filter((r) => r.state === 'done').length} of 4 processed` : '';
    const [tone, state, detail] = busy ? [toneAt(busy.p), `Processing ${WORKFLOWS[busy.kind].short.toLowerCase()}`, howFar(prj, busy)] : prj?.live ? ['ok', 'Survey live', done] : ['', 'Idle', prj?.blank ? 'No survey files' : done];
    const el = $('[data-project-status]'), html = `<b data-tone="${tone}">${state}</b> ${detail}`, ring = $('[data-project-ring]'), said = $('[data-status]');
    if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
    ring.classList.toggle('is-running', !!busy); ring.dataset.tone = busy ? tone : ''; ring.style.setProperty('--done', busy ? Math.max(1, busy.p * 100).toFixed(1) : 0);
    if (said.textContent !== state) said.textContent = state;   // read out when the state changes, not at every line
  }
  const projectMenu = initMenu($('[data-project-menu]'), { hover: true, onOpen() {
    // The selected project carries its own way out: point at it and its tick turns into ×
    const item = (p) => {
      const n = p.runs.filter((r) => r.state === 'done').length, on = p.id === db.current;
      const row = `<button type="button" role="menuitemradio" aria-checked="${on}" class="menu-item" data-open="${p.id}">${icon('map-pinned', 'size-4 shrink-0 text-ice/50')}<span class="min-w-0 flex-1"><span class="block truncate text-ice">${esc(p.name)}</span><span class="block text-xs font-normal text-ice/60">${p.blank ? 'No survey files' : `${p.sample ? 'Sample survey · ' : ''}${n} of 4 processed`}</span></span>${on ? icon('check', 'menu-tick size-4 shrink-0 text-electric light:text-sea') : ''}</button>`;
      return on ? `<div class="menu-row" role="none">${row}<button type="button" role="menuitem" class="menu-act" data-open="" aria-label="Close ${esc(p.name)}" data-tip="Close project" data-tip-up>${icon('x', 'size-3', 2.5)}</button></div>` : row;
    };
    $('[data-project-menu] [data-menu-panel]').innerHTML = `<div class="p-1.5"><p class="px-2.5 pt-1.5 pb-1 text-xs font-medium text-ice/55">Projects</p>${db.projects.map(item).join('')}</div><div class="h-px bg-ice/[0.08]" role="separator"></div><div class="p-1.5"><button type="button" role="menuitem" class="menu-item" data-new>${icon('map-pin-plus', 'size-4 shrink-0 text-ice/50')}New project</button></div>`;
  } });
  // View: what the board shows, in one menu. It stays open while you choose. Fit, reset and lock stand beside it; a phone has no room for them, so there they are rows here
  const tools = $('[data-board-tools]');
  const viewMenu = initMenu($('[data-view-menu]'), { onOpen: viewItems });
  function viewOpen() { return !$('[data-view-menu] [data-menu-panel]').hidden; }
  function viewItems() {
    const f = document.activeElement?.dataset, back = f?.toggleAll !== undefined ? '[data-toggle-all]' : f?.toggle ? `[data-toggle="${f.toggle}"]` : f?.scope ? `[data-scope="${f.scope}"]` : '', panel = $('[data-view-menu] [data-menu-panel]'), prj = picked();
    const scope = (id, label) => `<button type="button" role="menuitemradio" aria-checked="${id === db.scope && !(id === 'project' && !prj)}" data-scope="${id}"${id === 'project' && !prj ? ' disabled' : ''}>${label}</button>`;
    const row = (id) => { const on = board.shown.has(id); return `<button type="button" role="menuitemcheckbox" aria-checked="${on}" class="menu-item" data-toggle="${id}">${icon(CARDS[id].icon, 'size-4 shrink-0 text-electric light:text-sea')}<span class="min-w-0 flex-1 truncate">${CARDS[id].title}</span><span class="tick${on ? ' is-on' : ''}">${icon('check', 'size-3', 3)}</span></button>`; };
    const n = board.shown.size, all = n === CARD_ORDER.length, some = n > 0 && !all;   // some: the tick is a dash, and pressing it selects the rest
    panel.innerHTML = `<div class="flex items-center justify-between gap-3 py-2.5 pr-2.5 pl-4"><p class="text-sm font-semibold" id="view-layers">Mosaic layers</p><div class="segmented is-quiet" role="group" aria-labelledby="view-layers">${scope('project', 'This project')}${scope('all', 'All released')}</div></div>
      <div class="h-px bg-ice/[0.08]" role="separator"></div>
      <div class="p-1.5" role="group" aria-labelledby="view-cards"><div class="flex items-center justify-between"><p class="flex items-baseline gap-2 pl-2.5 text-sm font-semibold"><span id="view-cards">Cards</span><span class="text-[13px] font-normal text-mist tabular-nums">${n} of ${CARD_ORDER.length}</span></p><button type="button" role="menuitemcheckbox" aria-checked="${some ? 'mixed' : all}" class="menu-item w-auto" data-toggle-all>Select all<span class="tick${n ? ' is-on' : ''}">${icon(some ? 'minus' : 'check', 'size-3', 3)}</span></button></div><div class="grid gap-x-4 sm:grid-cols-2">${CARD_ORDER.map(row).join('')}</div></div>
      ${tools.getClientRects().length ? '' : `<div class="h-px bg-ice/[0.08]" role="separator"></div><div class="p-1.5"><button type="button" role="menuitem" class="menu-item" data-board-fit>${icon('maximize', 'size-4 text-ice/50')}Fit to screen</button><button type="button" role="menuitem" class="menu-item" data-board-reset>${icon('rotate-ccw', 'size-4 text-ice/50')}Reset layout</button></div>`}`;
    if (back) $(back, panel)?.focus({ preventScroll: true });
  }

  (function userMenu() {
    const name = me.demo ? 'Demo user' : me.user || 'Account', el = $('[data-user-menu]'), initials = name.replace(/[^\p{L}\p{N} ._-]/gu, '').split(/[ ._-]+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'S', two = initials.length > 1 ? initials : name.slice(0, 2).toUpperCase();
    const face = (cls) => `<span class="grid ${cls} shrink-0 place-items-center rounded-full bg-sea text-white" aria-hidden="true"><span class="text-[11px] font-semibold">${esc(two)}</span></span>`;
    el.innerHTML = `<button type="button" class="user-chip" data-menu-trigger aria-haspopup="menu" aria-expanded="false">${face('size-7')}<span class="person hidden max-w-40 truncate text-sm font-medium sm:block">${me.demo ? 'Demo' : esc(name)}</span><span class="sr-only sm:hidden">Account menu</span>${icon('chevron-down', 'chevron hidden size-4 shrink-0 text-ice/50 transition-transform sm:block')}</button>
      <div class="menu account-menu absolute top-full right-0 z-50 mt-2" role="menu" aria-label="Account" tabindex="-1" data-menu-panel hidden>
        <div class="flex items-center gap-3 px-4 py-3.5">${face('size-9')}<div class="min-w-0"><p class="person truncate text-sm font-semibold">${esc(name)}</p><p class="text-xs text-ice/55">${me.demo ? 'Nothing you change is kept.' : 'Signed in'}</p></div></div>
        <div class="h-px bg-ice/[0.08]" role="separator"></div><div class="p-1.5"><button type="button" role="menuitem" class="menu-item" data-sign-out>${icon('log-out', 'size-4 text-ice/50')}Sign out</button></div>
      </div>`;
    initMenu(el);
    el.addEventListener('click', (e) => { if (e.target.closest('[data-sign-out]')) { session.clear(); notice.leave(me.demo ? 'You left the demo.' : 'You’re signed out.'); location.href = colorMode.carry('login.html'); } });
  })();

  /* ══ The board ═══════════════════════════════════════════════════════════ */
  const saved = store.get(LAYOUT_KEY);
  const noneNote = () => { $('[data-board-none]').hidden = board.items.length > 0; };
  const board = new Board(root, { cards: CARDS, order: CARD_ORDER, saved, onChange: (s) => { store.set(LAYOUT_KEY, s); noneNote(); lockMark(); if (viewOpen()) viewItems(); } });
  $('[data-view-icon]').innerHTML = icon('settings-2', 'size-4 text-foam');
  $('[data-board-fit]', tools).innerHTML = icon('maximize'); $('[data-board-reset]', tools).innerHTML = icon('rotate-ccw');
  function lockMark() { const b = $('[data-lock]', tools), label = board.locked ? 'Unlock layout' : 'Lock layout'; b.innerHTML = icon(board.locked ? 'lock' : 'lock-open'); b.classList.toggle('is-on', board.locked); b.dataset.tip = label; b.setAttribute('aria-label', label); }
  board.onOpen = (id) => { Object.entries(CARDS).forEach(([k, c]) => { const b = $('[data-expand]', c.el), on = k === id; b.innerHTML = icon(on ? 'minimize-2' : 'maximize-2'); b.dataset.tip = on ? 'Back to the board' : 'Expand'; b.setAttribute('aria-label', on ? 'Back to the board' : `Expand ${c.title}`); c.el.inert = !!id && !on; }); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && board.open && !document.querySelector('dialog[open]')) { const id = board.open; board.expand(null); $('[data-expand]', card(id)).focus(); } });

  /* ══ Commands ════════════════════════════════════════════════════════════ */
  function aim(animate = true) { for (const id of ['sss', 'sbp', 'mag', 'vessel']) charts[id].fit(home(id), { animate }); if (cur()?.live && db.follow) charts.vessel.goTo({ ...where(), s: 62 }, { animate }); }
  function openProject(id) {
    db.current = id || null; db.scope = 'project';   // closed: nothing to show, so every card is empty until All released or a project is picked
    db.logRun = 'all'; db.logType = 'all'; db.follow = true; $('[data-follow]').setAttribute('aria-pressed', 'true'); Object.assign(sail, { s: 1.35, lane: 3, dir: 1 }); newest = 0; hot = null;
    part('sss', 'foot').dataset.key = ''; part('prog', 'fill').innerHTML = ''; refresh(); aim(); if (id) for (const k of ['sss', 'sbp', 'mag']) if (has(cur(), k)) revealLayer(k);
  }
  function start(kind) {
    const prj = cur(); if (!prj || runOf(prj, kind)) return; const busy = prj.runs.some((r) => r.state === 'running'), r = run(kind, 0, busy ? 'queued' : 'running'); prj.runs.push(r); if (!busy) pushEntries(prj, r); db.logRun = 'all'; refresh(); if (busy) toast(`${WORKFLOWS[kind].name} starts when the one before it is done.`);
  }
  function finish(prj, r) {
    r.state = 'done'; r.p = 1; pushEntries(prj, r); const next = prj.runs.find((x) => x.state === 'queued'); if (next) { next.state = 'running'; pushEntries(prj, next); }
    if (prj !== cur()) return; refresh(); if (r.kind !== 'pos') { const c = charts[r.kind]; if (!c.touched || r.kind !== 'sbp') c.fit(home(r.kind)); if (r.kind !== 'sbp') revealLayer(r.kind); } toast(`${WORKFLOWS[r.kind].name} is done.`, { tone: 'success' });
  }

  const dialog = $('[data-new-project]'), nameField = $('#project-name'), nameError = $('#project-name-error');
  const bad = (on) => { nameField.setAttribute('aria-invalid', String(on)); nameError.classList.toggle('hidden', !on); };
  const newProject = () => { nameField.value = ''; bad(false); dialog.showModal(); nameField.focus(); };
  $('form', dialog).addEventListener('submit', (e) => { e.preventDefault(); const name = nameField.value.trim(); if (!name) { bad(true); nameField.focus(); return; } const id = `p${Date.now()}`; db.projects.push(project({ id, name, survey: 'b' })); dialog.close(); openProject(id); regain('[data-card="proc"] [data-run]', PROJECT); toast('Project created. Run a process to begin.', { tone: 'success' }); });
  nameField.addEventListener('input', () => bad(false)); $('[data-cancel]', dialog).addEventListener('click', () => dialog.close()); dialog.addEventListener('pointerdown', (e) => { if (e.target === dialog) dialog.close(); });

  // A button often goes away with what it starts. The focus then moves to the first of these that is there, so the keyboard keeps its place
  const regain = (...spots) => { if (document.activeElement?.getClientRects().length && document.activeElement !== document.body) return; spots.map((sel) => $(sel)).find((el) => el?.getClientRects().length)?.focus({ preventScroll: true }); };
  const PROJECT = '[data-project-menu] [data-menu-trigger]';

  document.addEventListener('click', (e) => {
    const t = (sel) => e.target.closest(sel), host = t('.card')?.dataset.card; let b;
    if ((b = t('[data-open]'))) { projectMenu.close({ restoreFocus: true }); if (b.dataset.open !== (db.current || '')) openProject(b.dataset.open); regain(PROJECT); }
    else if (t('[data-new]')) { projectMenu.close(); newProject(); }
    else if ((b = t('[data-run]'))) { const kind = b.dataset.run; start(kind); regain(host === 'proc' ? `[data-log="${kind}"]` : `[data-card="${host}"] [data-expand]`, PROJECT); }
    else if ((b = t('[data-log]'))) { db.logRun = db.logRun === b.dataset.log ? 'all' : b.dataset.log; db.logType = 'all'; board.show('log'); processes(); log(); $(`[data-log="${b.dataset.log}"]`)?.focus({ preventScroll: true }); }
    else if ((b = t('[data-log-type]'))) { db.logType = b.dataset.logType; log(); }
    else if ((b = t('[data-place]'))) showPlace(b.dataset.place);
    else if ((b = t('[data-eye]'))) { const id = b.dataset.eye; db.off.has(id) ? db.off.delete(id) : db.off.add(id); refresh(); }
    else if (t('[data-connect]')) { const prj = cur(); prj.live = true; refresh(); setFollow(true); regain('[data-follow]', PROJECT); toast('Vessel feed connected.', { tone: 'success' }); }
    else if ((b = t('[data-expand]'))) board.expand(b.closest('.card').dataset.card);
    else if ((b = t('[data-hide]'))) { const id = b.closest('.card').dataset.card; board.hide(id); toast(`${CARDS[id].title} is hidden. Bring it back from View.`); $('[data-view-menu] [data-menu-trigger]').focus({ preventScroll: true }); }
    else if (t('[data-toggle-all]')) { board.shown.size === CARD_ORDER.length ? board.hideAll() : board.showAll(); if (viewOpen()) viewItems(); }
    else if ((b = t('[data-toggle]'))) { const id = b.dataset.toggle; board.shown.has(id) ? board.hide(id) : board.show(id); if (viewOpen()) viewItems(); }
    else if (t('[data-lock]')) { board.setLocked(!board.locked); toast(board.locked ? 'Layout locked. Cards stay where they are.' : 'Layout unlocked. Drag a card by its header.'); }
    else if (t('[data-board-fit]')) { viewMenu.close({ restoreFocus: !tools.contains(e.target) }); board.fit(); }
    else if (t('[data-board-reset]')) { viewMenu.close({ restoreFocus: !tools.contains(e.target) }); board.reset(); toast('Layout reset.'); }
    else if ((b = t('[data-scope]')) && b.dataset.scope !== db.scope) { db.scope = b.dataset.scope; refresh(); charts.sss.fit(home('sss')); }
  });
  document.addEventListener('input', (e) => {
    if (e.target.matches('[data-conf]')) { db.minConf = +e.target.value; mosaicFoot(); charts.sss.draw(); }
    if (e.target.matches('[data-opacity]')) { db.opacity = +e.target.value; e.target.style.setProperty('--value', `${((db.opacity - 10) / 90) * 100}%`); e.target.nextElementSibling.textContent = `${db.opacity}%`; charts.sss.draw(); }
  });
  document.addEventListener('change', (e) => { if (e.target.matches('[data-log-run]')) { db.logRun = e.target.value; processes(); log(); } });
  colorMode.subscribe(() => requestAnimationFrame(() => { drawProfile(); }));

  /* ══ Draw everything that follows the store ══════════════════════════════ */
  function maps() {
    const prj = cur(), sss = visible('sss').length > 0, sbp = visible('sbp').length > 0, mag = visible('mag').length > 0, hiddenLayer = (k) => layers(k).length && !visible(k).length;
    const off = (k) => (hiddenLayer(k) ? { title: 'Layer hidden', text: 'Turn it on again in Layers.' } : null);
    empty('vessel', { on: !prj?.live, title: 'No live position yet', text: prj ? 'Connect the feed to follow the vessel here.' : 'The vessel shows here once its GNSS reports in.', action: prj ? act(`${icon('radio-tower', 'size-3.5')}Connect vessel feed`, 'data-connect') : '' });
    empty('sss', { on: !sss, title: 'No mosaic yet', text: 'XTF lines are stitched into one picture of the seabed.', action: hiddenLayer('sss') ? '' : runAct('sss'), sketch: SKETCH.sss, ...off('sss') });
    empty('sbp', { on: !sbp, title: 'No sub-bottom lines yet', text: 'Coda lines show what lies under the seabed.', action: hiddenLayer('sbp') ? '' : runAct('sbp'), sketch: SKETCH.sbp, ...off('sbp') });
    empty('mag', { on: !mag, title: 'No magnetometer track yet', text: 'Maggy lines rise wherever there is iron.', action: hiddenLayer('mag') ? '' : runAct('mag'), sketch: SKETCH.mag, ...off('mag') });
    charts.vessel.setLive(!!prj?.live); charts.sss.setLive(sss); charts.sbp.setLive(sbp); charts.mag.setLive(mag); for (const k of ['sss', 'sbp', 'mag']) { const n = layers(k).length; setCount(k, n > 1 ? n : 0, `${n} layers`); }
    part('vessel', 'foot').hidden = !prj?.live; mosaicFoot(); magFoot(); subBottom(); Object.values(charts).forEach((c) => c.draw());
  }
  function refresh() { header(); maps(); readings(); positioning(); progress(); processes(); log(); layerList(); }

  /* ══ Time ════════════════════════════════════════════════════════════════ */
  let last = performance.now();
  setInterval(() => {   // ten times a second: the process that runs
    const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000); last = now; if (document.hidden) return;
    for (const prj of db.projects) { const r = prj.runs.find((x) => x.state === 'running'); if (!r) continue; const before = prj.runs.reduce((a, x) => a + x.entries.length, 0), ready = Math.floor(r.p * 12); r.p = Math.min(1, r.p + dt / (WORKFLOWS[r.kind].seconds * (r.slow || 1))); pushEntries(prj, r); if (r.p >= 1) { finish(prj, r); continue; } if (prj !== cur()) continue; projectStatus(); progress(); processes(); const fresh = prj.runs.reduce((a, x) => a + x.entries.length, 0) !== before; if (fresh) log(); if (r.kind === 'sbp' && Math.floor(r.p * 12) !== ready) { maps(); layerList(); } else if (r.kind !== 'pos' && !has(prj, r.kind)) { const b = $('.card-empty-busy', card(r.kind)); if (b) b.lastChild.textContent = `Running, ${Math.round(r.p * 100)}%`; } }
  }, 100);
  // The vessel sails on the screen's own clock, so it glides: thirty drawings a second, and only while its map can be seen
  let drawn = performance.now(), inView = true; const pace = reduced() ? 500 : 30;
  new IntersectionObserver((seen) => { inView = seen.at(-1).isIntersecting; }).observe(card('vessel'));
  requestAnimationFrame(function glide() {
    requestAnimationFrame(glide); const now = performance.now(), prj = cur(), dt = Math.min(0.5, (now - drawn) / 1000); if (now - drawn < pace) return; drawn = now; if (!prj?.live) return;
    const sv = SURVEYS[prj.survey], l = sv.lanes[sail.lane], c = charts.vessel; sail.sog = 4.2 + (noise(now / 9000, 3) - 0.5) * 0.5; sail.drift = (noise(now / 7000, 12) - 0.5) * 0.006;
    sail.s += sail.dir * sail.sog * 0.000514 * dt * 5;                                             // five times real speed, so the movement shows
    if (sail.s > l.to || sail.s < l.from) { sail.dir *= -1; sail.lane = (sail.lane + 1) % sv.magLines.length; sail.s = clamp(sail.s, sv.lanes[sail.lane].from, sv.lanes[sail.lane].to); }
    if (!inView || (board.open && board.open !== 'vessel')) return;
    if (db.follow && !c.flying && !c.canvas.classList.contains('is-panning')) { const p = where(), k = 1 - Math.exp(-dt / 0.45); c.view.x += (p.x - c.view.x) * k; c.view.y += (p.y - c.view.y) * k; }
    c.draw();
  });
  setInterval(() => { const prj = cur(); if (document.hidden || !prj?.live) return; prj.age = (prj.age + 1) % 3; if (!prj.age) { gnss.hdop = clamp(gnss.hdop + (noise(Date.now() / 5000, 44) - 0.5) * 0.14, 0.6, 0.98); gnss.sats = 18 + Math.round(noise(Date.now() / 20000, 8) * 4); gnss.hist.push(gnss.hdop); gnss.hist.shift(); } positioning(); readings(); }, 1000);

  lockMark(); noneNote(); refresh(); aim(false); if (cur()) for (const k of ['sss', 'sbp', 'mag']) revealLayer(k); else revealLayer('sss');
  document.documentElement.classList.add('is-ready');
})();
