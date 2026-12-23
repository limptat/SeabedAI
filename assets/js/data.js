/* ──────────────────────────────────────────────────────────────────────────
   SeabedAI sample survey (prototype): everything the dashboard shows is made here, from fixed seeds, so it is the same
   on every visit. Nothing is measured data.

   SURVEYS.a   the published layer of the recording: 7 side-scan lines along the shore of Sandakan Harbour (2.58 m/px,
               15.4% coverage, 1,202 contacts), with the sub-bottom and magnetometer lines of the same corridor
   SURVEYS.b   a second corridor across the harbour: what a new project gets when you run its processes
   WORKFLOWS   the four processes, their files, and what each one writes to the AI QC log on the way

   Angular: replace with SurveyService (layers as tiles and GeoJSON), ProcessService (runs and their log, over a socket)
   and TelemetryService (the vessel's GNSS feed). Keep the shapes.
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  const { noise, fbm, rng, clamp } = window.SeabedAI.geoTools;

  /* ── A track: a smooth line through a few points, measured along (s, km) and across (d, km, to starboard) ── */
  function track(points) {
    const P = [points[0], ...points, points.at(-1)], raw = [];
    for (let i = 1; i < P.length - 2; i++) for (let k = 0; k < 40; k++) {
      const t = k / 40, [a, b, c, d] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
      raw.push([0, 1].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3)));
    }
    raw.push(points.at(-1));
    const STEP = 0.01, pts = [raw[0]]; let need = STEP;
    for (let i = 1; i < raw.length; i++) {
      let [ax, ay] = raw[i - 1]; const [bx, by] = raw[i]; let len = Math.hypot(bx - ax, by - ay);
      while (len >= need) { const u = need / len; ax += (bx - ax) * u; ay += (by - ay) * u; pts.push([ax, ay]); len -= need; need = STEP; }
      need -= len;
    }
    const n = pts.length, dir = pts.map((_, i) => { const a = pts[Math.max(0, i - 6)], b = pts[Math.min(n - 1, i + 6)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
    const length = (n - 1) * STEP;
    const at = (s, d = 0) => { const f = clamp(s / STEP, 0, n - 1.001), i = Math.floor(f), u = f - i, p = pts[i], q = pts[i + 1], t = dir[i]; return [p[0] + (q[0] - p[0]) * u - t[1] * d, p[1] + (q[1] - p[1]) * u + t[0] * d]; };
    const heading = (s) => { const t = dir[Math.round(clamp(s / STEP, 0, n - 1))]; return (Math.atan2(t[0], -t[1]) * 180 / Math.PI + 360) % 360; };
    const nearest = (x, y) => { let best = 1e9, k = 0; for (let i = 0; i < n; i += 4) { const d = (pts[i][0] - x) ** 2 + (pts[i][1] - y) ** 2; if (d < best) { best = d; k = i; } } return { s: k * STEP, dist: Math.sqrt(best) }; };
    return { pts, dir, length, at, heading, nearest };
  }

  const CENTRE_A = [[-4.64, -0.185], [-3.59, 0.271], [-2.39, 0.871], [-1.19, 1.279], [-0.226, 1.411], [0.734, 1.315], [1.694, 1.063], [2.654, 0.703], [3.614, 0.115], [4.574, -0.509], [5.534, -1.145], [6.55, -1.7]];
  const SPUR_A = [[2.87, -0.617], [3.61, -1.145], [4.454, -1.673], [5.414, -2.369]];
  const CENTRE_B = [[-1.9, 2.96], [-0.4, 2.72], [1.4, 2.3], [3.2, 2.34], [5.1, 2.98]];
  const GAP = 0.14, HALF = 0.075;                              // line spacing, and the sonar's range to each side

  const TYPES = ['Boulder', 'Debris', 'Depression', 'Scar', 'Pipeline'];

  function survey(def) {
    const main = track(def.centre), spur = def.spur ? track(def.spur) : null;
    const lanes = Array.from({ length: def.lanes }, (_, i) => ({ track: main, d: (i - (def.lanes - 1) / 2) * GAP, name: `L${String(i + 1).padStart(2, '0')}` }));
    if (spur) lanes.push({ track: spur, d: 0, name: `L${String(def.lanes + 1).padStart(2, '0')}` });
    lanes.forEach((l, i) => { l.from = 0.02 + noise(i * 3.7, def.seed) * 0.16; l.to = l.track.length - 0.02 - noise(i * 5.1, def.seed + 9) * 0.2; });
    const half = ((def.lanes - 1) / 2) * GAP + HALF;
    const box = (list, pad = 0) => { const xs = list.map((p) => p[0]), ys = list.map((p) => p[1]); return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad]; };
    const bounds = box([...main.pts, ...(spur ? spur.pts : [])], half);
    // What lies on the seabed: a pipeline crossing the corridor, a wreck and a boulder field. The sonar, the magnetometer and the contacts all see them.
    const pipe = { s: main.length * 0.37, lean: 0.55 }, wreck = { s: main.length * 0.655, d: -0.2, len: 0.055 }, field = { s: main.length * 0.85, r: 0.55 };
    const sv = { ...def, main, spur, lanes, half, bounds, pipe, wreck, field };

    /* Contacts: AI's candidates, each with its type, size, confidence and line */
    sv.contacts = (() => {
      const r = rng(def.seed), out = [], g = () => (r() + r() + r() - 1.5) / 1.5;
      for (let i = 0; i < def.contacts; i++) {
        const roll = r(), onSpur = spur && roll > 0.93; let s, d, type = TYPES[Math.floor(r() ** 1.5 * 4)], conf = 30 + 44 * (0.5 + g() * 0.5) + r() * 12, size = 0.4 + r() ** 3 * 4.5;
        const t = onSpur ? spur : main;
        if (onSpur) { s = r() * t.length; d = g() * 0.06; conf *= 0.82; }
        else if (roll > 0.86) { s = field.s + g() * field.r; d = g() * half; type = 'Boulder'; conf += 15; size = 0.8 + r() * 2.6; }
        else if (roll > 0.825) { d = (r() - 0.5) * 2 * half; s = pipe.s + d * pipe.lean + g() * 0.012; type = 'Pipeline'; conf = 74 + r() * 20; size = 3 + r() * 9; }
        else if (roll > 0.817) { s = wreck.s + g() * 0.06; d = wreck.d + g() * 0.03; type = 'Debris'; conf = 80 + r() * 16; size = 2 + r() * 14; }
        else { s = r() * t.length; d = (r() - 0.5) * 2 * half; }
        s = clamp(s, 0.03, t.length - 0.03); const [x, y] = t.at(s, d);
        const line = onSpur ? lanes.at(-1).name : lanes[clamp(Math.round(d / GAP + (def.lanes - 1) / 2), 0, def.lanes - 1)].name;
        out.push({ x, y, s, d, t: s / t.length, type, conf: Math.round(clamp(conf, 30, 96)), size: +size.toFixed(1), line });
      }
      out.sort((a, b) => a.conf - b.conf); out.forEach((c, i) => { c.id = `C-${String(out.length - i).padStart(4, '0')}`; });
      return out;
    })();

    /* The mosaic: sonar strength on a grid, made once, then coloured for each mode */
    let grid = null; const painted = {};
    const PIX = 0.0058;
    const makeGrid = () => {
      const [x0, y0, x1, y1] = bounds, W = Math.ceil((x1 - x0) / PIX), H = Math.ceil((y1 - y0) / PIX), g = new Uint8ClampedArray(W * H), a = new Uint8Array(W * H), r = rng(def.seed + 77), ST = PIX * 0.74;
      lanes.forEach((lane, li) => {
        const t = lane.track, gain = (noise(li * 2.3, 4) - 0.5) * 0.1, onMain = t === main;
        for (let s = lane.from; s < lane.to; s += ST) {
          const e0 = noise(s * 9, li * 7) * 0.006, o = t.at(s, 0), q = t.at(s, 1), nx = q[0] - o[0], ny = q[1] - o[1], ping = (r() - 0.5) * 0.05;
          for (let d = -HALF + e0; d < HALF; d += ST) {
            const dd = lane.d + d, gx = (o[0] + nx * dd - x0) / PIX, gy = (o[1] + ny * dd - y0) / PIX, k = (gy | 0) * W + (gx | 0); if (k < 0 || k >= g.length) continue;
            const far = Math.abs(d) / HALF, bed = fbm(s * 1.7 + (onMain ? 0 : 40), dd * 3.4 + 12);
            let v = 0.3 + 0.46 * (bed - 0.2) + gain + ping - far * 0.1;
            const rip = clamp((noise(s * 0.9 + 60, dd * 2 + 9) - 0.52) * 6, 0, 1); if (rip) v += Math.sin((s * 26 + dd * 9 + noise(s * 3, dd * 9) * 5) * 6.283) * 0.085 * rip;
            v += (r() - 0.5) * 0.17;
            if (far < 0.07) v *= 0.42; else if (far < 0.12) v += 0.1;                       // the water column under the towfish
            if (onMain) {
              const p = s - pipe.s - dd * pipe.lean; if (Math.abs(p) < 0.007) v += 0.42; else if (p > 0 && p < 0.02) v -= 0.22;
              const scar = Math.abs(dd - 0.12 - Math.sin(s * 1.1) * 0.16); if (s > 7 && s < 10 && scar < 0.007) v -= 0.2;
              const wx = (s - wreck.s) / wreck.len, wy = (dd - wreck.d) / 0.012; if (wx * wx + wy * wy < 1) v += 0.5; else if (Math.abs(wx) < 0.95 && dd - wreck.d > 0 && dd - wreck.d < 0.036) v -= 0.3;
            }
            g[k] = clamp(v, 0.02, 1) * 255; a[k] = 255;
          }
        }
      });
      // Boulders and debris: a bright face and the shadow behind it
      for (const c of sv.contacts) if (c.conf > 55 && c.type !== 'Pipeline') { const gx = Math.round((c.x - x0) / PIX), gy = Math.round((c.y - y0) / PIX), k = gy * W + gx; for (const [o, v] of [[0, 250], [1, 235], [W, 40], [W + 1, 46], [2 * W, 60]]) if (a[k + o]) g[k + o] = v; }
      return { g, a, W, H };
    };
    sv.mosaic = (stops) => {
      const key = stops.join(); if (painted[key]) return painted[key]; const { g, a, W, H } = (grid ||= makeGrid());
      const lut = ramp(stops), c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d'), img = x.createImageData(W, H), px = new Uint32Array(img.data.buffer);
      for (let i = 0; i < g.length; i++) if (a[i]) px[i] = lut[g[i]];
      x.putImageData(img, 0, 0); return (painted[key] = c);
    };

    /* Magnetometer: the residual field in nT along each line. Iron stands out: the pipeline, the wreck and a little debris. */
    const iron = (() => { const r = rng(def.seed + 5), out = [{ s: wreck.s, d: wreck.d, a: 142, w: 0.085 }]; for (let i = 0; i < 5; i++) out.push({ s: 0.8 + r() * (main.length - 1.6), d: (r() - 0.5) * half * 1.6, a: 34 + r() * 34, w: 0.05 + r() * 0.03 }); return out; })();
    sv.residual = (s, d) => {
      let v = (fbm(s * 2.3, d * 7 + 30) - 0.5) * 15 + (noise(s * 21, d * 40) - 0.5) * 4;
      const p = (s - pipe.s - d * pipe.lean) / 0.062; v += 92 * (Math.exp(-p * p) - 0.55 * Math.exp(-((p - 1.5) ** 2)));
      for (const m of iron) { const u = (s - m.s) / m.w, w = (d - m.d) / 0.1, near = Math.exp(-w * w); v += m.a * near * (Math.exp(-u * u) - 0.5 * Math.exp(-((u - 1.5) ** 2))); }
      return v;
    };
    sv.magLines = lanes.filter((l) => l.track === main).map((l) => { const v = []; for (let s = l.from; s < l.to; s += 0.024) v.push([s, sv.residual(s, l.d)]); return { ...l, v }; });
    sv.anomalies = [{ name: 'Pipeline', s: pipe.s + lanes[1].d * pipe.lean, d: lanes[1].d }, { name: 'Wreck', s: wreck.s, d: lanes.reduce((b, l) => (l.track === main && Math.abs(l.d - wreck.d) < Math.abs(b - wreck.d) ? l.d : b), 9) }, ...iron.slice(1).sort((a, b) => b.a - a.a).slice(0, 1).map((m) => ({ name: 'Unknown', s: m.s, d: lanes.reduce((b, l) => (l.track === main && Math.abs(l.d - m.d) < Math.abs(b - m.d) ? l.d : b), 9) }))]
      .map((m) => { let nT = 0; for (let s = m.s - 0.1; s < m.s + 0.1; s += 0.008) nT = Math.max(nT, sv.residual(s, m.d)); const [x, y] = main.at(m.s, m.d); return { ...m, nT: Math.round(nT), x, y }; });

    /* Sub-bottom: 4 lines along the corridor and 8 across it */
    sv.sbpLines = Array.from({ length: 12 }, (_, i) => {
      const along = i < 4, name = `SBP_L${String(i + 1).padStart(2, '0')}`;
      if (along) { const d = (i - 1.5) * 0.21, from = 0.05 + i * 0.06, len = main.length - 0.1 - from - i * 0.03; return { name, i, along, len, at: (k) => main.at(from + k, d) }; }
      const s = main.length * ((i - 4 + 0.6) / 8.2), w = half + 0.28; return { name, i, along, len: w * 2, at: (k) => main.at(s, k - w) };
    });
    // The three surfaces AI traces on a line, in metres below the sea surface, at k km along it
    sv.horizons = (line, k) => {
      const [x, y] = line.at(k), bed = window.SeabedAI.geoTools.depthAt(x, y) * 0.55 + 6 + fbm(x * 1.3 + 3, y * 1.3 + 8) * 7;
      const ch = Math.exp(-(((x - def.channel[0]) ** 2 + (y - def.channel[1]) ** 2) / 0.5)) * 8.5;
      return [bed, bed + 2.6 + fbm(x * 0.9 + 20, y * 0.9 + 2) * 5 + ch, bed + 11 + fbm(x * 0.6 + 50, y * 0.6 + 4) * 9 + ch * 0.35];
    };
    return sv;
  }

  /* ── Colour ramps ─────────────────────────────────────────────────────── */
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  function ramp(stops) {
    const c = stops.map(hex), out = new Uint32Array(256);
    for (let i = 0; i < 256; i++) { const f = (i / 255) * (c.length - 1), k = Math.min(c.length - 2, Math.floor(f)), u = f - k, [r, g, b] = [0, 1, 2].map((n) => Math.round(c[k][n] + (c[k + 1][n] - c[k][n]) * u)); out[i] = (255 << 24) | (b << 16) | (g << 8) | r; }
    return out;
  }

  /* ── The sub-bottom profile of one line: an echogram, one column per ping ── */
  function echogram(sv, line, stops, W = 760, H = 300, MAX = 46) {
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d'), img = x.createImageData(W, H), px = new Uint32Array(img.data.buffer), lut = ramp(stops), r = rng(sv.seed + line.i * 13);
    const pulse = (d, w) => { const u = d / w; return u > -1 && u < 3.4 ? Math.cos(u * 2.7) * Math.exp(-u * u * 0.42) : 0; };
    for (let i = 0; i < W; i++) {
      const k = (i / (W - 1)) * line.len, [b, h1, h2] = sv.horizons(line, k), heave = (r() - 0.5) * 0.22, ping = 0.86 + r() * 0.28, gas = clamp((noise(k * 1.6 + line.i * 5, 71) - 0.7) * 7, 0, 1);
      for (let j = 0; j < H; j++) {
        const z = (j / H) * MAX + heave, u = z - b; let v = 0.035 + r() * 0.045;
        if (u > -0.6) {
          const fade = Math.exp(-Math.max(0, u) / 10.5) * (1 - gas * clamp((u - 1.5) / 3, 0, 0.88)), warp = noise(k * 2.4, z * 0.35 + line.i) * 3;
          const beds = u > 0 && z < h1 ? 0.5 + 0.5 * Math.sin((u + warp * 0.5) * 3.4) : z < h2 ? 0.5 + 0.5 * Math.sin((z - h1) * 1.5 + warp * 2.2) : 0.35;
          v += u > 0 ? (0.1 + 0.3 * beds + r() * 0.24) * fade * 0.86 : 0;
          v += pulse(u, 0.55) * 0.95 + pulse(z - h1, 0.5) * 0.62 * fade * 1.5 + pulse(z - h2, 0.62) * 0.5 * fade * 1.9;
          v += pulse(z - b * 2, 0.6) * 0.13;                                                 // the echo of the seabed itself
        } else if (z < 1) v += 0.3 * (1 - z);
        px[j * W + i] = lut[(clamp(v * ping, 0, 1) * 255) | 0];
      }
    }
    x.putImageData(img, 0, 0); return c;
  }

  let A, B;
  const SURVEYS = {
    get a() { return (A ||= survey({ id: 'a', seed: 1202, centre: CENTRE_A, spur: SPUR_A, lanes: 6, contacts: 1202, channel: [-1.6, 1.2], res: '2.58', cover: '15.4' })); },
    get b() { return (B ||= survey({ id: 'b', seed: 486, centre: CENTRE_B, spur: null, lanes: 5, contacts: 486, channel: [1.9, 2.3], res: '2.58', cover: '9.1' })); },
  };

  /* ── The four processes ──────────────────────────────────────────────────
     log(sv) → [at (0..1), kind, text, place]   kind: info | result | alert. A place puts "Show on map" on the entry. */
  const n = (v) => v.toLocaleString('en-GB');
  const WORKFLOWS = {
    pos: {
      name: 'Positioning QC', short: 'Positioning', files: 'GNSS and INS logs', unit: 'h logged', total: 6, seconds: 9, needs: 'pos',
      log: (sv) => [[0, 'info', 'Reading the GNSS and INS logs.'], [0.3, 'info', 'Matched to the survey lines.'], [0.55, 'alert', 'GNSS dropped out for 6 s on L03. The gap was bridged with INS.', sv.lanes[2].track.at(sv.main.length * 0.27, sv.lanes[2].d)], [1, 'result', 'Positions are within 0.05 m on 99.2% of the lines.']],
    },
    sss: {
      name: 'Side-scan mosaic', short: 'Side-scan', files: `XTF lines`, unit: 'lines', seconds: 14, layer: 'sss',
      log: (sv) => {
        const top = sv.contacts.at(-1), strong = sv.contacts.filter((c) => c.conf >= 75).length;
        return [[0, 'info', `Reading ${sv.lanes.length} XTF lines.`], [0.2, 'info', 'Slant range and gain corrected.'], [0.42, 'alert', 'The towfish swung off L05 for 90 m. Check the overlap there.', sv.lanes[4].track.at(sv.main.length * 0.74, sv.lanes[4].d)], [0.62, 'info', `Mosaic built at ${sv.res} m per pixel.`], [0.84, 'result', `${n(sv.contacts.length)} contacts found, ${n(strong)} of them at 75% or more.`], [1, 'result', `Strongest contact: ${top.type.toLowerCase()} ${top.conf}%, ${top.size} m, on ${top.line}.`, [top.x, top.y]]];
      },
    },
    sbp: {
      name: 'Sub-bottom horizons', short: 'Sub-bottom', files: 'Coda lines', unit: 'lines', seconds: 12, layer: 'sbp',
      log: (sv) => [[0, 'info', 'Reading 12 Coda lines.'], [0.18, 'info', 'Swell and tide removed.'], [0.36, 'result', 'Seabed and H1 traced on L01 to L04.'], [0.6, 'result', 'Buried channel below H1, about 8 m deep.', sv.channel], [0.8, 'alert', 'Gas hides H2 on part of L09. Check the trace there.', sv.sbpLines[8].at(sv.sbpLines[8].len / 2)], [0.92, 'info', 'Tying the cross lines together.'], [1, 'result', 'H1 and H2 agree within 0.4 m where the lines cross.']],
    },
    mag: {
      name: 'Magnetometer residuals', short: 'Magnetometer', files: 'Maggy lines', unit: 'lines', seconds: 10, layer: 'mag',
      log: (sv) => { const [p, w, u] = sv.anomalies; return [[0, 'info', `Reading ${sv.magLines.length} Maggy lines.`], [0.3, 'info', 'Daily drift and heading removed.'], [0.6, 'result', `The same anomaly on every line, up to ${p.nT} nT: likely a pipeline.`, [p.x, p.y]], [0.8, 'result', `${w.nT} nT beside a cluster of side-scan contacts: likely a wreck.`, [w.x, w.y]], [1, 'alert', `${u.nT} nT with nothing on the mosaic. It may be buried.`, [u.x, u.y]]]; },
    },
  };
  const TOTALS = (sv) => ({ pos: 6, sss: sv.lanes.length, sbp: sv.sbpLines.length, mag: sv.magLines.length });

  window.SeabedAI = { ...window.SeabedAI, SURVEYS, WORKFLOWS, TOTALS, echogram, SONAR: { dark: ['#03101A', '#0A2C44', '#1C5575', '#5E9DB8', '#D9EDF3'], light: ['#F6FAFC', '#C9DEE8', '#86B0C6', '#3C7698', '#0E3A59'] }, PROFILE: { dark: ['#04131F', '#0F4669', '#2A7CA5', '#86C6DF', '#F0FAFD'], light: ['#F8FBFC', '#D3E3EB', '#8DB3C7', '#3A6F90', '#0A2C46'] } };
})();
