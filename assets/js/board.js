/* ──────────────────────────────────────────────────────────────────────────
   SeabedAI board: the cards of the dashboard, always filling the screen with no gaps

   Drag a card by its header onto another and the two swap places. Drag its corner and the cards beside it give way.
   Hide a card and its neighbours take the room. So however it is rearranged, the board stays tidy.

   new SeabedAI.Board(root, { cards, defaults, saved, onChange })
     cards      { id: { el, title, min: [w, h], want: [w, h], small } }
     .show(id) .hide(id) .showAll() .hideAll() .fit() .reset() .setLocked(bool) .expand(id | null) .state()

   Three sizes: 24 columns that fit the window (from 1130px wide, where cards can be moved), a board two and three
   abreast that scrolls (from 680px), and one column (phones).

   Angular: <app-board> with cdkDrag for the headers; the layout rules (swap, moveEdge, absorb, split) are plain functions.
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  const COLS = 24, ROWS = 12, GAP = 12, MIN_ROW = 40;
  const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 0;
  const copy = (l) => l.map((i) => ({ ...i }));
  const same = (a, b) => a.length === b.length && a.every((i) => { const j = b.find((k) => k.id === i.id); return j && j.x === i.x && j.y === i.y && j.w === i.w && j.h === i.h; });
  const byPlace = (a, b) => a.y - b.y || a.x - b.x;

  // Share `total` columns out in proportion to what each card wants, never below its minimum
  function share(total, wants, mins) {
    const sum = wants.reduce((a, b) => a + b, 0), raw = wants.map((w) => (w / sum) * total), out = raw.map((r, i) => Math.max(mins[i], Math.floor(r)));
    let left = total - out.reduce((a, b) => a + b, 0);
    while (left > 0) { let k = 0; raw.forEach((r, i) => { if (r - out[i] > raw[k] - out[k]) k = i; }); out[k]++; left--; }
    while (left < 0) { let k = -1; out.forEach((o, i) => { if (o > mins[i] && (k < 0 || o - raw[i] > out[k] - raw[k])) k = i; }); if (k < 0) break; out[k]--; left++; }
    return out;
  }

  class Board {
    constructor(root, { cards, order, saved, onChange }) {
      Object.assign(this, { root, cards, order, onChange });
      this.ghost = Object.assign(document.createElement('div'), { className: 'board-ghost', hidden: true }); this.ghost.setAttribute('aria-hidden', 'true'); root.append(this.ghost);
      this.memory = {}; this.custom = false; this.locked = !!saved?.locked; this.shown = new Set(order.filter((id) => !cards[id].off));
      if (Array.isArray(saved?.items) && saved.items.every((i) => cards[i.id])) { this.items = saved.items; this.custom = !!saved.custom; this.shown = new Set(saved.items.map((i) => i.id)); } else this.items = this.pack([...this.shown]);
      if (!this.valid(this.items)) { this.items = this.pack([...this.shown]); this.custom = false; }
      Object.entries(cards).forEach(([id, c]) => this.wire(id, c.el));
      root.classList.add('is-still'); this.place(); this.setLocked(this.locked, true);
      let frame = 0;
      const follow = () => { root.classList.add('is-still'); this.place(); clearTimeout(this.calm); this.calm = setTimeout(() => root.classList.remove('is-still'), 120); };
      new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(follow); }).observe(root.parentElement);
    }
    get mode() { const w = this.root.parentElement.offsetWidth; return w >= 1130 ? 'wide' : w >= 680 ? 'pair' : 'single'; }
    get movable() { return this.mode === 'wide' && !this.locked; }
    valid(items) { return items.every((i) => i.x >= 0 && i.y >= 0 && i.w > 0 && i.h > 0 && i.x + i.w <= COLS && i.y + i.h <= ROWS) && items.reduce((a, i) => a + i.w * i.h, 0) <= COLS * ROWS && !items.some((a, k) => items.some((b, m) => m > k && overlap(a.x, a.x + a.w, b.x, b.x + b.w) && overlap(a.y, a.y + a.h, b.y, b.y + b.h))); }

    /* ── The tidy layout: the log keeps the right-hand side, the rest go in one or two rows ── */
    pack(ids) {
      const C = this.cards, list = ids.filter((id) => C[id]), rail = list.includes('log') && list.length > 2 ? 'log' : null, rest = list.filter((id) => id !== rail), out = [];
      const under = rail && rest.length === 8 && rest.includes('layers') ? 'layers' : null; if (under) rest.splice(rest.indexOf(under), 1);
      const wide = COLS - (rail ? 5 : 0);
      if (rail) { out.push({ id: rail, x: wide, y: 0, w: 5, h: under ? 8 : ROWS }); if (under) out.push({ id: under, x: wide, y: 8, w: 5, h: 4 }); }
      const want = (id) => C[id].want[0], sum = (l) => l.reduce((a, id) => a + want(id), 0);
      let rows = [rest];
      if (rest.length > 3) { let best = 1e9; for (let k = 1; k < rest.length; k++) { const top = rest.slice(0, k), low = rest.slice(k), diff = Math.abs(sum(top) - sum(low)); if (diff < best) { best = diff; rows = [top, low]; } } }
      const heights = rows.length === 1 ? [ROWS] : [7, 5]; let y = 0;
      rows.forEach((row, r) => { if (!row.length) return; const ws = share(wide, row.map(want), row.map((id) => Math.min(C[id].min[0], Math.floor(wide / row.length)))); let x = 0; row.forEach((id, i) => { out.push({ id, x, y, w: ws[i], h: heights[r] }); x += ws[i]; }); y += heights[r]; });
      return out;
    }

    /* ── Two cards trade places, each taking the other's size ── */
    swap(items, a, b) { const l = copy(items), p = l.find((i) => i.id === a), q = l.find((i) => i.id === b); [p.id, q.id] = [q.id, p.id]; return l; }

    /* ── Move the edge a card shares with the ones beside it. Every card along that edge moves with it, so no gap opens. ── */
    moveEdge(items, id, axis, delta) {
      const [p, s, q, t, m, max] = axis === 'x' ? ['x', 'w', 'y', 'h', 0, COLS] : ['y', 'h', 'x', 'w', 1, ROWS];
      const l = copy(items), me = l.find((i) => i.id === id); let edge = me[p] + me[s], back = false;
      if (edge >= max) { edge = me[p]; back = true; if (edge <= 0) return items; }          // at the outer side, move the other edge instead
      const before = new Set(), after = new Set(); (back ? after : before).add(me);
      for (let grew = true; grew;) {
        grew = false;
        for (const i of l) {
          if (!before.has(i) && i[p] + i[s] === edge && [...after].some((j) => overlap(i[q], i[q] + i[t], j[q], j[q] + j[t]))) { before.add(i); grew = true; }
          if (!after.has(i) && i[p] === edge && [...before].some((j) => overlap(i[q], i[q] + i[t], j[q], j[q] + j[t]))) { after.add(i); grew = true; }
        }
      }
      const least = (i) => Math.min(i[s], this.cards[i.id].min[m]);
      before.forEach((i) => { delta = Math.max(delta, least(i) - i[s]); }); after.forEach((i) => { delta = Math.min(delta, i[s] - least(i)); });
      if (!after.size) delta = Math.min(delta, max - edge);
      before.forEach((i) => { i[s] += delta; }); after.forEach((i) => { i[p] += delta; i[s] -= delta; });
      return this.valid(l) ? l : items;
    }

    /* ── Take a card out: the cards along one of its sides grow into its place ── */
    absorb(items, id) {
      const me = items.find((i) => i.id === id), l = copy(items.filter((i) => i.id !== id)); if (!me || !l.length) return l;
      const sides = [
        [l.filter((i) => i.x + i.w === me.x && overlap(i.y, i.y + i.h, me.y, me.y + me.h)), 'y', 'h', (i) => { i.w += me.w; }],
        [l.filter((i) => i.x === me.x + me.w && overlap(i.y, i.y + i.h, me.y, me.y + me.h)), 'y', 'h', (i) => { i.x -= me.w; i.w += me.w; }],
        [l.filter((i) => i.y + i.h === me.y && overlap(i.x, i.x + i.w, me.x, me.x + me.w)), 'x', 'w', (i) => { i.h += me.h; }],
        [l.filter((i) => i.y === me.y + me.h && overlap(i.x, i.x + i.w, me.x, me.x + me.w)), 'x', 'w', (i) => { i.y -= me.h; i.h += me.h; }],
      ].filter(([set, a, b]) => set.length && Math.min(...set.map((i) => i[a])) === me[a] && Math.max(...set.map((i) => i[a] + i[b])) === me[a] + me[b]).sort((a, b) => a[0].length - b[0].length);
      if (!sides.length) return this.pack(l.sort(byPlace).map((i) => i.id));
      sides[0][0].forEach(sides[0][3]); return l;
    }

    /* ── Put a card in: the largest card makes room for it ── */
    split(items, id) {
      if (!items.length) return [{ id, x: 0, y: 0, w: COLS, h: ROWS }];
      const l = copy(items), min = this.cards[id].min;
      for (const host of [...l].sort((a, b) => b.w * b.h - a.w * a.h)) {
        const m = this.cards[host.id].min;
        if (host.w >= m[0] + min[0] && host.w >= host.h) { const w = Math.max(min[0], Math.floor(host.w / 2)); host.w -= w; l.push({ id, x: host.x + host.w, y: host.y, w, h: host.h }); return l; }
        if (host.h >= m[1] + min[1]) { const h = Math.max(min[1], Math.floor(host.h / 2)); host.h -= h; l.push({ id, x: host.x, y: host.y + host.h, w: host.w, h }); return l; }
      }
      return this.pack([...l.sort(byPlace).map((i) => i.id), id]);
    }

    /* ── Commands ── */
    commit(items) { this.items = items; this.shown = new Set(items.map((i) => i.id)); this.place(); this.onChange?.(this.state()); }
    state() { return { items: this.items, custom: this.custom, locked: this.locked }; }
    hide(id) { if (!this.shown.has(id)) return; if (this.open === id) this.expand(null); const before = this.items, after = this.custom ? this.absorb(before, id) : this.pack(this.order.filter((k) => this.shown.has(k) && k !== id)); this.memory[id] = { before, after }; this.commit(after); }
    show(id) {
      if (this.shown.has(id)) return; const m = this.memory[id];
      this.commit(m && same(m.after, this.items) ? m.before : this.custom ? this.split(this.items, id) : this.pack(this.order.filter((k) => this.shown.has(k) || k === id)));
    }
    // Clearing the board remembers the arrangement, so showing every card again puts each one back where it was
    showAll() {
      const rest = this.order.filter((id) => !this.shown.has(id)), m = this.memory.all; if (!rest.length) return; delete this.memory.all;
      this.commit(m && !this.items.length ? m.before : this.custom && this.items.length ? rest.reduce((l, id) => this.split(l, id), this.items) : this.pack(this.order));
    }
    hideAll() { if (!this.items.length) return; if (this.open) this.expand(null); this.memory.all = { before: this.items }; this.commit([]); }
    fit() { this.expand(null); this.commit(this.pack(copy(this.items).sort(byPlace).map((i) => i.id))); }
    reset() { this.expand(null); this.custom = false; this.memory = {}; this.commit(this.pack(this.order.filter((id) => !this.cards[id].off))); }
    setLocked(on, quiet) { this.locked = on; this.root.classList.toggle('is-movable', this.movable); if (!quiet) this.onChange?.(this.state()); }
    expand(id) {
      if (this.open === id) id = null; const was = this.open; this.open = id; this.root.classList.toggle('has-open', !!id);
      for (const [k, c] of Object.entries(this.cards)) { c.el.classList.toggle('is-open', k === id); if (k === id || k === was) c.el.classList.add('is-front'); }
      if (was && was !== id) setTimeout(() => { if (this.open !== was) this.cards[was].el.classList.remove('is-front'); }, 320);
      this.place(); this.onOpen?.(id, was);
    }

    /* ── Put every card where the layout says, in pixels ── */
    rects(items = this.items) {
      const box = this.root.parentElement, cs = getComputedStyle(box), W = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), H = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom), out = {}, mode = this.mode; let height = H;
      if (mode === 'wide') {
        const cw = (W - GAP * (COLS - 1)) / COLS, rh = Math.max(MIN_ROW, (H - GAP * (ROWS - 1)) / ROWS);
        for (const i of items) out[i.id] = { x: i.x * (cw + GAP), y: i.y * (rh + GAP), w: i.w * cw + (i.w - 1) * GAP, h: i.h * rh + (i.h - 1) * GAP };
        height = ROWS * rh + (ROWS - 1) * GAP; this.step = [cw + GAP, rh + GAP];
      } else {
        const ids = copy(items).sort(byPlace).map((i) => i.id), two = mode === 'pair', half = (W - GAP) / 2, third = (W - GAP * 2) / 3; let y = 0, row = [], used = 0;
        const flush = () => { if (!row.length) return; const h = Math.max(...row.map((r) => r.h)); let x = 0; const free = W - row.reduce((a, r) => a + r.w, 0) - GAP * (row.length - 1); row.forEach((r) => { const w = r.w + free / row.length; out[r.id] = { x, y, w, h }; x += w + GAP; }); y += h + GAP; row = []; used = 0; };
        const list = two ? [...ids.filter((id) => !this.cards[id].small && id !== 'log'), ...ids.filter((id) => this.cards[id].small), ...ids.filter((id) => id === 'log')] : ids;
        for (const id of list) { const c = this.cards[id], w = !two || id === 'log' ? W : c.small ? third : half; if (used + w > W + 2) flush(); row.push({ id, w, h: c.tall }); used += w + GAP; }
        flush(); height = y - GAP;
      }
      if (this.open) out[this.open] = { x: 0, y: box.scrollTop, w: W, h: H };
      this.height = Math.max(0, height); this.long = this.height > H + 4; return out;
    }
    place(items = this.items, skip = null) {
      this.root.classList.toggle('is-movable', this.movable); const r = this.rects(items); this.root.classList.toggle('is-long', this.long); this.root.style.height = `${this.height}px`;
      for (const [id, c] of Object.entries(this.cards)) {
        const on = !!r[id]; if (c.el.hidden === on) { c.el.hidden = !on; if (on) { c.el.classList.add('is-new'); setTimeout(() => c.el.classList.remove('is-new'), 420); } }
        if (on && id !== skip) { c.el.style.transform = `translate(${r[id].x}px, ${r[id].y}px)`; c.el.style.width = `${r[id].w}px`; c.el.style.height = `${r[id].h}px`; }
      }
      // Reading order follows the place on screen, for the keyboard and screen readers
      if (!skip) { const want = copy(items).sort(byPlace).map((i) => this.cards[i.id].el), now = want.filter((e) => e.isConnected).map((e) => [...this.root.children].indexOf(e)); if (now.some((v, k) => k && v < now[k - 1]) && !this.root.contains(document.activeElement)) want.forEach((e) => this.root.append(e)); }
      return r;
    }
    showGhost(r) { this.ghost.hidden = !r; if (r) Object.assign(this.ghost.style, { transform: `translate(${r.x}px, ${r.y}px)`, width: `${r.w}px`, height: `${r.h}px` }); }

    /* ── Drag, resize, and the same with the keyboard ── */
    wire(id, el) {
      const head = el.querySelector('[data-drag]'), grip = el.querySelector('[data-resize]'), key = el.querySelector('[data-move]');
      head.addEventListener('pointerdown', (e) => {
        if (e.button || !this.movable || this.open || e.target.closest('button, a, input, select')) return;
        const from = this.items, start = this.rects(from), me = start[id], x0 = e.clientX, y0 = e.clientY, origin = this.root.getBoundingClientRect(); let live = false, now = from, over = null;
        const move = (ev) => {
          const dx = ev.clientX - x0, dy = ev.clientY - y0; if (!live) { if (Math.hypot(dx, dy) < 5) return; live = true; el.classList.add('is-dragging', 'is-front'); document.documentElement.classList.add('is-grabbing'); this.showGhost(me); }
          el.style.transform = `translate(${me.x + dx}px, ${me.y + dy}px)`;
          const px = ev.clientX - origin.left, py = ev.clientY - origin.top, hit = from.find((i) => { const r = start[i.id]; return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h; })?.id;
          if (hit && hit !== over) { over = hit; now = hit === id ? from : this.swap(from, id, hit); const r = this.place(now, id); this.showGhost(r[id]); }
        };
        const stop = (ev) => {
          removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); removeEventListener('keydown', esc, true);
          if (!live) return; el.classList.remove('is-dragging'); document.documentElement.classList.remove('is-grabbing'); setTimeout(() => el.classList.remove('is-front'), 300); this.showGhost(null);
          if (ev?.type === 'pointerup' && now !== from) { this.custom = true; this.commit(now); } else this.place();
        };
        const esc = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); stop(); } };
        addEventListener('pointermove', move); addEventListener('pointerup', stop); addEventListener('pointercancel', stop); addEventListener('keydown', esc, true);
      });
      head.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) this.expand(id); });
      grip.addEventListener('pointerdown', (e) => {
        if (e.button || !this.movable || this.open) return; e.preventDefault(); const from = this.items, me = from.find((i) => i.id === id), x0 = e.clientX, y0 = e.clientY; let now = from; el.classList.add('is-sizing');
        const outX = me.x + me.w >= COLS, outY = me.y + me.h >= ROWS;
        const move = (ev) => { const dx = Math.round((ev.clientX - x0) / this.step[0]), dy = Math.round((ev.clientY - y0) / this.step[1]); let l = from; if (dx) l = this.moveEdge(l, id, 'x', outX ? -dx : dx); if (dy) l = this.moveEdge(l, id, 'y', outY ? -dy : dy); if (!same(l, now)) { now = l; this.place(now); } };
        const stop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); el.classList.remove('is-sizing'); if (!same(now, from)) { this.custom = true; this.commit(now); } };
        addEventListener('pointermove', move); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
      });
      key?.addEventListener('keydown', (e) => {
        const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!dir || !this.movable) return; e.preventDefault();
        const me = this.items.find((i) => i.id === id); let next = this.items;
        if (e.shiftKey) next = dir[0] ? this.moveEdge(next, id, 'x', me.x + me.w >= COLS ? -dir[0] : dir[0]) : this.moveEdge(next, id, 'y', me.y + me.h >= ROWS ? -dir[1] : dir[1]);
        else {
          const cx = me.x + me.w / 2, cy = me.y + me.h / 2, to = this.items.filter((i) => i.id !== id && (dir[0] ? overlap(i.y, i.y + i.h, me.y, me.y + me.h) && Math.sign(i.x + i.w / 2 - cx) === dir[0] : overlap(i.x, i.x + i.w, me.x, me.x + me.w) && Math.sign(i.y + i.h / 2 - cy) === dir[1])).sort((a, b) => Math.hypot(a.x + a.w / 2 - cx, a.y + a.h / 2 - cy) - Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy))[0];
          if (to) next = this.swap(next, id, to.id);
        }
        if (!same(next, this.items)) { this.custom = true; this.commit(next); }
      });
    }
  }
  window.SeabedAI = { ...window.SeabedAI, Board };
})();
