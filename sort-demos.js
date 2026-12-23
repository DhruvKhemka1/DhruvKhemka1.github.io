/* The Sort Race demo (two-step version) and its explainer page, drawn with the site's dust.
 * Load this right after demos.js. It replaces the "projects/sort" demo (a race against
 * std::sort from real timings, or against merge sort as a toy model) and adds
 * "projects/sort/how". It uses the same (api, ui) contract that demos.js describes.
 */
(() => {
  const R = Math.random;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const gauss = () => {
    let u = 0, v = 0;
    while (!u) u = R();
    while (!v) v = R();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  const shuffled = (list) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const k = (R() * (i + 1)) | 0; [a[i], a[k]] = [a[k], a[i]]; }
    return a;
  };
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Cuts the sorted sample into `pieces` equal shares and returns the values at the cuts.
  const cutsOf = (sample, pieces) => {
    const s = sample.slice().sort((a, b) => a - b);
    return range(pieces - 1).map((i) => s[Math.floor(((i + 1) * s.length) / pieces)]);
  };
  const pieceOf = (x, cuts) => { let p = 0; while (p < cuts.length && x >= cuts[p]) p++; return p; };
  // A straight line from the smallest value (bucket 0) to the largest (the last bucket).
  const bucketOf = (x, lo, hi, k) => (hi > lo ? Math.min(k - 1, Math.floor((k * (x - lo)) / (hi - lo))) : 0);

  // The real measurements (Runtime Proof/graphs/runtime.csv), in nanoseconds per value.
  const MEASURED = {
    sizes: [1e2, 1e3, 1e4, 1e5, 3e5, 1e6, 2e6, 3e6, 5e6, 7e6, 1e7],
    last: [56.9, 60.4, 32.3, 25.2, 24.0, 28.6, 30.5, 33.4, 39.6, 41.6, 45.1],
    std: [10.4, 12.2, 14.3, 13.8, 15.0, 15.7, 16.5, 16.8, 18.1, 18.0, 18.4],
    now: [13.6, 11.3, 8.2, 5.8, 6.2, 6.5, 7.5, 7.3, 7.7, 8.7, 9.1],
  };
  const pretty = (n) => (n >= 1e6 ? `${n / 1e6}M` : n >= 1e3 ? `${n / 1e3}K` : `${n}`);
  // Who wins at size number i, and by how much: "2.4× faster than std::sort".
  const versusStd = (i) => {
    const r = MEASURED.std[i] / MEASURED.now[i];
    return r >= 1 ? `${r.toFixed(1)}× faster than std::sort` : `std::sort is ${(1 / r).toFixed(1)}× faster`;
  };

  /* =========================================================
     STD::SORT RACE — the measured times, replayed in slow motion
     ========================================================= */
  const stdrace = (api, ui) => {
    const SHOW = [1e2, 1e3, 1e4, 1e5, 1e6, 1e7].map((n) => MEASURED.sizes.indexOf(n));
    const SLOWEST_MS = 4500;                                           // screen time of the slower sort
    const lanes = [{ name: "Distribution sort", ns: MEASURED.now }, { name: "std::sort", ns: MEASURED.std }];
    let size = MEASURED.sizes.indexOf(1e6), clock = 0, last = 0, geo = null, us, gs;

    const labels = lanes.map(() => { const d = el("div", "sr-label mono small"); ui.stage.appendChild(d); return d; });
    const verdict = el("div", "sr-verdict mono"), rule = el("div", "how-line"), note = el("div", "how-lab mono small");
    ui.stage.append(verdict, rule, note);
    const btns = SHOW.map((i) => {
      const b = el("button", "demo-btn ghost", `${pretty(MEASURED.sizes[i])} · ${(MEASURED.std[i] / MEASURED.now[i]).toFixed(1)}×`);
      b.addEventListener("click", () => { size = i; start(); });
      return b;
    });
    const again = el("button", "demo-btn", "Race again ↻");
    again.addEventListener("click", () => start());
    ui.controls.append(el("span", "mono small muted", "List size:"), ...btns, again);
    ui.readout.innerHTML = `<p class="muted small">Real measurements in slow motion: median of 11 randomly generated distributions on an Apple A18 Pro. Each button shows how many times faster the distribution sort is at that size. Below 1×, <code>std::sort</code> wins.</p>`;

    const total = (l) => (l.ns[size] * MEASURED.sizes[size]) / 1e6;    // milliseconds
    const time = (ms) => (ms < 0.1 ? `${(ms * 1e3).toFixed(1)} µs` : ms < 10 ? `${ms.toFixed(2)} ms` : `${ms.toFixed(1)} ms`);
    const slowest = () => Math.max(...lanes.map(total));
    const part = (l) => Math.min(1, ((clock / SLOWEST_MS) * slowest()) / total(l));

    // Grain j belongs to lane j % 2, and lower grains lie further left. It hangs loosely until its turn comes.
    const place = (j, done) => {
      const k = j & 1, g = geo;
      if (done) api.set(api.idx[j], g.x + us[j] * g.w, g.y[k] + (R() - 0.5) * g.h, k ? 0.45 : 0.95);
      else api.set(api.idx[j], g.x + us[j] * g.w, g.y[k] + gs[j] * g.h * 0.45, 0.1);
    };
    const fill = (l, k, upTo) => { while (l.next < us.length && us[l.next] <= upTo) { place(l.next, true); l.next += 2; } };
    const update = () => {
      lanes.forEach((l, k) => {
        const p = part(l);
        labels[k].innerHTML = `<b>${l.name}</b><br><span class="${p === 1 ? "up" : ""}">${p === 1 ? "✓ " : ""}${time(p * total(l))}</span>`;
      });
      const [a, b] = lanes, first = total(a) <= total(b) ? 0 : 1, ended = part(lanes[first]) === 1;
      verdict.textContent = ended ? `${pretty(MEASURED.sizes[size])} values: ${versusStd(size)}` : "";
      rule.style.opacity = note.style.opacity = ended ? 1 : 0;
      if (!ended) return;
      // Mark how far the slower sort had come when the faster one finished.
      const share = total(lanes[first]) / total(lanes[1 - first]), D = api.dpr, x = (geo.x + share * geo.w) / D;
      const y = geo.y[1 - first] / D, h = geo.h / D;
      rule.style.height = `${h + 16}px`;
      rule.style.transform = `translate(${x}px, ${y - h / 2 - 8}px)`;
      note.textContent = `${Math.round(share * 100)}% done when ${lanes[first].name.replace("Dist", "dist")} finished`;
      const edge = api.box.w / D - note.offsetWidth - 8;
      note.style.transform = `translate(${clamp(x - note.offsetWidth / 2, 8, Math.max(8, edge))}px, ${y + h / 2 + 10}px)`;
    };
    const redraw = () => {
      lanes.forEach((l, k) => { l.next = k; });
      for (let j = 0; j < us.length; j++) place(j, false);
      lanes.forEach((l, k) => fill(l, k, part(l)));
      update();
    };
    function start() {
      clock = still ? SLOWEST_MS : 0;
      btns.forEach((b, k) => b.classList.toggle("on", SHOW[k] === size));
      if (geo) redraw();
    }
    start();

    return {
      layout() {
        const D = api.dpr, W = api.box.w, H = api.box.h, count = api.idx.length;
        us = Float32Array.from({ length: count }, (_, j) => ((j >> 1) + R()) / ((count + 1) >> 1));
        gs = Float32Array.from({ length: count }, gauss);
        geo = { x: 16 * D, w: W - 32 * D, h: H * 0.13, y: [H * 0.37, H * 0.75] };
        labels.forEach((d, k) => { d.style.left = "16px"; d.style.top = `${(geo.y[k] - geo.h / 2) / D - 52}px`; });
        redraw();
      },
      tick(now) {
        const dt = Math.min(60, now - last || 16);
        last = now;
        if (api.busy || !geo || clock >= SLOWEST_MS) return;
        const before = lanes.map(part);
        clock = Math.min(SLOWEST_MS, clock + dt);
        lanes.forEach((l, k) => {
          const p = part(l);
          fill(l, k, p);
          if (p === 1 && before[k] < 1) api.blast(geo.x + geo.w, geo.y[k], 0.3);
        });
        update();
      },
      destroy() { ui.stage.innerHTML = ""; ui.controls.innerHTML = ""; ui.readout.innerHTML = ""; },
    };
  };

  /* =========================================================
     SORT RACE — two-step distribution sort vs merge sort
     ========================================================= */
  const sortrace = (api, ui) => {
    let n = 0, vals = [], dataset = "normal", running = false, lastTick = 0;
    const tracks = [
      { name: "Distribution sort", pos: null, frames: [], fi: 0, ops: 0, done: false, phase: "" },
      { name: "Merge sort", pos: null, frames: [], fi: 0, ops: 0, done: false, phase: "" },
    ];
    const flares = [];
    let pt, pe, pu, pv, byElem = [[], []], geo = null;

    const GEN = {
      uniform: () => R(),
      normal: () => 0.5 + gauss() * 0.16,
      exponential: () => -Math.log(1 - R()) * 0.22,
      clustered: () => [0.15, 0.4, 0.68, 0.9][(R() * 4) | 0] + gauss() * 0.025,
    };

    // A frame is { m: [[value, slot], ...] } for moves or { f: [value] } for reads;
    // c is its cost in operations and p names the phase.
    const buildDist = () => {
      const fr = [], ids = range(n);
      let pieces = 2;
      while (pieces * 16 < n) pieces *= 2;                             // about 16 values per piece

      const sample = shuffled(ids).slice(0, pieces * 4);
      sample.forEach((id) => fr.push({ f: [id], c: 1, p: "sampling" }));
      const cuts = cutsOf(sample.map((id) => vals[id]), pieces);

      // Moves the values in `list` into numbered groups, starting at slot `base`.
      const regroup = (list, group, count, base, p) => {
        list.forEach((id) => fr.push({ f: [id], c: 2, p }));           // work out the group + count it
        const groups = range(count).map(() => []);
        list.forEach((id) => groups[group(id)].push(id));
        const slot = new Map();
        let next = base;
        groups.forEach((g) => g.forEach((id) => slot.set(id, next++)));
        list.forEach((id) => fr.push({ m: [[id, slot.get(id)]], c: 1, p }));
        return groups;
      };

      let base = 0;
      const all = regroup(ids, (id) => pieceOf(vals[id], cuts), pieces, 0, "1. split");
      all.forEach((piece) => {
        const k = piece.length, from = base;
        base += k;
        if (k < 2) return;
        piece.forEach((id) => fr.push({ f: [id], c: 1, p: "2. spread" })); // smallest and largest
        const xs = piece.map((id) => vals[id]), lo = Math.min(...xs), hi = Math.max(...xs);
        const ord = regroup(piece, (id) => bucketOf(vals[id], lo, hi, k), k, from, "2. spread").flat();
        for (let i = 1; i < k; i++) {                                  // insertion sort: tidy up
          let j = i, cost = 1;
          while (j > 0 && vals[ord[j - 1]] > vals[ord[j]]) {
            [ord[j - 1], ord[j]] = [ord[j], ord[j - 1]];
            fr.push({ m: [[ord[j - 1], from + j - 1], [ord[j], from + j]], c: cost + 1, p: "3. tidy" });
            cost = 1; j--;
          }
          if (j > 0) fr.push({ f: [ord[j]], c: cost, p: "3. tidy" });
        }
      });
      return fr;
    };

    const buildMerge = () => {
      const fr = [], ord = range(n);
      const rec = (lo, hi) => {
        if (hi - lo < 2) return;
        const mid = (lo + hi) >> 1;
        rec(lo, mid); rec(mid, hi);
        const L = ord.slice(lo, mid), Rr = ord.slice(mid, hi);
        let a = 0, b = 0;
        for (let k = lo; k < hi; k++) {
          const pick = b >= Rr.length || (a < L.length && vals[L[a]] <= vals[Rr[b]]) ? L[a++] : Rr[b++];
          ord[k] = pick;
          fr.push({ m: [[pick, k]], c: 2, p: "" });                    // one compare + one write
        }
      };
      rec(0, n);
      return fr;
    };

    // --- DOM ---
    const labels = tracks.map(() => { const d = el("div", "sr-label mono small"); ui.stage.appendChild(d); return d; });
    const verdict = el("div", "sr-verdict mono");
    ui.stage.appendChild(verdict);
    const dsBtns = Object.keys(GEN).map((name) => {
      const b = el("button", "demo-btn ghost", name[0].toUpperCase() + name.slice(1));
      b.dataset.ds = name;
      b.addEventListener("click", () => { dataset = name; showDataset(); start(); });
      return b;
    });
    const showDataset = () => dsBtns.forEach((b) => b.classList.toggle("on", b.dataset.ds === dataset));
    const again = el("button", "demo-btn", "Race again ↻");
    again.addEventListener("click", () => start());
    ui.controls.append(el("span", "mono small muted", "Data:"), ...dsBtns, again);
    ui.readout.innerHTML = `<p class="muted small">A toy model of the real algorithm: both sorters get the same values and the same budget of element reads and writes per tick, so whoever needs fewer operations finishes first. Sorting the sample is left out; in the real code it is less than 1% of the values.</p>`;
    showDataset();

    const updateLabels = () => {
      tracks.forEach((t, k) => {
        labels[k].innerHTML = `<b>${t.name}</b>${!t.done && t.phase ? ` <span class="muted">· ${t.phase}</span>` : ""}<br>` +
          `<span class="${t.done ? "up" : ""}">${t.done ? "✓ sorted in " : ""}${t.ops.toLocaleString("en-US")} ops</span>`;
      });
      const [a, b] = tracks;
      verdict.textContent = !a.done || !b.done ? ""
        : a.ops <= b.ops ? `${(b.ops / a.ops).toFixed(1)}× fewer operations than merge sort`
        : `${(a.ops / b.ops).toFixed(1)}× more operations than merge sort`;
    };

    // --- particles ---
    const isFlared = (t, id) => flares.some((f) => f.t === t && f.id === id);
    const place = (j, flare) => {
      const t = pt[j], id = pe[j], g = geo[t];
      const x = g.x + (tracks[t].pos[id] + 0.14 + pu[j] * 0.72) * g.sw;
      const y = g.base - pv[j] * vals[id] * g.h;
      api.set(api.idx[j], x, y, flare ? 1 : 0.4 + 0.25 * pv[j]);
    };
    const placeElem = (t, id, flare) => { for (const j of byElem[t][id]) place(j, flare); };

    function start() {
      if (!n) return;
      vals = Array.from({ length: n }, () => clamp(GEN[dataset](), 0.03, 1));
      tracks.forEach((t) => { t.pos = Int16Array.from(range(n)); t.fi = 0; t.ops = 0; t.done = false; t.phase = ""; });
      tracks[0].frames = buildDist();
      tracks[1].frames = buildMerge();
      flares.length = 0;
      running = true;
      if (geo) for (let j = 0; j < pt.length; j++) place(j, false);
      updateLabels();
    }

    return {
      layout() {
        const dpr = api.dpr, W = api.box.w, H = api.box.h;
        const wide = W / dpr > 640;
        if (!n) { n = wide ? 128 : 48; start(); }
        const cnt = api.idx.length;
        pt = new Uint8Array(cnt); pe = new Uint16Array(cnt); pu = new Float32Array(cnt); pv = new Float32Array(cnt);
        byElem = [range(n).map(() => []), range(n).map(() => [])];
        for (let j = 0; j < cnt; j++) {
          const t = j & 1, id = (j >> 1) % n;
          pt[j] = t; pe[j] = id; pu[j] = R(); pv[j] = Math.sqrt(R()); byElem[t][id].push(j);
        }
        geo = wide
          ? [0, 1].map((k) => ({ x: W * (0.02 + k * 0.5), sw: (W * 0.46) / n, base: H * 0.95, h: H * 0.7 }))
          : [0, 1].map((k) => ({ x: W * 0.03, sw: (W * 0.94) / n, base: H * (0.47 + k * 0.5), h: H * 0.29 }));
        geo.forEach((g, k) => {
          labels[k].style.left = `${g.x / dpr}px`;
          labels[k].style.top = `${(g.base - g.h) / dpr - 46}px`;
        });
        for (let j = 0; j < cnt; j++) place(j, isFlared(pt[j], pe[j]));
      },
      tick(now) {
        for (let k = flares.length - 1; k >= 0; k--) {
          if (now > flares[k].until) { const f = flares[k]; flares.splice(k, 1); if (!isFlared(f.t, f.id)) placeElem(f.t, f.id, false); }
        }
        if (api.busy || !running || now - lastTick < 45) return;
        lastTick = now;
        tracks.forEach((t, ti) => {
          if (t.done) return;
          let budget = n / 16;
          while (t.fi < t.frames.length && budget > 0) {
            const fr = t.frames[t.fi++];
            t.ops += fr.c; budget -= fr.c; t.phase = fr.p;
            const touched = fr.m ? fr.m.map((m) => m[0]) : fr.f;
            if (fr.m) fr.m.forEach(([id, slot]) => (t.pos[id] = slot));
            touched.forEach((id) => { flares.push({ t: ti, id, until: now + 200 }); placeElem(ti, id, true); });
          }
          if (t.fi >= t.frames.length) {
            t.done = true;
            const g = geo[ti];
            api.blast(g.x + (g.sw * n) / 2, g.base - g.h / 2, 0.35);
          }
        });
        if (tracks.every((t) => t.done)) running = false;
        updateLabels();
      },
      destroy() { ui.stage.innerHTML = ""; ui.controls.innerHTML = ""; ui.readout.innerHTML = ""; },
    };
  };

  // The Sort Race page: choose an opponent, and that race takes over the stage.
  const racepage = (api, ui) => {
    const RACES = { "std::sort": stdrace, "Merge sort": sortrace };
    const against = el("div", "demo-controls"), rest = el("div", "demo-controls");
    let race = null;
    const btns = Object.keys(RACES).map((name) => {
      const b = el("button", "demo-btn ghost", name);
      b.addEventListener("click", () => { pick(name); race.layout(); });
      return b;
    });
    const pick = (name) => {
      if (race) race.destroy();
      btns.forEach((b) => b.classList.toggle("on", b.textContent === name));
      race = RACES[name](api, { stage: ui.stage, controls: rest, readout: ui.readout });
    };
    against.append(el("span", "mono small muted", "Race against:"), ...btns);
    ui.controls.append(against, rest);
    pick("std::sort");
    return {
      layout() { race.layout(); },
      tick(now) { race.tick(now); },
      destroy() { race.destroy(); ui.controls.innerHTML = ""; },
    };
  };

  /* =========================================================
     HOW IT WORKS — ten small scenes that share the dust
     =========================================================
     Every scene is (kit) => { layout(), draw(), steps?(), tick?(dt), finish?() }
       layout()  measure; called again when the window changes size
       draw()    put all of the scene's grains in place
       steps()   list of [milliseconds, action]; plays once, holds, then starts over
       tick(dt)  for scenes that move all the time
     Half of the dust shows the scene in the middle of the window, the other half its nearest
     neighbor, so grains fly down the page as you scroll. */
  const makeKit = (api, box, controls) => {
    const kit = {
      box, controls, x: 0, y: 0, w: 1, h: 1, D: 1, n: 0, ids: null, u: null, v: null, g: null,
      put(j, x, y, b, tint) { api.set(kit.ids[j], kit.x + x, kit.y + y, b, tint); },
      blast(x, y, p) { api.blast(kit.x + x, kit.y + y, p); },
      label(cls = "") { const d = el("div", `how-lab mono small ${cls}`); box.appendChild(d); return d; },
      line() { const d = el("div", "how-line"); box.appendChild(d); return d; },
      // Places a label at (x, y) in canvas pixels. ax = 0, 0.5 or 1: which side of it sits at x.
      at(d, x, y, ax = 0) {
        const w = d.offsetWidth, max = kit.w / kit.D - w - 6;
        d.style.transform = `translate(${clamp(x / kit.D - w * ax, 6, Math.max(6, max)).toFixed(1)}px, ${(y / kit.D).toFixed(1)}px)`;
      },
      button(text, on, ghost) {
        const b = el("button", `demo-btn${ghost ? " ghost" : ""}`, text);
        b.addEventListener("click", on);
        controls.appendChild(b);
        return b;
      },
      // Buttons where one is chosen at a time.
      choice(names, chosen, on) {
        const btns = Object.keys(names).map((k) => kit.button(names[k], () => { show(k); on(k); }, true));
        const show = (k) => btns.forEach((b, i) => b.classList.toggle("on", Object.keys(names)[i] === k));
        show(chosen);
      },
      // Fills the bar (x, width, base, height) with grain j.
      bar(j, x, w, base, h, b) { kit.put(j, x + kit.u[j] * w, base - kit.v[j] * h, b * (0.62 + 0.38 * kit.v[j])); },
      disc(j, x, y, r, b, tint) {
        const a = kit.u[j] * 6.2832, q = Math.sqrt(kit.v[j]) * r;
        kit.put(j, x + Math.cos(a) * q, y + Math.sin(a) * q, b, tint);
      },
      // Runs f on each grain that belongs to item `id` of `count`.
      each(id, count, f) { for (let j = id; j < kit.n; j += count) f(j); },
    };
    return kit;
  };

  // A distribution on 0..1 from its density: F(x) and its inverse.
  const distribution = (density) => {
    const M = 400, cum = [0], d = range(M + 1).map((i) => density(i / M));
    for (let i = 1; i <= M; i++) cum[i] = cum[i - 1] + (d[i] + d[i - 1]) / 2;
    const total = cum[M], top = Math.max(...d);
    return {
      F(x) { const p = clamp(x, 0, 1) * M, i = Math.min(M - 1, p | 0); return (cum[i] + (cum[i + 1] - cum[i]) * (p - i)) / total; },
      inverse(u) {
        const t = u * total;
        let lo = 0, hi = M;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= t) lo = m; else hi = m; }
        return (lo + (t - cum[lo]) / (cum[hi] - cum[lo] || 1)) / M;
      },
      height: (x) => density(x) / top,
    };
  };
  const bump = (x, m, s) => Math.exp(-(((x - m) / s) ** 2) / 2) / s;
  const SHAPES = {
    bell: distribution((x) => bump(x, 0.72, 0.12)),
    groups: distribution((x) => 0.45 * bump(x, 0.38, 0.07) + 0.55 * bump(x, 0.8, 0.06)),
    skewed: distribution((x) => x * Math.exp(-x * 7)),
  };

  const SCENES = {
    /* 1. Questions halve the places that are left; a calculation jumps */
    questions(kit) {
      // left = places still possible after each calculation: up to 1,024 pieces a split, then one spread
      const GAMES = {
        k: { n: 1e3, asks: 10, left: [1] },
        m: { n: 1e6, asks: 20, left: [2e3, 1] },
        b: { n: 1e9, asks: 30, left: [1e6, 2e3, 1] },
      };
      let game = GAMES.m, rows = [], shown = [], g;
      const top = kit.label("wrap"), low = kit.label("wrap");
      kit.choice({ k: "1 thousand", m: "1 million", b: "1 billion" }, "m", (k) => { game = GAMES[k]; measure(); kit.restart(); });
      const words = (n) => Math.round(n).toLocaleString("en-US");
      const places = (n) => (n === 1 ? "<b>1</b> place left" : `<b>${words(n)}</b> places left`);
      const measure = () => {
        const { w, h, D } = kit, count = game.asks + game.left.length;
        g = { x0: 16 * D, xw: w - 32 * D, y0: 40 * D, gap: 46 * D };
        g.rh = (h - g.y0 - g.gap - 14 * D) / count;
      };
      const placeRow = (r) => {
        const row = rows[r], D = kit.D, y = g.y0 + r * g.rh + (r >= game.asks ? g.gap : 0);
        const wide = Math.max((row.hi - row.lo) * g.xw, 5 * D), mid = g.x0 + ((row.lo + row.hi) / 2) * g.xw;
        const from = clamp(mid - wide / 2, g.x0, g.x0 + g.xw - wide), b = 0.45 + 0.5 * Math.min(1, wide / (g.xw * 0.2));
        kit.each(r, rows.length, (j) => {
          const track = ((j / rows.length) | 0) % 4 === 0, yy = y + (0.14 + 0.72 * kit.v[j]) * g.rh;
          if (track || !shown[r]) kit.put(j, g.x0 + kit.u[j] * g.xw, yy, track ? 0.24 : 0.08);
          else kit.put(j, from + kit.u[j] * wide, yy, b);
        });
      };
      const say = (d, html, y) => { d.innerHTML = html; kit.at(d, 14 * kit.D, y); };
      const above = (html) => say(top, html, 10 * kit.D);
      const below = (html) => say(low, html, g.y0 + game.asks * g.rh + g.gap - 28 * kit.D);
      const show = (r) => { shown[r] = true; placeRow(r); };
      return {
        layout: measure,
        draw() {
          const goal = 0.15 + R() * 0.7;
          rows = []; shown = [];
          let lo = 0, hi = 1;
          for (let q = 0; q < game.asks; q++) { const mid = (lo + hi) / 2; if (goal < mid) hi = mid; else lo = mid; rows.push({ lo, hi }); }
          game.left.forEach((n) => { const half = n / game.n / 2; rows.push({ lo: clamp(goal - half, 0, 1), hi: clamp(goal + half, 0, 1) }); });
          for (let r = 0; r < rows.length; r++) placeRow(r);
          above(`<b>comparing:</b> ${places(game.n)}`);
          below(`<b>calculating:</b> ${places(game.n)}`);
        },
        steps() {
          const list = [], each = 5200 / game.asks, C = game.left.length;
          for (let q = 0; q < game.asks; q++) list.push([900 + q * each, () => {
            show(q);
            above(`<b>comparing:</b> question ${q + 1}, ${places(Math.max(1, game.n / 2 ** (q + 1)))}`);
          }]);
          game.left.forEach((n, c) => list.push([900 + c * 900, () => {
            show(game.asks + c);
            below(c === C - 1 ? `<b>calculating:</b> <span class="hot">${C} calculation${C > 1 ? "s" : ""}</span>, and it is there, give or take a neighbor`
              : `<b>calculating:</b> calculation ${c + 1}, about ${places(n)}`);
          }]));
          list.push([900 + game.asks * each, () => above(`<b>comparing:</b> <span class="hot">${game.asks} questions</span> for one value`)]);
          return list;
        },
        hold: 4200,
      };
    },

    /* 2. A value, the CDF, and the place it points to */
    guess(kit) {
      const SLOTS = 40, PEOPLE = 1000;
      let shape = SHAPES.bell, x = 0.82, time = 0, pointer = null, slot = -1, g;
      const xLab = kit.label(), fLab = kit.label(), pLab = kit.label("hot"), listLab = kit.label();
      listLab.innerHTML = "sorted list";
      kit.choice({ bell: "Bell curve", groups: "Two groups", skewed: "Mostly low" }, "bell", (k) => { shape = SHAPES[k]; slot = -1; kit.restart(); });
      kit.box.addEventListener("pointermove", (e) => {
        const r = kit.box.getBoundingClientRect();
        pointer = clamp((((e.clientX - r.left) / r.width) * kit.w - g.x0) / g.xw, 0.01, 0.99);
      });
      kit.box.addEventListener("pointerleave", () => (pointer = null));
      const X = (t) => g.x0 + t * g.xw, Y = (f) => g.base - f * g.yh;
      const placeSlot = (s, on) => {
        for (let j = 0; j < kit.n; j++) if (j % 20 >= 15 && ((j / 20) | 0) % SLOTS === s) placeGrain(j, on);
      };
      const placeGrain = (j, on) => {
        const role = j % 20, D = kit.D, u = kit.u[j], v = kit.v[j];
        if (role < 9) { kit.put(j, X(u), Y(shape.F(u)) + kit.g[j] * 1.5 * D, 0.75); return; }       // the curve
        if (role < 12) { const t = shape.inverse(u); kit.put(j, X(t), g.base - v * shape.height(t) * g.yh * 0.42, 0.22); return; }
        if (role < 15) {                                                                          // up, then across
          const f = shape.F(x), up = Y(f), upLen = g.base - up, along = u * (upLen + X(x) - g.list - g.listW);
          if (along < upLen) kit.put(j, X(x) + kit.g[j] * 0.7 * D, g.base - along, 1);
          else kit.put(j, X(x) - (along - upLen), up + kit.g[j] * 0.7 * D, 1);
          return;
        }
        const s = ((j / 20) | 0) % SLOTS, h = g.yh / SLOTS;                                          // the sorted list
        kit.put(j, g.list + u * g.listW * (on ? 1.35 : 1), g.base - (s + 0.15 + v * 0.7) * h, on ? 1 : 0.3);
      };
      const point = () => {
        for (let j = 0; j < kit.n; j++) { const r = j % 20; if (r >= 12 && r < 15) placeGrain(j); }
        const f = shape.F(x), s = Math.min(SLOTS - 1, (f * SLOTS) | 0);
        if (s !== slot) { if (slot >= 0) placeSlot(slot, false); placeSlot(s, true); slot = s; }
        xLab.innerHTML = `score <b>${Math.round(x * 100)}</b>`;
        fLab.innerHTML = `<b>${Math.round(f * 100)}%</b> are lower`;
        pLab.textContent = `position ${Math.round(f * PEOPLE)} of ${PEOPLE.toLocaleString("en-US")}`;
        const D = kit.D;
        kit.at(xLab, X(x), g.base + 6 * D, 0.5);
        kit.at(fLab, X(x) + 10 * D, Y(f) + (f > 0.5 ? 8 : -26) * D);
        kit.at(pLab, g.list + g.listW + 12 * D, Y(f) - 24 * D);
      };
      return {
        layout() {
          const { w, h, D } = kit;
          g = { list: 16 * D, listW: 34 * D, x0: Math.max(w * 0.12, 74 * D), base: h - 34 * D, yh: h - 92 * D };
          g.xw = w - g.x0 - 18 * D;
          kit.at(listLab, g.list, g.base + 6 * D);
        },
        draw() { slot = -1; for (let j = 0; j < kit.n; j++) placeGrain(j, false); point(); },
        tick(dt) {
          time += dt;
          const goal = pointer != null ? pointer : still ? 0.82 : 0.82 + (shape === SHAPES.skewed ? 0.55 : 0.36) * (Math.cos(time / 2600) - 1);
          const next = x + (clamp(goal, 0.04, 0.97) - x) * Math.min(1, dt / (pointer != null ? 60 : 200));
          if (Math.abs(next - x) > 0.0004) { x = next; point(); }
        },
      };
    },

    /* 3. A few samples decide where to cut */
    sample(kit) {
      const PIECES = 8, PER = 8, S = PIECES * PER, shape = SHAPES.groups;
      let xs = [], cuts = [], dropped = 0, cutOn = false, g;
      const note = kit.label("wrap"), shares = range(PIECES).map(() => kit.label());
      const lines = range(PIECES - 1).map(() => kit.line());
      kit.button("New sample ↻", () => kit.restart());
      const X = (t) => g.x0 + t * g.xw;
      const lift = (t) => (cutOn ? (pieceOf(t, cuts) % 2 ? 0.22 : 0.62) : 0.36);
      const placeGrain = (j) => {
        const u = kit.u[j], v = kit.v[j], D = kit.D;
        if (j % 4) { const t = shape.inverse(u); kit.put(j, X(t), g.base - v * shape.height(t) * g.yh, lift(t)); return; }
        const s = (j >> 2) % S, down = s < dropped, t = xs[s];
        const y = down ? g.base + (12 + v * 18) * D : g.base - (0.15 + 0.7 * ((s * 0.618) % 1)) * shape.height(t) * g.yh;
        if (down) kit.put(j, X(t) + (u - 0.5) * 2.4 * D, y, 1);
        else kit.disc(j, X(t), y, 2.6 * D, 0.5);
      };
      const drawAll = () => { for (let j = 0; j < kit.n; j++) placeGrain(j); };
      const hideCuts = () => { lines.forEach((l) => (l.style.opacity = 0)); shares.forEach((l) => (l.textContent = "")); };
      const say = (html) => { note.innerHTML = html; kit.at(note, 14 * kit.D, 10 * kit.D); };
      return {
        layout() {
          const { w, h, D } = kit;
          g = { x0: 14 * D, xw: w - 28 * D, base: h - 66 * D, yh: h - 118 * D };
        },
        draw() {
          xs = range(S).map(() => shape.inverse(R()));
          cuts = cutsOf(xs, PIECES); dropped = 0; cutOn = false;
          hideCuts(); drawAll();
          say("all the values: tall where they are common");
        },
        steps() {
          const list = [[900, () => say(`pick <b>${S}</b> at random`)]];
          for (let s = 0; s < S; s++) list.push([1000 + s * 28, () => { dropped = s + 1; for (let j = s * 4; j < kit.n; j += 4 * S) placeGrain(j); }]);
          list.push([3400, () => {
            cutOn = true; drawAll();
            say(`cut after every <b>${PER}</b> samples: share of all values in each piece`);
            const edges = [0, ...cuts, 1], D = kit.D;
            cuts.forEach((c, i) => {
              lines[i].style.opacity = 1;
              lines[i].style.height = `${(g.base + 32 * D - 36 * D) / D}px`;
              lines[i].style.transform = `translate(${X(c) / D}px, 36px)`;
            });
            shares.forEach((l, i) => {
              const a = edges[i], b = edges[i + 1];
              l.innerHTML = `<b>${Math.round((shape.F(b) - shape.F(a)) * 100)}%</b>`;
              if (((b - a) * g.xw) / D < l.offsetWidth + 2) l.textContent = "";    // no room
              kit.at(l, X((a + b) / 2), g.base + 38 * D, 0.5);
            });
          }]);
          return list;
        },
        hold: 5200,
      };
    },

    /* 4. Every value moves to its piece */
    split(kit) {
      const PIECES = 4;
      let n, vals = [], piece = [], where = [], placed = 0, g;
      const top = kit.label("wrap"), names = range(PIECES).map(() => kit.label());
      kit.button("Again ↻", () => kit.restart());
      const slotX = (i) => g.x0 + i * g.sw;
      const outX = (id) => g.x0 + piece[id] * g.gap + where[id] * g.osw;
      const placeBar = (id, b) => kit.each(id, n, (j) => {
        if (id < placed) kit.bar(j, outX(id) + g.osw * 0.14, g.osw * 0.72, g.base2, vals[id] * g.bh, b);
        else kit.bar(j, slotX(id) + g.sw * 0.14, g.sw * 0.72, g.base1, vals[id] * g.bh, b);
      });
      const say = (d, html, y) => { d.innerHTML = html; kit.at(d, 14 * kit.D, y); };
      return {
        layout() {
          const { w, h, D } = kit;
          n = w / D > 640 ? 64 : 36;
          g = { x0: 16 * D, base1: h * 0.46, base2: h - 30 * D, bh: h * 0.46 - 40 * D, gap: 26 * D };
          g.xw = w - 32 * D; g.sw = g.xw / n; g.osw = (g.xw - g.gap * (PIECES - 1)) / n;
        },
        draw() {
          vals = range(n).map(() => clamp(SHAPES.groups.inverse(R()), 0.04, 1));
          const cuts = cutsOf(shuffled(vals).slice(0, n / 2), PIECES);
          piece = vals.map((x) => pieceOf(x, cuts));
          where = [];
          let next = 0;
          for (let p = 0; p < PIECES; p++) piece.forEach((q, id) => { if (q === p) where[id] = next++; });
          placed = 0;
          for (let id = 0; id < n; id++) placeBar(id, 0.72);
          names.forEach((l, p) => {
            l.innerHTML = `piece <b>${p + 1}</b>`;
            const ids = piece.map((q, id) => (q === p ? id : -1)).filter((id) => id >= 0);
            const mid = ids.length ? (outX(ids[0]) + outX(ids[ids.length - 1]) + g.osw) / 2 : g.x0;
            kit.at(l, mid, g.base2 + 6 * kit.D, 0.5);
            l.style.opacity = ids.length ? 1 : 0;
          });
          say(top, "the list, in random order", 10 * kit.D);
        },
        steps() {
          const each = 4200 / n, list = [];
          for (let id = 0; id < n; id++) {
            list.push([800 + id * each, () => {
              placed = id + 1; placeBar(id, 1);
              say(top, `value <b>${Math.round(vals[id] * 100)}</b> goes to piece <b>${piece[id] + 1}</b>`, 10 * kit.D);
            }]);
            list.push([800 + id * each + 260, () => placeBar(id, 0.72)]);
          }
          list.push([5400, () => say(top, "<b>every piece is below the next one</b>, but still messy inside", 10 * kit.D)]);
          return list;
        },
        hold: 3600,
      };
    },

    /* 5. A straight line inside one piece, then a few swaps */
    spread(kit) {
      const K = 16;
      let vals = [], bucket = [], state = [], x = [], wide = [], swaps = [], done = 0, lo, hi, g;
      const note = kit.label("wrap"), foot = kit.label();
      kit.button("Another piece ↻", () => kit.restart());
      const height = (id) => (0.12 + (0.88 * (vals[id] - lo)) / (hi - lo)) * g.bh;
      const placeBar = (id, b) => kit.each(id, K, (j) => kit.bar(j, x[id], wide[id], state[id] ? g.base2 : g.base1, height(id), b));
      const say = (d, html, y) => { d.innerHTML = html; kit.at(d, 14 * kit.D, y); };
      return {
        layout() {
          const { w, h, D } = kit;
          g = { x0: 16 * D, base1: h * 0.46, base2: h - 30 * D, bh: h * 0.46 - 42 * D, sw: (w - 32 * D) / K };
        },
        draw() {
          // draw again until there is something to tidy, so that step can be seen
          for (let tries = 0; tries < 50; tries++) {
            vals = range(K).map(() => 40 + R() * 10);
            lo = Math.min(...vals); hi = Math.max(...vals);
            bucket = vals.map((v) => bucketOf(v, lo, hi, K));
            const ord = range(K).flatMap((b) => range(K).filter((id) => bucket[id] === b));
            swaps = [];
            for (let i = 1; i < K; i++)
              for (let k = i; k > 0 && vals[ord[k - 1]] > vals[ord[k]]; k--) { [ord[k - 1], ord[k]] = [ord[k], ord[k - 1]]; swaps.push([ord[k - 1], ord[k], k]); }
            if (swaps.length >= 2 && swaps.length <= 5) break;
          }
          done = 0;
          state = range(K).map(() => 0);
          x = range(K).map((i) => g.x0 + (i + 0.12) * g.sw);
          wide = range(K).map(() => g.sw * 0.76);
          for (let id = 0; id < K; id++) placeBar(id, 0.72);
          say(note, `one piece: ${K} values from <b>${lo.toFixed(1)}</b> to <b>${hi.toFixed(1)}</b>`, 10 * kit.D);
          say(foot, "buckets 1 to 16", g.base2 + 6 * kit.D);
        },
        steps() {
          const list = [], each = 420;
          for (let id = 0; id < K; id++) {
            const t = 1400 + id * each;
            list.push([t, () => {
              const mates = range(K).filter((q) => bucket[q] === bucket[id]), w = (g.sw * 0.76) / mates.length;
              state[id] = 1; x[id] = g.x0 + (bucket[id] + 0.12) * g.sw + mates.indexOf(id) * w; wide[id] = w * (mates.length > 1 ? 0.88 : 1);
              placeBar(id, 1);
              say(note, `<b>${vals[id].toFixed(1)}</b> is ${Math.round((100 * (vals[id] - lo)) / (hi - lo))}% of the way up <span class="hot">→ bucket ${bucket[id] + 1} of ${K}</span>`, 10 * kit.D);
            }]);
            list.push([t + 380, () => placeBar(id, 0.72)]);
          }
          let t = 1400 + K * each + 500;
          list.push([t, () => {
            const ord = range(K).flatMap((b) => range(K).filter((id) => bucket[id] === b));
            ord.forEach((id, i) => { x[id] = g.x0 + (i + 0.12) * g.sw; wide[id] = g.sw * 0.76; placeBar(id, 0.72); });
            say(note, "close the gaps, then <b>tidy</b> with insertion sort", 10 * kit.D);
            foot.textContent = "";
          }]);
          t += 1300;
          swaps.forEach(([a, b, k], i) => {
            list.push([t + i * 650, () => {
              x[a] = g.x0 + (k - 1 + 0.12) * g.sw; x[b] = g.x0 + (k + 0.12) * g.sw;
              placeBar(a, 1); placeBar(b, 1); done++;
              say(note, `tidy: <b>${done}</b> small swap${done > 1 ? "s" : ""}`, 10 * kit.D);
            }]);
            list.push([t + i * 650 + 420, () => { placeBar(a, 0.72); placeBar(b, 0.72); }]);
          });
          list.push([t + swaps.length * 650 + 300, () => {
            say(note, `<b>sorted</b>, with only ${swaps.length} swaps`, 10 * kit.D);
            kit.blast(kit.w / 2, g.base2 - g.bh / 2, 0.25);
          }]);
          return list;
        },
        hold: 3000,
      };
    },

    /* 6. As many buckets as values: how many end up sharing? */
    luck(kit) {
      let n, vals = [], level = [], sizes = [], moves = 0, dropped = 0, throws = 0, total = 0, counted = 0, g;
      const note = kit.label("wrap"), foot = kit.label("wrap");
      kit.button("Throw again ↻", () => kit.restart());
      const placeDisc = (id, b) => {
        const down = id < dropped, bucket = (vals[id] * n) | 0;
        const x = down ? g.x0 + (bucket + 0.5) * g.sw : g.x0 + (id + 0.5) * g.sw;
        const y = down ? g.base - (level[id] * 2 + 1) * g.r : g.top + ((id * 0.618) % 1) * 22 * kit.D;
        kit.each(id, n, (j) => kit.disc(j, x, y, g.r, b));
      };
      const say = (html) => { note.innerHTML = html; kit.at(note, 14 * kit.D, 10 * kit.D); };
      const tally = () => {
        const c = [0, 0, 0, 0];
        sizes.forEach((s) => c[Math.min(3, s)]++);
        const pc = (k) => `<b>${Math.round((100 * c[k]) / n)}%</b>`;
        return `buckets with none ${pc(0)} · one ${pc(1)} · two ${pc(2)} · more ${pc(3)}`;
      };
      return {
        layout() {
          const { w, h, D } = kit;
          n = w / D > 640 ? 60 : 30;
          g = { x0: 16 * D, base: h - 36 * D, top: 56 * D };
          g.sw = (w - 32 * D) / n;
          g.r = Math.min(g.sw * 0.46, (h - 100 * D) / 14, 9 * D);                    // room for a stack of 7
        },
        draw() {
          vals = range(n).map(R);
          sizes = new Array(n).fill(0); level = [];
          moves = 0; dropped = 0;
          for (let id = 0; id < n; id++) {
            level[id] = sizes[(vals[id] * n) | 0]++;
            // tidying moves a value past every bigger one that reached its bucket first
            for (let k = 0; k < id; k++) if (((vals[k] * n) | 0) === ((vals[id] * n) | 0) && vals[k] > vals[id]) moves++;
          }
          sizes.fill(0);
          for (let id = 0; id < n; id++) placeDisc(id, 0.4);
          say(`<b>${n}</b> values, <b>${n}</b> buckets`);
          foot.innerHTML = throws ? `average over ${throws} throw${throws > 1 ? "s" : ""}: <b>${(total / counted).toFixed(2)}</b> moves per value` : "each column is one bucket";
          kit.at(foot, 14 * kit.D, g.base + 10 * kit.D);
        },
        steps() {
          const list = [], each = 3600 / n;
          for (let id = 0; id < n; id++) list.push([1000 + id * each, () => {
            dropped = id + 1; sizes[(vals[id] * n) | 0]++;
            placeDisc(id, 0.7);
            say(tally());
          }]);
          list.push([5400, () => {
            for (let id = 0; id < n; id++) placeDisc(id, sizes[(vals[id] * n) | 0] > 1 ? 1 : 0.28);
            say("only values that <b>share a bucket</b> can be in the wrong order");
          }]);
          list.push([7800, () => {
            throws++; total += moves; counted += n;
            say(`tidying takes <span class="hot">${moves} small moves</span> for ${n} values`);
            foot.innerHTML = `average over ${throws} throw${throws > 1 ? "s" : ""}: <b>${(total / counted).toFixed(2)}</b> moves per value`;
            kit.at(foot, 14 * kit.D, g.base + 10 * kit.D);
          }]);
          return list;
        },
        hold: 3600,
      };
    },

    /* 7. A crowded bucket, and a value that repeats */
    wrong(kit) {
      const K = 40;
      let mode = "crowded", vals = [], px = [], py = [], pr = [], g;
      const note = kit.label("wrap"), marks = range(3).map(() => kit.label());
      kit.choice({ crowded: "Crowded bucket", repeated: "Repeated value" }, "crowded", (k) => { mode = k; kit.restart(); });
      const placeDisc = (id, b) => kit.each(id, K, (j) => kit.disc(j, px[id], py[id], pr[id], b));
      const go = (id, x, y, b) => { px[id] = x; py[id] = y; placeDisc(id, b); };
      const say = (html) => { note.innerHTML = html; kit.at(note, 14 * kit.D, 10 * kit.D); };
      const mark = (i, html, x, y, ax = 0.5) => { marks[i].innerHTML = html; kit.at(marks[i], x, y, ax); };
      const CROWD = 28;                                     // how many share one bucket in the first mode

      const crowdedSteps = () => {
        const list = [], order = vals.map((v, id) => id).sort((a, b) => vals[a] - vals[b]);
        const stacks = new Map(), D = kit.D;
        range(K).forEach((id) => list.push([1100 + id * 55, () => {
          const b = bucketOf(vals[id], 0, 1, K), level = stacks.get(b) || 0;
          stacks.set(b, level + 1);
          go(id, g.x0 + (b + 0.5) * g.sw, g.base - (level * 2 + 1) * g.r, 0.75);
        }]));
        list.push([1100, () => { stacks.clear(); say(`spread ${K} values into ${K} buckets`); }]);
        list.push([3700, () => {
          say("a few huge values stretched the line, so <b>one bucket is crowded</b>");
          mark(0, `<span class="hot">← ${CROWD} values in one bucket</span>`, g.x0 + g.sw + 6 * D, g.base - CROWD * g.r, 0);
        }]);
        list.push([6300, () => {
          marks[0].textContent = "";
          say("<b>zoom in:</b> spread only that bucket, using its own smallest and largest");
          const crowd = order.slice(0, CROWD), lo = vals[crowd[0]], hi = vals[crowd[CROWD - 1]], w = (g.xw * 0.74) / CROWD, up = new Map();
          crowd.forEach((id) => {
            const b = bucketOf(vals[id], lo, hi, CROWD), level = up.get(b) || 0;
            up.set(b, level + 1);
            go(id, g.x0 + (b + 0.5) * w, g.base - (level * 2 + 1) * g.r, 1);
          });
          order.slice(CROWD).forEach((id, i) => go(id, g.x0 + g.xw * (0.8 + (0.2 * (i + 0.5)) / (K - CROWD)), g.base - g.r, 0.25));
          mark(1, "the crowded bucket, enlarged", g.x0 + g.xw * 0.37, g.base + 10 * D);
          mark(2, "the rest", g.x0 + g.xw * 0.9, g.base + 10 * D);
        }]);
        list.push([9000, () => {
          marks[1].textContent = marks[2].textContent = "";
          order.forEach((id, i) => go(id, g.x0 + (i + 0.5) * g.sw, g.base - g.r, 0.75));
          say("tidy up, and it is <b>sorted</b>");
        }]);
        return list;
      };

      const repeatedSteps = () => {
        const list = [], D = kit.D, groups = [[], [], []];
        range(K).forEach((id) => groups[vals[id] < 0.5 ? 0 : vals[id] > 0.5 ? 2 : 1].push(id));
        const centre = [0.17, 0.5, 0.83], cols = 5, step = g.R * 2.5;
        const seat = (t, i, count) => {
          const rows = Math.ceil(count / cols), c = i % cols, r = (i / cols) | 0;
          return [g.x0 + centre[t] * g.xw + (c - (cols - 1) / 2) * step, g.base - g.R - (rows - 1 - r) * step];
        };
        list.push([1000, () => {
          say("one pass: is it smaller, equal or larger?");
          ["smaller", `equal`, "larger"].forEach((w, t) => mark(t, w, g.x0 + centre[t] * g.xw, g.base + 10 * D));
        }]);
        const seen = [0, 0, 0];
        list.push([1050, () => seen.fill(0)]);
        range(K).forEach((id) => list.push([1100 + id * 85, () => {
          const t = groups.findIndex((q) => q.includes(id));
          go(id, ...seat(t, seen[t]++, groups[t].length), t === 1 ? 1 : 0.6);
        }]));
        list.push([5000, () => {
          say(`<b>${groups[1].length} equal values: already in order, nothing left to do</b>`);
          mark(1, `<span class="hot">equal ✓ done</span>`, g.x0 + 0.5 * g.xw, g.base + 10 * D);
          kit.blast(g.x0 + 0.5 * g.xw, g.base - step * 2, 0.2);
        }]);
        list.push([7600, () => {
          say("sort only what is left on each side");
          [0, 2].forEach((t) => {
            groups[t].slice().sort((a, b) => vals[a] - vals[b]).forEach((id, i) => go(id, ...seat(t, i, groups[t].length), 0.75));
            mark(t, `${t ? "larger" : "smaller"} ✓`, g.x0 + centre[t] * g.xw, g.base + 10 * D);
          });
        }]);
        return list;
      };

      return {
        layout() {
          const { w, h, D } = kit;
          g = { x0: 18 * D, xw: w - 36 * D, base: h - 44 * D };
          g.sw = g.xw / K;
          g.r = Math.min(g.sw * 0.46, (h - 100 * D) / (2 * CROWD), 7 * D);       // stacks must fit
          g.R = Math.min((g.xw * 0.3) / (5 * 2.5), (h - 110 * D) / (5 * 2.5), 14 * D);
        },
        draw() {
          marks.forEach((m) => (m.textContent = ""));
          const { h } = kit;
          if (mode === "crowded") {
            vals = shuffled(range(K).map((i) => (i < CROWD ? R() * 0.024 : i === K - 1 ? 1 : 0.08 + R() * 0.92)));
            pr = vals.map(() => g.r);
            range(K).forEach((i) => go(i, g.x0 + (i + 0.5) * g.sw, h * 0.42, 0.5));
            say("40 values in random order");
          } else {
            vals = shuffled(range(K).map((i) => (i < 20 ? 0.5 : i % 2 ? 0.1 + R() * 0.32 : 0.58 + R() * 0.4)));
            pr = vals.map((v) => g.R * (0.3 + 0.7 * v));
            const cols = 20, sw = g.xw / cols;
            range(K).forEach((i) => go(i, g.x0 + ((i % cols) + 0.5) * sw, h * 0.34 + ((i / cols) | 0) * g.R * 2.6, 0.55));
            say("a bigger dot is a bigger value, and <b>half of them are equal</b>");
          }
        },
        steps: () => (mode === "crowded" ? crowdedSteps() : repeatedSteps()),
        hold: 3000,
      };
    },

    /* 8. Threads from values to buckets: a rule that only goes up never crosses them */
    order(kit) {
      const shape = SHAPES.groups;
      const RULES = {
        good: (x) => shape.F(x),
        poor: (x) => x,
        terrible: (x) => (x < 0.6 ? 0.1 + x * 0.05 : 0.86 + x * 0.05),
        broken: (x) => clamp(shape.F(x) + 0.17 * Math.sin(x * 24), 0, 0.999),       // goes up and down
      };
      let rule = "good", n = 0, vals = [], g;
      const note = kit.label("wrap"), foot = kit.label();
      kit.choice({ good: "Good guess", poor: "Poor guess", terrible: "Terrible guess", broken: "Broken rule" }, "good", (k) => { rule = k; kit.restart(); });
      kit.button("New values ↻", () => { vals = []; kit.restart(); });
      return {
        layout() {
          const { w, h, D } = kit, count = w / D > 640 ? 32 : 18;
          if (count !== n) { n = count; vals = []; }
          g = { x0: 18 * D, xw: w - 36 * D, top: 64 * D, base: h - 38 * D };
          g.sw = g.xw / n;
          g.r = Math.min(g.sw * 0.4, (h * 0.5) / (2 * n), 6 * D);                    // even one full stack must fit
        },
        draw() {
          if (!vals.length) vals = range(n).map(() => clamp(shape.inverse(R()), 0.01, 0.99)).sort((a, b) => a - b);
          const bucket = vals.map((x) => Math.min(n - 1, (RULES[rule](x) * n) | 0));
          const size = new Array(n).fill(0), level = bucket.map((b) => size[b]++);
          const crossed = new Array(n).fill(false);
          let crossings = 0;
          for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (bucket[a] > bucket[b]) { crossings++; crossed[a] = crossed[b] = true; }
          for (let id = 0; id < n; id++) {
            const x1 = g.x0 + vals[id] * g.xw, x2 = g.x0 + (bucket[id] + 0.5) * g.sw, y2 = g.base - (level[id] * 2 + 1) * g.r;
            const end = g.base - (size[bucket[id]] * 2 + 1) * g.r;              // threads of one bucket meet above its stack
            kit.each(id, n, (j) => {
              const role = ((j / n) | 0) % 5, u = kit.u[j];
              if (role === 0) kit.disc(j, x1, g.top, g.r, 0.9);
              else if (role === 1) kit.disc(j, x2, y2, g.r, 0.9);
              else kit.put(j, x1 + (x2 - x1) * u + kit.g[j] * 0.5 * kit.D, g.top + (end - g.top) * u, crossed[id] ? 1 : 0.5);
            });
          }
          const most = Math.max(...size);
          note.innerHTML = crossings
            ? `<span class="hot">${crossings} crossing${crossings > 1 ? "s" : ""}</span>: these values would come out in the <b>wrong order</b>`
            : `<b>0 crossings</b>, fullest bucket holds <b>${most}</b>: ${most <= 5 ? "<b>correct</b>, and quick to tidy" : "still <b>correct</b>, only slower to tidy"}`;
          kit.at(note, 14 * kit.D, 10 * kit.D);
          foot.textContent = "top: the values in order · bottom: the buckets";
          kit.at(foot, 14 * kit.D, g.base + 10 * kit.D);
        },
      };
    },

    /* 9. Memory: one big step against two small ones */
    memory(kit) {
      const LINES = 128, PER_LINE = 8, VALUES = LINES * PER_LINE, SEGMENTS = 8, CLOSE = 20, SLOW = 12;
      const SEG_LINES = LINES / SEGMENTS;
      let sides = [], g;
      const heads = [kit.label(), kit.label()];
      kit.button("Again ↻", () => kit.restart());
      // The block of memory that each write touches, in order.
      const oneStep = () => shuffled(range(VALUES)).map((p) => (p / PER_LINE) | 0);
      const twoSteps = () => {
        const out = [], filled = new Array(SEGMENTS).fill(0);
        shuffled(range(VALUES).map((i) => i % SEGMENTS)).forEach((s) => out.push(s * SEG_LINES + ((filled[s]++ / PER_LINE) | 0)));
        for (let s = 0; s < SEGMENTS; s++) shuffled(range(SEG_LINES * PER_LINE)).forEach((p) => out.push(s * SEG_LINES + ((p / PER_LINE) | 0)));
        return out;
      };
      const start = () => {
        sides = [["One big step", oneStep()], ["Two small steps", twoSteps()]].map(([name, work]) =>
          ({ name, work, i: 0, slow: 0, budget: 0, close: [], used: new Uint8Array(LINES), done: false }));
      };
      // A block close to the CPU is packed and bright; any other is thin and dim.
      const paint = (k, line) => {
        const s = sides[k], P = g.panel[k], c = line % g.cols, r = (line / g.cols) | 0;
        const near = s.close.includes(line), size = near ? 0.6 : 0.86, b = near ? 1 : s.used[line] ? 0.2 : 0.07;
        const x = P.x + (c + 0.5) * g.cw, y = P.y + (r + 0.5) * g.ch, w = size * (near ? Math.min(g.cw, g.ch * 1.6) : g.cw), h = size * g.ch;
        kit.each(k * LINES + line, 2 * LINES, (j) => kit.put(j, x + (kit.u[j] - 0.5) * w, y + (kit.v[j] - 0.5) * h, b));
      };
      const title = (k) => {
        const s = sides[k];
        heads[k].innerHTML = `<b>${s.name}</b>${s.done ? ' <span class="up">✓ done</span>' : ""}<br>${s.i.toLocaleString("en-US")} moves · <span class="${k ? "" : "hot"}">${s.slow.toLocaleString("en-US")} slow trips</span>`;
        kit.at(heads[k], g.panel[k].x, g.panel[k].y - 46 * kit.D);
      };
      const run = (k, units) => {
        const s = sides[k];
        s.budget += units;
        const dirty = new Set();
        while (!s.done && s.budget > 0) {
          const line = s.work[s.i++], at = s.close.indexOf(line);
          s.budget -= 1;
          if (at >= 0) s.close.splice(at, 1);
          else {
            s.slow++; s.budget -= SLOW - 1; dirty.add(line);
            if (s.close.length >= CLOSE) dirty.add(s.close.shift());   // the block used longest ago has to go
          }
          s.close.push(line); s.used[line] = 1;
          if (s.i >= s.work.length) s.done = true;
        }
        dirty.forEach((line) => paint(k, line));
        title(k);
        if (s.done && k === 1 && !still) kit.blast(g.panel[k].x + g.panel[k].w / 2, g.panel[k].y + g.panel[k].h / 2, 0.25);
      };
      let rest = 0;
      return {
        layout() {
          const { w, h, D } = kit, side = w / D > 640, pad = 18 * D;
          g = side
            ? { cols: 8, panel: [0, 1].map((k) => ({ x: pad + k * (w / 2), y: 62 * D, w: w / 2 - pad * 2, h: h - 82 * D })) }
            : { cols: 16, panel: [0, 1].map((k) => ({ x: pad, y: 58 * D + k * (h / 2), w: w - pad * 2, h: h / 2 - 72 * D })) };
          g.cw = g.panel[0].w / g.cols; g.ch = g.panel[0].h / (LINES / g.cols);
        },
        draw() {
          start(); rest = 0;
          for (let k = 0; k < 2; k++) { for (let line = 0; line < LINES; line++) paint(k, line); title(k); }
        },
        tick(dt) {
          if (sides.every((s) => s.done)) { rest += dt; if (rest > 4500 && !still) kit.restart(); return; }
          if (still && !kit.asked) return;
          for (let k = 0; k < 2; k++) if (!sides[k].done) run(k, still ? 1e9 : dt * 1.2);
        },
        finish() { for (let k = 0; k < 2; k++) run(k, 1e9); },
      };
    },

    /* 10. The real measurements */
    speed(kit) {
      const SIZES = MEASURED.sizes;
      const LINES = [
        { name: "last version", ns: MEASURED.last, b: 0.42, thick: 1.6 },
        { name: "std::sort", ns: MEASURED.std, b: 0.6, thick: 1.3 },
        { name: "this version", ns: MEASURED.now, b: 1, thick: 1.8 },
      ];
      const TOP = 65, DRAW_MS = 3600;
      const at = SIZES.map((n) => (Math.log10(n) - 2) / 5);
      let scan = 0, g;
      const names = LINES.map((l, i) => { const d = kit.label(i === 2 ? "hot" : ""); d.textContent = l.name; return d; });
      const ticks = [1e2, 1e3, 1e4, 1e5, 1e6, 1e7].map((n) => { const d = kit.label(); d.textContent = pretty(n); return [d, n]; });
      const levels = [0, 20, 40, 60].map((v) => { const d = kit.label(); d.textContent = v; return [d, v]; });
      const unit = kit.label();
      unit.textContent = "nanoseconds per value";
      const read = kit.label(), rule = kit.line();
      rule.style.opacity = 0;
      kit.button("Draw again ↻", () => kit.restart());
      kit.box.addEventListener("pointermove", (e) => {
        if (!g || scan < 1) return;
        const r = kit.box.getBoundingClientRect(), t = (((e.clientX - r.left) / r.width) * kit.w - g.x0) / g.xw;
        let i = 0;
        at.forEach((a, k) => { if (Math.abs(a - t) < Math.abs(at[i] - t)) i = k; });
        rule.style.opacity = 1; unit.style.opacity = 0;
        rule.style.height = `${(g.base - 40 * kit.D) / kit.D}px`;
        rule.style.transform = `translate(${X(at[i]) / kit.D}px, 40px)`;
        read.innerHTML = `<b>${pretty(SIZES[i])}</b> values: last ${LINES[0].ns[i]} · std ${LINES[1].ns[i]} · <span class="hot">this ${LINES[2].ns[i]} ns</span><br>${versusStd(i)}`;
        kit.at(read, kit.w, 10 * kit.D, 1);
      });
      kit.box.addEventListener("pointerleave", () => { rule.style.opacity = 0; unit.style.opacity = 1; read.textContent = ""; });
      const X = (t) => g.x0 + t * g.xw, Y = (v) => g.base - (v / TOP) * g.yh;
      const value = (ns, t) => { let i = 0; while (i < at.length - 2 && at[i + 1] < t) i++; return ns[i] + ((ns[i + 1] - ns[i]) * (t - at[i])) / (at[i + 1] - at[i]); };
      const placeAll = () => {
        for (let j = 0; j < kit.n; j++) {
          const role = j % 10, u = kit.u[j];
          if (role === 9) { kit.put(j, X(u), g.base + kit.g[j] * 0.6 * kit.D, 0.3); continue; }
          const l = LINES[role < 3 ? 0 : role < 5 ? 1 : 2], t = Math.min(u, scan);
          kit.put(j, X(t) + (u > scan ? kit.g[j] * 3 * kit.D : 0), Y(value(l.ns, t)) + kit.g[j] * l.thick * kit.D, u > scan ? l.b * 0.5 : l.b);
        }
      };
      return {
        layout() {
          const { w, h, D } = kit;
          g = { x0: 40 * D, base: h - 34 * D, yh: h - 84 * D };
          g.xw = w - g.x0 - Math.max(...names.map((d) => d.offsetWidth)) * D - 26 * D;
          ticks.forEach(([d, n]) => kit.at(d, X((Math.log10(n) - 2) / 5), g.base + 8 * D, 0.5));
          kit.at(unit, 8 * D, 10 * D);
          levels.forEach(([d, v]) => kit.at(d, 8 * D, Y(v) - 10 * D));
          names.forEach((d, i) => kit.at(d, X(1) + 10 * D, Y(LINES[i].ns[10]) - 10 * D));
        },
        draw() { scan = 0; placeAll(); },
        tick(dt) { if (scan < 1 && !still) { scan = Math.min(1, scan + dt / DRAW_MS); placeAll(); } },
        finish() { scan = 1; placeAll(); },
      };
    },
  };

  const how = (api, ui) => {
    const page = ui.stage.closest(".page"), boxes = [...page.querySelectorAll("[data-scene]")];
    // The list of steps at the top. These are buttons, because the address after # picks the page.
    const nav = page.querySelector(".how-nav");
    nav.innerHTML = "";
    page.querySelectorAll(".how-step").forEach((step) => {
      const num = step.querySelector(".how-num"), b = el("button", "how-jump");
      b.type = "button";
      b.innerHTML = `${num ? `<span>${num.textContent}</span> ` : ""}${step.querySelector("h3").textContent}`;
      b.addEventListener("click", () => step.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" }));
      nav.appendChild(b);
    });
    const show = [-1, -1];                                  // which scene each half of the dust is showing
    let half = [], last = 0;

    const scenes = boxes.map((box) => {
      box.innerHTML = "";
      const controls = box.parentElement.querySelector(".demo-controls");
      controls.innerHTML = "";
      const kit = makeKit(api, box, controls);
      const s = { kit, scene: null, steps: [], next: 0, time: 0 };
      kit.asked = false;
      kit.restart = () => { kit.asked = true; if (show.includes(scenes.indexOf(s))) begin(s); };
      s.scene = SCENES[box.dataset.scene](kit);
      if (s.scene.steps && !still) {
        s.pause = kit.button("Pause", () => hold(s, !s.paused), true);
        s.pause.classList.add("how-pause");
      }
      return s;
    });

    const hold = (s, on) => { s.paused = on; if (s.pause) s.pause.textContent = on ? "Play" : "Pause"; };
    // Starts a scene from the beginning. With reduced motion it jumps to the finished picture.
    const begin = (s) => {
      hold(s, false);
      s.scene.draw();
      s.steps = s.scene.steps ? s.scene.steps().sort((a, b) => a[0] - b[0]) : [];
      s.next = 0; s.time = 0;
      if (still) { s.steps.forEach(([, act]) => act()); s.next = s.steps.length; if (s.scene.finish) s.scene.finish(); }
    };
    const middle = (s) => s.kit.pageY + s.kit.h / 2;
    // The scene nearest the middle of the window, and its nearest neighbor.
    const choose = () => {
      const centre = window.scrollY * api.dpr + (window.innerHeight * api.dpr) / 2;
      const far = (k) => (scenes[k] ? Math.abs(middle(scenes[k]) - centre) : Infinity);
      let a = 0;
      scenes.forEach((_, k) => { if (far(k) < far(a)) a = k; });
      const b = far(a - 1) < far(a + 1) ? a - 1 : a + 1;
      [a, b].forEach((k) => {
        if (!scenes[k] || show[k % 2] === k) return;
        show[k % 2] = k;
        begin(scenes[k]);
      });
    };
    const offset = (e) => { let x = 0, y = 0; for (; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return { x, y }; };

    return {
      layout() {
        const D = api.dpr, count = api.idx.length, home = offset(ui.stage);
        const parts = Math.min(2, scenes.length);            // a page with one scene gives it all the dust
        half = range(parts).map((k) => {
          const ids = Int32Array.from({ length: Math.floor((count - k + parts - 1) / parts) }, (_, i) => api.idx[i * parts + k]);
          return { ids, u: Float32Array.from(ids, R), v: Float32Array.from(ids, R), g: Float32Array.from(ids, gauss) };
        });
        scenes.forEach((s, k) => {
          const at = offset(s.kit.box);
          Object.assign(s.kit, half[k % 2], {
            n: half[k % 2].ids.length, D, x: (at.x - home.x) * D, y: (at.y - home.y) * D,
            w: s.kit.box.offsetWidth * D, h: s.kit.box.offsetHeight * D, pageY: at.y * D,
          });
          s.scene.layout();
        });
        show[0] = show[1] = -1;
        choose();
      },
      tick(now) {
        const dt = Math.min(60, now - last || 16);
        last = now;
        if (api.busy) return;
        choose();
        show.forEach((k) => {
          const s = scenes[k];
          if (!s) return;
          const y = middle(s) / api.dpr - window.scrollY;
          if (y < 0 || y > window.innerHeight) return;       // wait until the picture can be seen
          if (s.scene.tick) s.scene.tick(dt);
          if (!s.steps.length || still || s.paused) return;
          s.time += dt;
          while (s.next < s.steps.length && s.steps[s.next][0] <= s.time) s.steps[s.next++][1]();
          if (s.next === s.steps.length && s.time > s.steps[s.next - 1][0] + (s.scene.hold || 3000)) begin(s);
        });
      },
      destroy() { scenes.forEach((s) => { s.kit.box.innerHTML = ""; s.kit.controls.innerHTML = ""; }); nav.innerHTML = ""; },
    };
  };

  // project-demos.js adds its scenes here, and reuses the explainer page and the helpers.
  window.DUST = { SCENES, how, el, range, shuffled, clamp, gauss, pretty, still };

  window.DEMOS = window.DEMOS || {};
  window.DEMOS["projects/sort"] = racepage;
  window.DEMOS["projects/sort/how"] = how;
})();
