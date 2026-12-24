/* ──────────────────────────────────────────────────────────────────────────
   SeabedAI chart: a small canvas map that works offline

   new SeabedAI.Chart(host, { label, link })   fills `host` with a pannable, zoomable chart
     .layers = [(ctx, chart) => …]             drawn over the sea and land, in screen pixels (chart.px(x, y))
     .fit(bounds, { animate })                 bounds in chart km: [x0, y0, x1, y1]
     .zoomBy(factor), .goTo({ x, y, s })       s = pixels per km
     .draw()                                   ask for a redraw (one per frame)

   Chart units are km east and south of the anchor in Sandakan Harbour, on a Mercator grid that is true to scale there.
   Drag pans, the wheel or a pinch zooms, and with the keyboard the arrows pan and + − zoom. Where the board scrolls
   (phones, tablets, short windows) one finger up or down scrolls the page, as anywhere else; sideways, or with two
   fingers, it moves the map. An expanded map takes every touch.

   SeabedAI.link shares the pointer's position between the charts and the sub-bottom profile, so pointing at a spot on
   one shows the same spot on the others.

   Angular: <app-chart> on MapLibre; SeabedAI.link → a CursorService with a signal.
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  const S = window.SeabedAI;
  const LON0 = 118.06, LAT0 = 5.79, RAD = Math.PI / 180, R = 6371.0088 * Math.cos(LAT0 * RAD);
  const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));
  const M0 = merc(LAT0);
  const toXY = (lon, lat) => [(lon - LON0) * RAD * R, (M0 - merc(lat)) * R];
  const toLL = (x, y) => [LON0 + x / R / RAD, (2 * Math.atan(Math.exp(M0 - y / R)) - Math.PI / 2) / RAD];

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ── Colours: the --map-* values in src/styles.css, read again when the colour mode changes ── */
  let INK = null;
  const NAMES = ['sea', 'shoal', 'land', 'coast', 'contour', 'border', 'label', 'label-sea', 'halo', 'signal', 'text', 'ground', 'conf-lo', 'conf-mid', 'conf-hi', 'line'];
  const ink = () => {
    if (!INK) { const cs = getComputedStyle(document.documentElement); INK = Object.fromEntries(NAMES.map((n) => [n, cs.getPropertyValue(`--map-${n}`).trim()])); }
    return INK;
  };

  /* ── Noise: one seeded value-noise field, used for the depths here and the sonar data in data.js ── */
  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const LATTICE = (() => { const r = rng(20261223), a = new Float32Array(65536); for (let i = 0; i < a.length; i++) a[i] = r(); return a; })();
  const at = (ix, iy) => LATTICE[((ix & 255) + (iy & 255) * 256)];
  function noise(x, y = 0) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;       // 0..1
  }
  const fbm = (x, y = 0) => noise(x, y) * 0.55 + noise(x * 2.1 + 17, y * 2.1 + 5) * 0.29 + noise(x * 4.3 + 41, y * 4.3 + 23) * 0.16;

  /* ── The sheet every chart shares: land, borders, and the harbour's depths ── */
  let sheet = null;
  function buildSheet() {
    const unpack = (str) => { let x = 0, y = 0; return str.split(' ').map((p) => { const [dx, dy] = p.split(','); x += +dx; y += +dy; return toXY(x / 10000, y / 10000); }); };
    const trace = (list, close) => { const p = new Path2D(); for (const pts of list) { pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (close) p.closePath(); } return p; };
    const landPts = S.GEO.land.map(unpack);
    const land = trace(landPts, true), borders = trace(S.GEO.borders.map(unpack), false);

    // Depths of the harbour, from the distance to the shore: illustrative, like the survey itself
    const X0 = -9.6, Y0 = -8.4, STEP = 0.08, W = 240, H = 212;
    const mask = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true });
    mask.setTransform(1 / STEP, 0, 0, 1 / STEP, -X0 / STEP, -Y0 / STEP); mask.fill(land, 'nonzero');
    const wet = mask.getImageData(0, 0, W, H).data;
    const segs = [];
    for (const pts of landPts) for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if (Math.max(a[0], b[0]) < X0 - 4 || Math.min(a[0], b[0]) > X0 + W * STEP + 4 || Math.max(a[1], b[1]) < Y0 - 4 || Math.min(a[1], b[1]) > Y0 + H * STEP + 4) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1]; segs.push(a[0], a[1], dx, dy, dx * dx + dy * dy || 1e-9);
    }
    const depth = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (wet[(j * W + i) * 4 + 3] > 127) { depth[j * W + i] = -0.5; continue; }
      const x = X0 + (i + 0.5) * STEP, y = Y0 + (j + 0.5) * STEP; let best = 1e9;
      for (let k = 0; k < segs.length; k += 5) {
        const px = x - segs[k], py = y - segs[k + 1], u = clamp((px * segs[k + 2] + py * segs[k + 3]) / segs[k + 4], 0, 1);
        const ex = px - u * segs[k + 2], ey = py - u * segs[k + 3], d = ex * ex + ey * ey; if (d < best) best = d;
      }
      const d = Math.sqrt(best);
      depth[j * W + i] = Math.max(0.2, 24 * (1 - Math.exp(-d / 1.35)) * (0.72 + 0.56 * fbm(x * 0.55 + 9, y * 0.55 + 3)));
    }
    const depthAt = (x, y) => {
      const fx = (x - X0) / STEP - 0.5, fy = (y - Y0) / STEP - 0.5, i = Math.floor(fx), j = Math.floor(fy);
      if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return 22;
      const u = fx - i, v = fy - j, q = (a, b) => depth[b * W + a];
      return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v;
    };

    // Depth contours (marching squares) and the number on each
    const LEVELS = [5, 10, 15, 20], contours = new Path2D(), marks = [], pick = rng(7);
    for (const lv of LEVELS) for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
      const a = depth[j * W + i], b = depth[j * W + i + 1], c = depth[(j + 1) * W + i + 1], d = depth[(j + 1) * W + i];
      const code = (a > lv) | ((b > lv) << 1) | ((c > lv) << 2) | ((d > lv) << 3); if (code === 0 || code === 15) continue;
      const x = X0 + (i + 0.5) * STEP, y = Y0 + (j + 0.5) * STEP, t = (p, q) => ((lv - p) / (q - p)) * STEP;
      const E = [[x + t(a, b), y], [x + STEP, y + t(b, c)], [x + t(d, c), y + STEP], [x, y + t(a, d)]];
      const on = []; if ((code & 1) !== ((code >> 1) & 1)) on.push(E[0]); if (((code >> 1) & 1) !== ((code >> 2) & 1)) on.push(E[1]); if (((code >> 3) & 1) !== ((code >> 2) & 1)) on.push(E[2]); if ((code & 1) !== ((code >> 3) & 1)) on.push(E[3]);
      for (let k = 0; k + 1 < on.length; k += 2) { contours.moveTo(on[k][0], on[k][1]); contours.lineTo(on[k + 1][0], on[k + 1][1]); }
      if (pick() < 0.02 && marks.every((m) => Math.hypot(m[0] - x, m[1] - y) > 1.5)) marks.push([x, y, lv]);
    }
    return { land, borders, contours, marks, depth, depthAt, X0, Y0, STEP, W, H, tint: {} };
  }
  const getSheet = () => (sheet ||= buildSheet());

  // Shoal water is tinted, as on a paper chart: the shallower, the stronger. Fades out at the edge of the known area.
  function tint(sh) {
    const key = ink().shoal; if (sh.tint[key]) return sh.tint[key];
    const c = Object.assign(document.createElement('canvas'), { width: sh.W, height: sh.H }), g = c.getContext('2d'), img = g.createImageData(sh.W, sh.H);
    const probe = document.createElement('canvas').getContext('2d'); probe.fillStyle = key; probe.fillRect(0, 0, 1, 1); const [r, gg, b, a] = probe.getImageData(0, 0, 1, 1).data;
    for (let j = 0; j < sh.H; j++) for (let i = 0; i < sh.W; i++) {
      const d = sh.depth[j * sh.W + i], k = (j * sh.W + i) * 4, edge = clamp(Math.min(i, j, sh.W - 1 - i, sh.H - 1 - j) / 26, 0, 1);
      img.data[k] = r; img.data[k + 1] = gg; img.data[k + 2] = b; img.data[k + 3] = a * clamp(1 - d / 19, 0, 1) ** 1.25 * edge;
    }
    g.putImageData(img, 0, 0); return (sh.tint[key] = c);
  }

  const PLACES = [ // name, lon, lat, smallest and largest pixels per km it shows at, kind
    ['Sandakan', 118.117, 5.845, 0.9, 400, 'town'], ['Batu Sapi', 118.068, 5.812, 18, 400, 'place'], ['Kampung Bahagia', 118.043, 5.8015, 26, 400, 'place'],
    ['Sandakan Harbour', 118.077, 5.758, 9, 90, 'sea'], ['Sungai Sibuga', 118.0355, 5.822, 45, 400, 'sea'],
    ['MALAYSIA', 102.2, 4.6, 0.06, 0.9, 'land'], ['SABAH', 117.0, 5.35, 0.12, 2.4, 'land'], ['SARAWAK', 113.6, 2.6, 0.12, 1.2, 'land'], ['BRUNEI', 114.65, 4.45, 0.26, 2.4, 'land'], ['INDONESIA', 113.6, -0.9, 0.05, 0.9, 'land'], ['VIETNAM', 108.0, 13.2, 0.06, 0.9, 'land'], ['CAMBODIA', 104.9, 12.6, 0.06, 0.9, 'land'], ['THAILAND', 101.2, 15.2, 0.06, 0.9, 'land'], ['PHILIPPINES', 121.7, 13.0, 0.06, 0.9, 'land'],
    ['Singapore', 103.82, 1.35, 0.14, 4, 'town'], ['Kuala Lumpur', 101.69, 3.14, 0.18, 4, 'town'], ['Kota Kinabalu', 116.07, 5.98, 0.3, 4, 'town'], ['Labuan', 115.24, 5.28, 0.5, 5, 'town'],
    ['South China Sea', 111.4, 7.6, 0.08, 1.4, 'sea'], ['Sulu Sea', 119.9, 8.1, 0.2, 2.4, 'sea'], ['Celebes Sea', 121.4, 3.1, 0.2, 2.4, 'sea'],
  ].map(([name, lon, lat, lo, hi, kind]) => ({ name, p: toXY(lon, lat), lo, hi, kind }));

  /* ── One pointer, every chart ─────────────────────────────────────────── */
  const link = { p: null, from: null, subs: new Set(), set(p, from) { this.p = p; this.from = p ? from : null; this.subs.forEach((fn) => fn(p, from)); } };

  const NICE = [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 3, 5, 10, 20, 50, 100, 200, 300, 500, 1000];
  const MIN_S = 0.09, MAX_S = 700;

  class Chart {
    constructor(host, { label = 'Chart', view = { x: 0, y: 0, s: 30 }, live = true } = {}) {
      this.host = host; this.layers = []; this.view = { ...view }; this.live = live; this.w = 0; this.h = 0;
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'chart-canvas'; this.ctx = this.canvas.getContext('2d');
      host.prepend(this.canvas);
      this.scale = Object.assign(document.createElement('div'), { className: 'scale-bar' }); this.scale.setAttribute('aria-hidden', 'true');
      this.scale.innerHTML = '<span></span><i></i>'; host.append(this.scale);
      this.setLive(live, label);
      new ResizeObserver(() => this.resize()).observe(host);
      S.colorMode?.subscribe(() => { INK = null; this.draw(); });
      document.fonts?.ready.then(() => this.draw());
      link.subs.add(() => { if (this.live) this.draw(); });
      this.bind();
    }
    setLive(live, label) {
      this.live = live; if (label) this.label = label;
      this.canvas.tabIndex = live ? 0 : -1;
      if (live) { this.canvas.setAttribute('role', 'application'); this.canvas.setAttribute('aria-label', `${this.label}. Arrow keys pan, plus and minus zoom.`); this.canvas.removeAttribute('aria-hidden'); }
      else { this.canvas.setAttribute('aria-hidden', 'true'); this.canvas.removeAttribute('role'); }
      this.scale.hidden = !live;
    }
    resize() {
      const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
      const first = !this.w, dpr = Math.min(2, devicePixelRatio || 1);
      // Keep what was fitted in view while the card changes size
      if (!first && this.fitted && !this.touched) { this.w = w; this.h = h; Object.assign(this.view, this.viewFor(this.fitted)); }
      this.w = w; this.h = h; this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr); this.dpr = dpr;
      if (first && this.fitted && !this.touched) Object.assign(this.view, this.viewFor(this.fitted));
      this.render();
    }
    px(x, y) { return [(x - this.view.x) * this.view.s + this.w / 2, (y - this.view.y) * this.view.s + this.h / 2]; }
    km(px, py) { return [(px - this.w / 2) / this.view.s + this.view.x, (py - this.h / 2) / this.view.s + this.view.y]; }
    viewFor([x0, y0, x1, y1], pad = Math.min(34, this.w * 0.09)) {
      const s = clamp(Math.min((this.w - pad * 2) / Math.max(1e-3, x1 - x0), (this.h - pad * 2) / Math.max(1e-3, y1 - y0)), MIN_S, MAX_S);
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, s };
    }
    fit(bounds, { animate = true } = {}) { this.fitted = bounds; this.touched = false; if (this.w) this.goTo(this.viewFor(bounds), { animate, keep: true }); }
    goTo(to, { animate = true, keep = false, ms = 900 } = {}) {
      if (!keep) { this.touched = true; }
      this.land(); const from = { ...this.view }, end = { ...from, ...to };
      if (!animate || !this.w || reduced()) { this.view = end; this.draw(); return; }
      const t0 = performance.now(), ratio = Math.log(end.s / from.s); this.flying = true;
      const step = (now) => {
        const t = clamp((now - t0) / ms, 0, 1), e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
        // Zoom evenly, and move so that the target stays on a straight path on screen
        const s = from.s * Math.exp(ratio * e), k = Math.abs(ratio) < 1e-3 ? e : (1 / from.s - 1 / s) / (1 / from.s - 1 / end.s);
        this.view = t === 1 ? end : { x: from.x + (end.x - from.x) * k, y: from.y + (end.y - from.y) * k, s };
        this.render(); if (t < 1) this.flight = requestAnimationFrame(step); else this.flying = false;
      };
      this.flight = requestAnimationFrame(step);
    }
    land() { cancelAnimationFrame(this.flight); this.flying = false; }   // stop where it is
    zoomBy(f, px = this.w / 2, py = this.h / 2, animate = true) {
      const s = clamp(this.view.s * f, MIN_S, MAX_S), [x, y] = this.km(px, py);
      this.goTo({ s, x: x - (px - this.w / 2) / s, y: y - (py - this.h / 2) / s }, { animate, ms: 260 });
    }
    draw() { if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.render(); }); }

    bind() {
      const c = this.canvas, down = new Map(); let pinch = 0, mid = null, moved = 0, start = null, way = 'map';
      const pageScrolls = () => !!c.closest('.board.is-long .card:not(.is-open)');   // the board scrolls under this map
      const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      c.addEventListener('pointerdown', (e) => { if (!this.live || e.button) return; c.setPointerCapture(e.pointerId); down.set(e.pointerId, start = pos(e)); moved = 0; pinch = 0; way = e.pointerType === 'touch' && pageScrolls() ? '' : 'map'; this.land(); });
      // Two fingers are for the map: the page must not scroll or zoom with them
      for (const type of ['touchstart', 'touchmove']) c.addEventListener(type, (e) => { if (this.live && e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
      c.addEventListener('pointermove', (e) => {
        if (!this.live) return; const p = pos(e);
        if (down.has(e.pointerId)) {
          const q = down.get(e.pointerId); down.set(e.pointerId, p);
          if (down.size === 2) {
            const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            if (pinch) { this.view.x -= (m[0] - mid[0]) / this.view.s; this.view.y -= (m[1] - mid[1]) / this.view.s; this.zoomBy(d / pinch, ...m, false); } pinch = d; mid = m; moved = 9; way = 'map';
          } else {
            moved += Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
            if (!way && moved > 3) way = Math.abs(p[0] - start[0]) > Math.abs(p[1] - start[1]) ? 'map' : 'page';   // which way the finger set off
            if (moved > 3 && way === 'map') { c.classList.add('is-panning'); this.touched = true; this.view.x -= (p[0] - q[0]) / this.view.s; this.view.y -= (p[1] - q[1]) / this.view.s; this.draw(); this.panned?.(); }
          }
        }
        if (e.pointerType === 'mouse') { link.set(this.km(...p), this); this.hover?.(p); }
      });
      const up = (e) => { if (down.delete(e.pointerId) && moved <= 3 && e.type === 'pointerup') this.tap?.(pos(e)); if (!down.size) c.classList.remove('is-panning'); pinch = 0; };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      c.addEventListener('pointerleave', () => { if (link.from === this) link.set(null, this); this.hover?.(null); });
      c.addEventListener('wheel', (e) => {
        if (!this.live) return;
        if (pageScrolls() && !e.ctrlKey && !e.metaKey && document.activeElement !== c) return;    // let the page scroll past
        e.preventDefault(); this.zoomBy(Math.exp(-clamp(e.deltaY, -120, 120) * (e.ctrlKey ? 0.01 : 0.0024)), ...pos(e), false);
      }, { passive: false });
      c.addEventListener('dblclick', (e) => { if (this.live) this.zoomBy(2, ...pos(e)); });
      c.addEventListener('keydown', (e) => {
        if (!this.live) return; const d = 60 / this.view.s, { x, y } = this.view;
        const go = { ArrowLeft: { x: x - d }, ArrowRight: { x: x + d }, ArrowUp: { y: y - d }, ArrowDown: { y: y + d } }[e.key];
        if (go) { e.preventDefault(); this.goTo(go, { ms: 160 }); this.panned?.(); } else if (e.key === '+' || e.key === '=') this.zoomBy(1.6); else if (e.key === '-') this.zoomBy(1 / 1.6);
      });
    }

    render() {
      const { ctx, w, h, view: v } = this; if (!w) return;
      const C = ink(), sh = getSheet(), dpr = this.dpr;
      const world = () => ctx.setTransform(v.s * dpr, 0, 0, v.s * dpr, (w / 2 - v.x * v.s) * dpr, (h / 2 - v.y * v.s) * dpr);
      const screen = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      screen(); ctx.globalAlpha = 1; ctx.fillStyle = C.sea; ctx.fillRect(0, 0, w, h);
      const near = clamp((v.s - 3) / 9, 0, 1);
      world(); ctx.lineJoin = 'round';
      if (near) { ctx.globalAlpha = near; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(tint(sh), sh.X0, sh.Y0, sh.W * sh.STEP, sh.H * sh.STEP); ctx.strokeStyle = C.contour; ctx.lineWidth = 1 / v.s; ctx.stroke(sh.contours); ctx.globalAlpha = 1; }
      if (near < 1) { ctx.globalAlpha = 1 - near; ctx.strokeStyle = C.shoal; for (const [lw, a] of [[22, 0.09], [12, 0.13], [5, 0.2]]) { ctx.globalAlpha = a * (1 - near); ctx.lineWidth = lw / v.s; ctx.stroke(sh.land); } ctx.globalAlpha = 1; }
      ctx.strokeStyle = C.coast; ctx.lineWidth = 2.2 / v.s; ctx.stroke(sh.land);
      ctx.fillStyle = C.land; ctx.fill(sh.land, 'nonzero');
      if (v.s < 6) { ctx.strokeStyle = C.border; ctx.lineWidth = 1 / v.s; ctx.setLineDash([3 / v.s, 3 / v.s]); ctx.stroke(sh.borders); ctx.setLineDash([]); }
      screen(); if (this.live) this.names(C, near, sh);
      for (const layer of this.layers) { ctx.save(); layer(ctx, this, C); ctx.restore(); }
      if (this.live && link.p) this.cursor(C);
      if (this.live) this.ruler();
    }
    names(C, near, sh) {
      const { ctx, view: v, w, h } = this; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      if (v.s > 14) { ctx.font = '500 10px "JetBrains Mono", monospace'; for (const [x, y, lv] of sh.marks) { const [px, py] = this.px(x, y); if (px < 8 || py < 8 || px > w - 8 || py > h - 8 || (px < 116 && py > h - 36)) continue; ctx.strokeStyle = C.sea; ctx.lineWidth = 4; ctx.globalAlpha = 0.9; ctx.strokeText(lv, px, py); ctx.globalAlpha = 1; ctx.fillStyle = C['label-sea']; ctx.fillText(lv, px, py); } }
      for (const pl of PLACES) {
        if (v.s < pl.lo || v.s > pl.hi || (this.quiet && pl.kind === 'place')) continue; const [px, py] = this.px(...pl.p); if (px < -40 || py < 9 || px > w + 40 || py > h - 9) continue;
        const caps = pl.kind === 'land', sea = pl.kind === 'sea';
        ctx.font = `${sea ? 'italic 500 11.5px' : caps ? '600 10px' : pl.kind === 'town' ? '600 11.5px' : '500 11px'} Archivo, sans-serif`;
        ctx.letterSpacing = caps ? '1.5px' : sea ? '0.4px' : '0px';
        ctx.fillStyle = sea ? C['label-sea'] : C.label;
        const half = ctx.measureText(pl.name).width / 2 + 4; if (px - half < 0 || px + half > w || (px + half > w - 44 && py < 135)) continue;   // not cut off, and not under the tools
        if (pl.kind === 'town' && v.s < 6) { ctx.beginPath(); ctx.arc(px, py, 2, 0, 7); ctx.fill(); ctx.fillText(pl.name, px, py - 9); } else ctx.fillText(pl.name, px, py);
      }
      ctx.letterSpacing = '0px';
    }
    cursor(C) {
      const { ctx } = this, own = link.from === this; if (own) return; const [x, y] = this.px(...link.p);
      if (x < 0 || y < 0 || x > this.w || y > this.h) return;
      ctx.strokeStyle = C.signal; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + a * 5, y + b * 5); ctx.lineTo(x + a * 11, y + b * 11); } ctx.stroke();
    }
    ruler() {
      const max = Math.min(110, this.w * 0.28), km = NICE.filter((n) => n * this.view.s <= max).pop() || NICE[0];
      const text = km < 1 ? `${km * 1000} m` : `${km} km`, wide = `${(km * this.view.s).toFixed(1)}px`;
      const [label, bar] = this.scale.children; if (label.textContent !== text) label.textContent = text; bar.style.width = wide;
    }
  }

  window.SeabedAI = { ...S, Chart, link, geoTools: { toXY, toLL, noise, fbm, rng, clamp, ink, depthAt: (x, y) => getSheet().depthAt(x, y), reduced } };
})();
