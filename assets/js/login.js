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
     Everything moves slowly and stays faint, so the panel stays calm behind the headline.
     Two canvases: .floor-lines (the ripples, drawn once for each size and colour mode) and .floor-light (the
     caustics and the snow, drawn every frame at low cost). Colours come from the --floor-* values in
     src/styles.css. With reduced motion the floor is drawn once, with its light where it falls, and stays still. */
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
      };
    }

    /* The view: a camera just above the floor, looking towards a horizon a quarter of the way down the panel.
       World units: x across, z away from the viewer, y up. Ripples are LAM apart. */
    const CAM = 1.5, LAM = 0.34;
    let W = 0, H = 0, dpr = 1, f = 0, hz = 0, zNear = 0, zFar = 0, ripples = [];
    const ground = (x, z) => 1.1 * (noise(x * 0.09 + 3.1, z * 0.09) - 0.5) + 0.22 * Math.sin(x * 0.21 + z * 0.13);   // the floor's gentle rise and fall
    const screen = (x, z, y) => [W / 2 + (f * x) / z, hz + (f * (CAM - y)) / z];

    function layout() {
      W = panel.clientWidth; H = panel.clientHeight;
      dpr = Math.min(2, devicePixelRatio || 1);
      hz = H * 0.22; f = H * 0.9;
      zNear = (f * CAM) / (H - hz) * 0.85;
      zFar = Math.sqrt((f * CAM * LAM) / 3);     // past here two ripples are under 3px apart: deep water takes over
      ripples = [];
      for (let k = 0, zc = zNear; zc < zFar; k++, zc += LAM) {
        const pts = [], N = 110;
        const half = ((W / 2 + 40) * (zc + LAM * 1.9)) / f;   // wide enough at the furthest a crest wanders back
        for (let i = 0; i <= N; i++) {
          const x = -half + (2 * half * i) / N;
          // crests meander together (the noise is shared by neighbours), with a small sway of their own
          const z = zc + LAM * (2.6 * (noise(x * 0.22 + 9, zc * 0.22) - 0.5) + 0.22 * Math.sin(x * 1.25 + k * 0.9) + 0.18 * (noise(x * 0.9, k * 0.5) - 0.5));
          pts.push(screen(x, z, ground(x, z)));
        }
        const fade = 1 - smooth(zFar * 0.35, zFar, zc);          // deep water swallows the far floor
        const near = 0.75 + 0.25 * (1 - smooth(zNear, zNear * 3, zc));
        ripples.push({ pts, z: zc, a: fade * near, w: zc < zNear * 2 ? 1.1 : 0.9 });
      }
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
      layLight(litA, caustic.a, 0.05 * t, 0.032 * t);              // world units per second
      layLight(litB, caustic.b, 0.37 - 0.037 * t, 0.21 + 0.046 * t);
      const l = litA.getContext('2d');
      l.globalCompositeOperation = 'destination-in'; l.drawImage(litB, 0, 0);
      g.globalAlpha = C.wash; g.drawImage(litA, 0, 0);               // a faint wash of light over the floor
      l.drawImage(mask, 0, 0);                                         // glints: the light, only on the crests
      l.globalCompositeOperation = 'source-over';
      g.globalAlpha = C.glintAlpha; g.drawImage(litA, 0, 0);
      g.globalAlpha = 1;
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

    /* Run */
    let raf = 0, t0 = performance.now();
    function build() {
      readColours();
      layout();
      if (W < 40 || H < 40) return;
      drawRipples();
      light.width = lines.width; light.height = lines.height;
      litA.width = litB.width = lines.width; litA.height = litB.height = lines.height;
      makeCaustic(); makeSnow();
      draw(still ? 12 : (performance.now() - t0) / 1000);
    }
    function draw(t) { drawLight(t); drawSnow(t); }
    function frame(now) { draw((now - t0) / 1000); raf = requestAnimationFrame(frame); }

    build();
    if (!still) raf = requestAnimationFrame(frame);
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
