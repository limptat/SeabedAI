/* ──────────────────────────────────────────────────────────────────────────
   Login page (prototype)
   Angular: LoginPageComponent with two Reactive Forms and a view signal
     view = signal<'signin' | 'demo' | 'done'>('signin');
     signin = fb.group({ username: ['', Validators.required], password: ['', Validators.required] });
     demo = fb.group({ role: ['geophysicist' as Role] });
       // type Role = 'geophysicist' | 'hydrographer' | 'positioning' | 'data-manager'
   Sign in → AuthService.signIn(username, password) → router.navigate(['/home'])
   Demo    → AuthService.signInDemo(role)           → router.navigate(['/home'])
   The prototype has no workspace yet: signing in shows the "signed in" view instead.

   The seabed floor (below) is drawn here on two canvases; its colours come from the --floor-* values in
   src/styles.css. Angular: <app-seabed-floor>, this code in a directive started in afterNextRender.

   Prototype only: any username and password sign in, except the password "wrong", which shows the error.
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  /* ── The seabed floor ──────────────────────────────────────────────────────
     The solid ground at the bottom of the sea, seen from just above it. Sand ripples run across the floor in
     fine lines, in perspective, following the gentle rise and fall of the ground, and fade into deep water
     towards the horizon. Light from the surface, far above, moves slowly over the floor as caustics: where it
     crosses a ripple crest, the crest glints. A few flakes of marine snow sink through the water.
     Now and then the sand lifts over something hidden beneath it: the ripples rise and drape over its shape, softly
     lit, and settle back while another rises somewhere else (see "What lies below").
     Everything moves slowly and stays faint, so the panel stays calm behind the headline.
     Two canvases: .floor-lines (the ripples, drawn once for each size and colour mode, then only where
     they lift) and .floor-light (the caustics, the light on what rises and the snow, drawn every frame at low cost). Colours come from the --floor-* values in
     src/styles.css. With reduced motion the floor is drawn once, with one shape risen, and stays still. */
  (function floor() {
    const lines = document.querySelector('canvas.floor-lines');
    const light = document.querySelector('canvas.floor-light');
    if (!lines || !light) return;
    const panel = lines.parentElement;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
    function rng(seed) {
      return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }
    function noiseOf(rnd) {                    // smooth value noise, 0..1
      const P = new Uint8Array(512), V = new Float32Array(256);
      for (let i = 0; i < 256; i++) { P[i] = i; V[i] = rnd(); }
      for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [P[i], P[j]] = [P[j], P[i]]; }
      for (let i = 0; i < 256; i++) P[i + 256] = P[i];
      const n = (x, y) => {
        const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const a = V[P[P[X] + Y]], b = V[P[P[X + 1] + Y]], c = V[P[P[X] + Y + 1]], d = V[P[P[X + 1] + Y + 1]];
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
      };
      return (x, y) => 0.6 * n(x, y) + 0.3 * n(x * 2.1 + 5.3, y * 2.1 - 1.7) + 0.1 * n(x * 4.3 - 2.9, y * 4.3 + 8.1);
    }
    const rnd = rng(7121);                     // the same floor every visit: it is the brand, not a survey
    const noise = noiseOf(rnd);

    /* Colours, from CSS so they follow the mode */
    let C = null;
    function readColours() {
      const cs = getComputedStyle(panel);
      const v = (n, d) => cs.getPropertyValue(n).trim() || d;
      C = {
        line: v('--floor-line', '#E8F2F6'), lineAlpha: parseFloat(v('--floor-line-alpha', '0.2')),
        glint: v('--floor-glint', '#00CCFF'), glintAlpha: parseFloat(v('--floor-glint-alpha', '0.8')),
        wash: parseFloat(v('--floor-wash', '0.05')),
        snow: v('--floor-snow', '#E8F2F6'), snowAlpha: parseFloat(v('--floor-snow-alpha', '0.35')),
        formAlpha: parseFloat(v('--floor-form-alpha', '0.85')),
      };
      const probe = document.createElement('canvas').getContext('2d');
      const rgbOf = (colour) => { probe.fillStyle = colour; return [1, 3, 5].map((i) => parseInt(String(probe.fillStyle).slice(i, i + 2), 16)); };
      C.rgb = rgbOf(C.glint);   // the canvas spells any CSS colour as #rrggbb
    }

    /* The view: a camera just above the floor, looking down over it, so the ripples run up the panel to just below the logo.
       World units: x across, z away from the viewer, y up. Ripples are LAM apart. */
    const CAM = 2.2, LAM = 0.25;
    let W = 0, H = 0, dpr = 1, f = 0, hz = 0, zNear = 0, zFar = 0, ripples = [];
    const ground = (x, z) => 1.6 * (noise(x * 0.09 + 3.1, z * 0.09) - 0.5) + 0.3 * Math.sin(x * 0.21 + z * 0.13);   // the floor's gentle rise and fall
    const screen = (x, z, y) => [W / 2 + (f * x) / z, hz + (f * (CAM - y)) / z];

    function floorEdge() {                       // how far down the panel the last ripples lie: just below the logo
      const b = Math.max(0, ...[...panel.querySelectorAll('img')].map((el) => el.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => r.bottom - panel.getBoundingClientRect().top));
      return b > 0 && b < H * 0.4 ? b + 30 : H * (b > 0 ? 0.3 : 0.15);   // a slim banner: behind the logo
    }
    function layout() {
      W = panel.clientWidth; H = panel.clientHeight;
      dpr = Math.min(2, devicePixelRatio || 1);
      f = H * 0.9;
      zFar = Math.sqrt((f * CAM * LAM) / 3);     // past here two ripples are under 3px apart: deep water takes over
      hz = floorEdge() - (f * CAM) / zFar;       // the horizon itself lies above the last ripple, out of sight
      zNear = (f * CAM) / (H - hz) * 0.85;
      ripples = [];
      for (let k = 0; zNear + k * LAM < zFar; k++) {
        const c = crest(k), pts = [], N = 110;
        const half = ((W / 2 + 40) * (c.zc + LAM * 1.9)) / f;   // wide enough at the furthest a crest wanders back
        for (let i = 0; i <= N; i++) { const x = -half + (2 * half * i) / N, z = c.z(x); pts.push(screen(x, z, ground(x, z))); }
        ripples.push({ pts, z: c.zc, a: c.a, w: c.w });
      }
    }
    function crest(k) {                          // ripple k from the near edge (a fraction lies between two ripples)
      const zc = zNear + k * LAM;
      const fade = 1 - smooth(zFar * 0.45, zFar * 1.1, zc);          // deep water swallows the far floor
      const near = 0.75 + 0.25 * (1 - smooth(zNear, zNear * 3, zc));
      // crests meander together (the noise is shared by neighbours), with a small sway of their own
      const z = (x) => zc + LAM * (2.6 * (noise(x * 0.22 + 9, zc * 0.22) - 0.5) + 0.22 * Math.sin(x * 1.25 + k * 0.9) + 0.18 * (noise(x * 0.9, k * 0.5) - 0.5));
      return { zc, z, a: fade * near, w: zc < zNear * 2 ? 1.1 : 0.9 };
    }

    // The ripples, drawn once: on .floor-lines in the line colour, and as a white mask for the glints
    const mask = document.createElement('canvas');
    function drawRipples() {
      for (const [cv, colour, alpha, widen] of [[lines, C.line, C.lineAlpha, 1], [mask, '#fff', 1, 1.6]]) {
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        const g = cv.getContext('2d');
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = colour;
        for (const r of ripples) {
          if (r.a <= 0.01) continue;
          g.globalAlpha = alpha * r.a; g.lineWidth = r.w * widen;
          g.beginPath();
          r.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
          g.stroke();
        }
      }
    }

    // The caustic light: a web of bright cell edges (tileable), in the glint colour, its strength in the alpha
    const TEX = 256, TILE = 2.4;               // one tile covers TILE world units of floor
    let caustic = null;
    let web = null;                            // the web's strength per texel, worked out once
    function makeWeb() {
      const r = rng(311), cells = [];
      for (let i = 0; i < 18; i++) { const x = r() * TEX, y = r() * TEX; for (const ox of [-TEX, 0, TEX]) for (const oy of [-TEX, 0, TEX]) cells.push(x + ox, y + oy); }
      web = new Uint8ClampedArray(TEX * TEX);
      for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
        let f1 = 1e9, f2 = 1e9;
        for (let i = 0; i < cells.length; i += 2) {
          const dx = x - cells[i], dy = y - cells[i + 1], dd = dx * dx + dy * dy;
          if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
        }
        const edge = Math.sqrt(f2) - Math.sqrt(f1);               // small near a cell's edge
        web[y * TEX + x] = Math.round(255 * (0.16 + 0.84 * Math.exp(-edge / 5.5)));
      }
    }
    function makeCaustic() {
      if (!web) makeWeb();
      const cv = Object.assign(document.createElement('canvas'), { width: TEX, height: TEX });
      const g = cv.getContext('2d'), img = g.createImageData(TEX, TEX), d = img.data;
      g.fillStyle = C.glint;                     // the canvas spells any CSS colour as #rrggbb (CSS may give #0cf)
      const hex = String(g.fillStyle).replace('#', ''), rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
      for (let i = 0, k = 0; i < web.length; i++, k += 4) { d[k] = rgb[0]; d[k + 1] = rgb[1]; d[k + 2] = rgb[2]; d[k + 3] = web[i]; }
      g.putImageData(img, 0, 0);
      caustic = { a: litA.getContext('2d').createPattern(cv, 'repeat'), b: litB.getContext('2d').createPattern(cv, 'repeat') };
    }

    // Marine snow: a few flakes sinking slowly, nearer ones larger and quicker
    let snow = [];
    function makeSnow() {
      const r = rng(99), count = Math.round(clamp((W * H) / 16000, 18, 70));
      snow = Array.from({ length: count }, () => {
        const near = r() ** 2;
        return { x: r() * W, y: r() * H, s: 0.5 + near * 1.3, v: 4 + near * 9, a: 0.3 + 0.7 * r(), ph: r() * 6.28, sw: 3 + r() * 6 };
      });
    }

    // One frame of light: the caustic web laid on the floor in perspective, band by band, in two layers drifting
    // across each other (their product shimmers); then kept only where it meets a ripple crest
    const litA = document.createElement('canvas'), litB = document.createElement('canvas');
    const litC = document.createElement('canvas');           // the finished light: wash and glints together
    let lightAge = 0;
    function layLight(cv, pat, du, dv) {
      const l = cv.getContext('2d');
      l.setTransform(dpr, 0, 0, dpr, 0, 0);
      l.clearRect(0, 0, W, H);
      const yTop = hz + (f * CAM) / zFar, BAND = 6;
      for (let y0 = Math.floor(yTop); y0 < H; y0 += BAND) {
        const y1 = Math.min(H, y0 + BAND), z0 = (f * CAM) / (y0 - hz), z1 = (f * CAM) / (y1 - hz);
        const z = (z0 + z1) / 2, s = (f * TILE) / (z * TEX);        // screen px per texel, across
        const v0 = (z0 / TILE + dv) * TEX, v1 = (z1 / TILE + dv) * TEX, dy = (y1 - y0) / (v1 - v0);
        pat.setTransform(new DOMMatrix([s, 0, 0, dy, W / 2 - (f / z) * TILE * du, y0 - dy * v0]));
        l.fillStyle = pat;
        l.fillRect(0, y0, W, y1 - y0);
      }
      l.setTransform(1, 0, 0, 1, 0, 0);
    }
    function drawLight(t) {
      const g = light.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      g.clearRect(0, 0, light.width, light.height);
      if (!caustic) return;
      if (!still && lightAge++ % 2) { g.drawImage(litC, 0, 0); return; }   // it moves so slowly that every other frame is enough
      layLight(litA, caustic.a, 0.05 * t, 0.032 * t);              // world units per second
      layLight(litB, caustic.b, 0.37 - 0.037 * t, 0.21 + 0.046 * t);
      const l = litA.getContext('2d');
      l.globalCompositeOperation = 'destination-in'; l.drawImage(litB, 0, 0);
      const c = litC.getContext('2d');
      c.globalAlpha = 1; c.clearRect(0, 0, litC.width, litC.height);
      c.globalAlpha = C.wash; c.drawImage(litA, 0, 0);               // a faint wash of light over the floor
      l.drawImage(mask, 0, 0);                                         // glints: the light, only on the crests
      l.globalCompositeOperation = 'source-over';
      c.globalAlpha = C.glintAlpha; c.drawImage(litA, 0, 0);
      g.drawImage(litC, 0, 0);
    }
    function drawSnow(t) {
      const g = light.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = C.snow;
      for (const p of snow) {
        const y = (p.y + p.v * t) % (H + 10) - 5, x = p.x + Math.sin(t * 0.3 + p.ph) * p.sw;
        g.globalAlpha = C.snowAlpha * p.a * (0.35 + 0.65 * smooth(0, H * 0.25, y));   // thinner high up
        g.beginPath(); g.arc(x, y, p.s, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
    }

    /* What lies below: every few seconds, somewhere on the floor, the sand lifts over something hidden beneath it. The
       ripples themselves rise and drape over its shape, finer lines appear between them, softly lit, a light passes
       over, and it all settles back flat while another rises somewhere else. Five shapes take turns: a knoll, a ridge
       (a buried pipeline), a pair of mounds, a hull and a pockmark. Nothing is laid on top of the floor: no labels, no
       boxes, no markers. The places come from a fixed seed and repeat, clear of the logo and the words. */
    const EVERY = 3.4, RISE = 3, HOLD = 1.8, SINK = 3.4, LIFE = RISE + HOLD + SINK;   // seconds at SPEED 1 (see Run)
    const PLACES = 20;                                       // then round again
    const ease = (v) => { const t = clamp(v); return t * t * t * (t * (6 * t - 15) + 10); };
    const bell = (v, w) => Math.exp(-((v / w) ** 2));
    const along = (u, v, a) => [u * Math.cos(a) + v * Math.sin(a), v * Math.cos(a) - u * Math.sin(a)];
    const SHAPES = [                                         // height 0..1 over a disc: u across, v away from the viewer
      { h: 0.27, at: (u, v) => 0.9 * bell(Math.hypot(u + 0.08, v), 0.5) + 0.22 * bell(Math.hypot(u - 0.45, v + 0.15), 0.3) },
      { h: 0.15, at: (u, v) => { const [l, d] = along(u, v, 0.55); return bell(d, 0.2) * (1 - smooth(0.5, 0.95, Math.abs(l))); } },
      { h: 0.24, at: (u, v) => 0.95 * bell(Math.hypot(u + 0.36, v - 0.12), 0.36) + 0.66 * bell(Math.hypot(u - 0.36, v + 0.14), 0.32) },
      { h: 0.22, at: (u, v) => { const [l, d] = along(u, v, -0.35); return 0.72 * Math.exp(-((l / 0.66) ** 4)) * bell(d, 0.27) + 0.28 * bell(l - 0.22, 0.2) * bell(d, 0.2); } },
      { h: 0.19, at: (u, v) => { const q = Math.hypot(u, v); return 0.8 * bell(q - 0.54, 0.2) - 0.55 * bell(q, 0.34); } },
    ];
    const formCv = document.createElement('canvas');
    const fadeAt = (z) => 1 - smooth(zFar * 0.45, zFar * 1.1, z);   // deep water swallows the far floor
    const rgba = (a) => `rgba(${C.rgb[0]},${C.rgb[1]},${C.rgb[2]},${a})`;
    let avoid = [];                                          // the logo and the words
    let places = null;
    const up = new Set();                                    // the places where the ripples are lifted now
    function measureAvoid() {
      const p = panel.getBoundingClientRect(), m = 14;
      avoid = [...panel.querySelectorAll('img, h1, p')].map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
        .map((r) => [r.left - p.left - m, r.top - p.top - m, r.right - p.left + m, r.bottom - p.top + m]);
      up.forEach((q) => { lift(lines, q, 0); lift(mask, q, 0); });
      up.clear(); places = null;
    }
    const heightAt = (p, x, z) => {                          // world units of lift at full height
      const u = (x - p.x) / p.Rx, v = (z - p.z) / p.Rz, q = Math.hypot(u, v);
      return q >= 1 ? 0 : p.A * p.shape.at(u, v) * smooth(1, 0.72, q);
    };
    function spread(p, q) {                                  // the box on screen that holds the shape out to q of its radius
      let [l, t, r, b] = [1e9, 1e9, -1e9, -1e9];
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        if (Math.hypot(i, j) > 4.2) continue;
        const x = p.x + (p.Rx * q * i) / 4, z = p.z + (p.Rz * q * j) / 4, gy = ground(x, z);
        for (const y of [gy, gy + heightAt(p, x, z)]) { const [a, c] = screen(x, z, y); l = Math.min(l, a); r = Math.max(r, a); t = Math.min(t, c); b = Math.max(b, c); }
      }
      return [Math.floor(l) - 3, Math.floor(t) - 3, Math.ceil(r) + 3, Math.ceil(b) + 3];
    }
    const meet = (a, b, m = 0) => a[2] + m > b[0] && a[0] - m < b[2] && a[3] + m > b[1] && a[1] - m < b[3];
    function makePlaces() {
      const r = rng(2611), back = Math.ceil(LIFE / EVERY);     // how many others can be up at the same time
      places = [];
      for (let k = 0; k < PLACES; k++) {
        const shape = SHAPES[k % SHAPES.length];
        let hit = null;
        for (let tries = 0; tries < 600 && !hit; tries++) {
          const fr = 0.15 + 0.47 * r(), z = 1 / (1 / zFar + ((H - hz) / (f * CAM) - 1 / zFar) * fr);   // even steps down the screen
          const x = ((W * (0.06 + 0.88 * r()) - W / 2) * z) / f;
          const R = Math.min(1.5, (0.23 * W * z) / f) * (0.85 + 0.25 * r()) * (tries < 200 ? 1 : tries < 400 ? 0.6 : 0.4);   // smaller where there's little room
          const p = { shape, x, z, Rx: R, Rz: Math.min(R * 0.8, z * 0.3), A: shape.h * R, a: 0.4 + 0.6 * fadeAt(z) };
          const [cx, cy] = screen(x, z, ground(x, z)), half = (0.6 * f * R) / z;   // a quick look first, then the real outline
          if (cx - half < 0 || cx + half > W || avoid.some((b) => meet([cx - half, cy - 2, cx + half, cy + 2], b))) continue;
          const core = spread(p, 0.75);
          if (core[0] < 4 || core[2] > W - 4 || core[1] < 2 || core[3] > H * 0.86 || avoid.some((b) => meet(core, b))) continue;
          p.box = spread(p, 1);
          p.box = [Math.max(0, p.box[0]), Math.max(0, p.box[1]), Math.min(W, p.box[2]), Math.min(H, p.box[3])];
          const others = [];
          for (let q = 1; q <= back; q++) { others.push(places[k - q]); if (k + q >= PLACES) others.push(places[k + q - PLACES]); }
          if (others.some((q) => q && meet(p.box, q.box, tries < 200 ? W * 0.05 : 0))) continue;
          hit = p;
        }
        places.push(hit);
      }
    }
    // The ripples that cross a place, and the finer lines between them, far to near, each with how far it lifts
    function rowsOf(p) {
      if (p.rows) return p.rows;
      p.rows = [];
      const [l, t, r, b] = p.box, last = Math.ceil((zFar - zNear) / LAM) - 1;
      const fine = Math.round(clamp((f * CAM * LAM) / (p.z * p.z) / 6.5, 1, 8));   // lines about 6px apart, near or far
      for (let n = last * fine; n >= 0; n--) {
        const c = crest(n / fine), own = n % fine === 0;       // own: one of the floor's own ripples
        if (c.zc >= zFar || (!own && Math.abs(c.zc - p.z) > p.Rz + LAM * 2)) continue;
        const N = Math.ceil((r - l) / 5), pts = [];
        const xl = ((l - 12 - W / 2) * c.zc) / f, xr = ((r + 12 - W / 2) * c.zc) / f, m = 1 + (LAM * 2) / c.zc;
        const from = xl < 0 ? xl * m : xl / m, to = xr > 0 ? xr * m : xr / m;
        const lit = new Float32Array(17);                    // how brightly each stretch is lit: by how far it stands out
        let seen = false, lifts = false;
        for (let i = 0; i <= N; i++) {
          const x = from + ((to - from) * i) / N, z = c.z(x), [sx, sy] = screen(x, z, ground(x, z)), up = heightAt(p, x, z), d = (f * up) / z;
          if (sy > t - 3 && sy < b + 3) seen = true;
          if (Math.abs(d) > 0.2) lifts = true;
          const q = Math.round((16 * (sx - l)) / (r - l));
          if (q >= 0 && q <= 16) lit[q] = Math.max(lit[q], smooth(0.04, 0.6, Math.abs(up) / p.A));
          pts.push([sx, sy, d]);
        }
        if ((own && seen) || lifts) p.rows.push({ pts, own, lit, lifts, a: c.a, w: c.w });
      }
      return p.rows;
    }
    function drape(g, rows, amp, stroke) {                   // draw rows lifted by amp; what stands in front hides what is behind
      for (const row of rows) {
        g.beginPath();
        row.pts.forEach(([x, y, d], i) => { const yy = y - Math.max(0, d) * amp; i ? g.lineTo(x, yy) : g.moveTo(x, yy); });
        for (let i = row.pts.length - 1; i >= 0; i--) g.lineTo(row.pts[i][0], row.pts[i][1]);
        g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fill();
        g.globalCompositeOperation = 'source-over';
        stroke(row);
        g.beginPath();
        row.pts.forEach(([x, y, d], i) => (i ? g.lineTo(x, y - d * amp) : g.moveTo(x, y - d * amp)));
        g.stroke();
      }
    }
    function lift(cv, p, amp) {                              // redraw the floor's own ripples inside one place, lifted
      const g = cv.getContext('2d'), [l, t, r, b] = p.box, glints = cv === mask;
      g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.beginPath(); g.rect(l, t, r - l, b - t); g.clip(); g.clearRect(l, t, r - l, b - t);
      g.lineJoin = 'round'; g.strokeStyle = glints ? '#fff' : C.line;
      drape(g, rowsOf(p).filter((q) => q.own), amp, (row) => { g.globalAlpha = (glints ? 1 : C.lineAlpha) * row.a; g.lineWidth = row.w * (glints ? 1.6 : 1); });
      g.restore();
    }
    function active(t) {
      if (!places) makePlaces();
      const out = [], k = Math.floor(t / EVERY);
      for (let n = Math.max(0, k - Math.ceil(LIFE / EVERY)); n <= k; n++) {
        const p = places[n % PLACES], age = t - n * EVERY;
        if (p && age < LIFE) out.push({ p, age, amp: ease(age / RISE) * (1 - ease((age - RISE - HOLD) / SINK)) });
      }
      return out;
    }
    function moveFloor(now) {
      const fresh = still || lightAge % 2 === 0;               // the glints are about to be worked out again
      for (const p of [...up]) if (!now.some((q) => q.p === p)) { lift(lines, p, 0); lift(mask, p, 0); p.drawn = p.glints = 0; up.delete(p); }
      for (const { p, amp } of now) {                          // only what has moved since it was last drawn
        if (p.drawn !== amp) { lift(lines, p, amp); p.drawn = amp; }
        if (fresh && p.glints !== amp) { lift(mask, p, amp); p.glints = amp; }
        up.add(p);
      }
    }
    function drawForms(now) {                                // the light on what has risen
      const g = light.getContext('2d'), c = formCv.getContext('2d');
      for (const { p, age, amp } of now) {
        const glow = smooth(0.1, RISE * 0.9, age) * (1 - smooth(RISE + HOLD, LIFE - 0.3, age)) * p.a * C.formAlpha;
        if (glow <= 0.01) continue;
        const [l, t, r, b] = p.box, w = r - l, h = b - t, box = [l * dpr, t * dpr, w * dpr, h * dpr];
        const [cx, cy] = screen(p.x, p.z, ground(p.x, p.z) + p.A * 0.35 * amp), rx = (f * p.Rx) / p.z, ry = Math.min(rx, (f * CAM * p.Rz) / (p.z * p.z));
        c.save(); c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.beginPath(); c.rect(l, t, w, h); c.clip(); c.clearRect(l, t, w, h);
        // The draped lines, lit where they stand out from the floor, with a light passing slowly over them
        const at = -0.2 + (1.4 * age) / LIFE;
        c.lineJoin = 'round';
        drape(c, rowsOf(p).filter((q) => q.lifts), amp, (row) => {
          const paint = c.createLinearGradient(l, 0, r, 0);
          row.lit.forEach((v, q) => paint.addColorStop(q / 16, rgba(v * (0.4 + 0.6 * bell(q / 16 - at, 0.3)))));
          c.strokeStyle = paint; c.globalAlpha = row.own ? 1 : 0.7; c.lineWidth = row.own ? 1.1 : 0.8;
        });
        // And a pool of light on the sand
        c.globalCompositeOperation = 'destination-over'; c.globalAlpha = 0.12;
        c.translate(cx, cy); c.scale(1, ry / rx);
        const pool = c.createRadialGradient(0, 0, 0, 0, 0, rx);
        for (const [q, a] of [[0, 1], [0.3, 0.7], [0.6, 0.25], [0.9, 0]]) pool.addColorStop(q, rgba(a));
        c.fillStyle = pool; c.fillRect(-rx, -rx, 2 * rx, 2 * rx);
        c.restore();
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = glow; g.drawImage(formCv, ...box, ...box);
      }
      g.globalAlpha = 1;
    }
    function stillTime() {                                   // reduced motion: one shape fully risen, others on their way
      if (!places) makePlaces();
      for (let k = 2; k < PLACES; k++) if (places[k] && places[k - 1] && places[k].x > 0 && places[k].z < zNear + (zFar - zNear) * 0.35) return k * EVERY + RISE + 0.6;
      return 2 * EVERY + RISE + 0.6;
    }

    /* Run */
    const SPEED = 1.3;                                       // the whole floor: light, shapes and snow. 1 is the original pace
    let raf = 0, t0 = performance.now();
    const clock = (now) => ((now - t0) / 1000) * SPEED;
    function build() {
      readColours();
      layout();
      if (W < 40 || H < 40) return;
      up.clear(); drawRipples();
      light.width = lines.width; light.height = lines.height;
      litA.width = litB.width = litC.width = lines.width; litA.height = litB.height = litC.height = lines.height; lightAge = 0;
      formCv.width = lines.width; formCv.height = lines.height;
      makeCaustic(); makeSnow(); measureAvoid();
      draw(still ? stillTime() : clock(performance.now()));
    }
    function draw(t) { const now = active(t); moveFloor(now); drawLight(t); drawForms(now); drawSnow(t); }
    function frame(now) { draw(clock(now)); raf = requestAnimationFrame(frame); }

    build();
    if (!still) raf = requestAnimationFrame(frame);
    document.fonts?.ready.then(() => { measureAvoid(); if (still) draw(stillTime()); });   // the words may move once the fonts load
    panel.classList.add('is-ready');

    // Colour mode: recolour the floor where it is
    window.SeabedAI?.colorMode?.subscribe(() => requestAnimationFrame(() => { build(); }));
    // A new size: lay the floor out again (after the window settles)
    let size = [panel.clientWidth, panel.clientHeight], timer = 0;
    new ResizeObserver(() => {
      const now = [panel.clientWidth, panel.clientHeight];
      if (Math.abs(now[0] - size[0]) < 2 && Math.abs(now[1] - size[1]) < 2) return;
      size = now; clearTimeout(timer); timer = setTimeout(build, 200);
    }).observe(panel);
  })();

  /* ── Views ──────────────────────────────────────────────────────────────── */
  const { ROLE_LABEL, session } = window.SeabedAI;
  const views = Object.fromEntries([...document.querySelectorAll('[data-view]')].map((el) => [el.dataset.view, el]));

  function show(name, { focus = true } = {}) {
    Object.entries(views).forEach(([key, el]) => { el.hidden = key !== name; });
    // Move focus to the new view's heading, so keyboard and screen-reader users land on it
    if (focus) views[name].querySelector('[data-view-heading]')?.focus();
  }

  /* ── Sign in ─────────────────────────────────────────────────────────── */
  const form = document.querySelector('[data-signin-form]');
  const fields = { username: form.elements.username, password: form.elements.password };
  const formError = form.querySelector('[data-form-error]');
  const submitBtn = form.querySelector('[data-submit]');
  const caps = form.querySelector('[data-caps]');
  let touched = false;

  const MESSAGES = { username: 'Enter your username.', password: 'Enter your password.' };
  const invalid = (name) => !fields[name].value.trim();

  function showFieldError(name, on) {
    const el = form.querySelector(`[data-error="${name}"]`);
    fields[name].setAttribute('aria-invalid', String(on));
    el.querySelector('[data-error-text]').textContent = MESSAGES[name];
    el.classList.toggle('hidden', !on);
    el.classList.toggle('flex', on);
  }
  function showFormError(on) {
    formError.classList.toggle('hidden', !on);
    formError.classList.toggle('flex', on);
  }
  // A busy button keeps its colour (aria-busy) and shows a spinner
  function setBusy(button, busy, label) {
    button.disabled = busy;
    button.setAttribute('aria-busy', String(busy));
    button.querySelector('[data-spinner]').classList.toggle('hidden', !busy);
    if (label) button.querySelector('span[data-submit-label], span[data-demo-label]').textContent = label;
  }

  // Errors show once a field has been left empty after typing (or on submit), then update as you type
  Object.keys(fields).forEach((name) => {
    fields[name].addEventListener('input', () => {
      if (touched) showFieldError(name, invalid(name));
      showFormError(false);
    });
  });

  // Caps Lock warning on the password field
  const checkCaps = (e) => {
    const on = e.getModifierState?.('CapsLock') ?? false;
    caps.classList.toggle('hidden', !on);
    caps.classList.toggle('flex', on);
  };
  fields.password.addEventListener('keydown', checkCaps);
  fields.password.addEventListener('keyup', checkCaps);
  fields.password.addEventListener('blur', () => { caps.classList.add('hidden'); caps.classList.remove('flex'); });

  // Show / hide the password
  const reveal = form.querySelector('[data-reveal]');
  reveal.addEventListener('click', () => {
    const showing = fields.password.type === 'text';
    fields.password.type = showing ? 'password' : 'text';
    const label = showing ? 'Show password' : 'Hide password';
    reveal.setAttribute('aria-pressed', String(!showing));
    reveal.setAttribute('aria-label', label);
    reveal.dataset.tip = label;
    reveal.querySelector('[data-icon-show]').classList.toggle('hidden', !showing);
    reveal.querySelector('[data-icon-hide]').classList.toggle('hidden', showing);
    fields.password.focus();
  });

  // Forgot password: accounts are managed by the organisation's administrator
  const forgot = form.querySelector('[data-forgot]');
  const forgotNote = form.querySelector('[data-forgot-note]');
  forgot.addEventListener('click', () => {
    const open = forgot.getAttribute('aria-expanded') !== 'true';
    forgot.setAttribute('aria-expanded', String(open));
    forgotNote.classList.toggle('hidden', !open);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    touched = true;
    showFormError(false);
    const bad = Object.keys(fields).filter(invalid);
    Object.keys(fields).forEach((name) => showFieldError(name, bad.includes(name)));
    if (bad.length) { fields[bad[0]].focus(); return; }

    const user = fields.username.value.trim();
    setBusy(submitBtn, true, 'Signing in…');
    setTimeout(() => {
      setBusy(submitBtn, false, 'Sign in');
      if (fields.password.value.trim().toLowerCase() === 'wrong') {
        showFormError(true);
        fields.password.value = '';
        fields.password.focus();
        return;
      }
      session.set({ user, demo: false });
      done();
    }, 900);
  });

  /* ── Demo ────────────────────────────────────────────────────────────── */
  const demoForm = document.querySelector('[data-demo-form]');
  const demoBtn = demoForm.querySelector('[data-demo-submit]');
  const role = () => demoForm.elements.role.value;
  const demoLabel = () => `Enter as ${ROLE_LABEL[role()]}`;

  document.querySelector('[data-open-demo]').addEventListener('click', () => show('demo'));
  document.querySelector('[data-back]').addEventListener('click', () => { show('signin', { focus: false }); fields.username.focus(); });
  demoForm.addEventListener('change', () => { demoForm.querySelector('[data-demo-label]').textContent = demoLabel(); });

  demoForm.addEventListener('submit', (e) => {
    e.preventDefault();
    setBusy(demoBtn, true, 'Entering…');
    setTimeout(() => {
      setBusy(demoBtn, false, demoLabel());
      session.set({ role: role(), demo: true });
      done();
    }, 700);
  });

  /* ── Signed in: the workspace isn't built yet, so say so ─────────────── */
  const who = document.querySelector('[data-done-who]');
  const doneHeading = views.done.querySelector('[data-view-heading]');
  function done({ focus = true } = {}) {
    const s = session.get();
    doneHeading.textContent = s?.demo ? 'You’re in the demo' : 'You’re signed in';
    who.textContent = s?.demo ? `Seat: ${ROLE_LABEL[s.role]}.` : `Account: ${s?.user || 'your account'}.`;
    show('done', { focus });
  }
  document.querySelector('[data-sign-out]').addEventListener('click', () => {
    const wasDemo = session.get()?.demo;
    session.clear();
    fields.password.value = '';
    show('signin', { focus: false });
    fields.username.focus();
    window.SeabedAI.toast(wasDemo ? 'You left the demo.' : 'You’re signed out.', { tone: 'success' });
  });

  // Returning in the same tab: still signed in (the username stays filled in for next time)
  const previous = session.get();
  if (previous) {
    if (!previous.demo && previous.user) fields.username.value = previous.user;
    done({ focus: false });
  }
})();
