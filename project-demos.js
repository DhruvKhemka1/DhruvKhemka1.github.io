/* Explainer scenes for the order book, the crossover analyzer and Unsaid.
 * Load this after sort-demos.js: it adds scenes to that file's explainer page (see "HOW IT
 * WORKS" there for what a scene is) and registers the pages that use them.
 */
(() => {
  const { SCENES, how, el, range, shuffled, clamp, gauss, pretty, still } = window.DUST;
  const R = Math.random;
  const int = (a, b) => a + ((R() * (b - a + 1)) | 0);          // a random whole number from a to b

  const say = (kit, d, html, y = 10) => { d.innerHTML = html; kit.at(d, 14 * kit.D, y * kit.D); };
  // The same along the bottom edge, however many lines it takes.
  const sayLow = (kit, d, html) => { d.innerHTML = html; kit.at(d, 14 * kit.D, kit.h - (d.offsetHeight + 9) * kit.D); };
  const ring = (kit, j, x, y, r, b, tint) => {
    const a = kit.u[j] * 6.2832, q = r * (0.86 + 0.14 * kit.v[j]);
    kit.put(j, x + Math.cos(a) * q, y + Math.sin(a) * q, b, tint);
  };
  // A stippled ball: a hollow shell seen from the front.
  const globe = (kit, j, x, y, r, b, tint) => {
    const a = kit.u[j] * 6.2832, z = kit.v[j] * 2 - 1, q = Math.sqrt(1 - z * z);
    kit.put(j, x + Math.cos(a) * q * r, y + z * r, b, tint);
  };
  // Where the pointer is across the picture, 0 to 1, or null when it is somewhere else.
  const watch = (kit) => {
    const p = { x: null };
    kit.box.addEventListener("pointermove", (e) => { const r = kit.box.getBoundingClientRect(); p.x = (e.clientX - r.left) / r.width; });
    kit.box.addEventListener("pointerleave", () => (p.x = null));
    return p;
  };

  /* =========================================================
     LIMIT ORDER BOOK
     ========================================================= */

  // JavaScript copies of the two Python books, so the test on the page really runs.
  class Book {
    constructor(lifo) { this.lifo = lifo; this.bids = new Map(); this.asks = new Map(); this.bidHeap = []; this.askHeap = []; this.orders = new Map(); this.trades = []; }
    push(h, x) { let i = h.push(x) - 1; while (i && h[(i - 1) >> 1] > h[i]) { const p = (i - 1) >> 1; [h[p], h[i]] = [h[i], h[p]]; i = p; } }
    pop(h) {
      const last = h.pop();
      if (!h.length) return;
      h[0] = last;
      for (let i = 0; ;) {
        let c = 2 * i + 1;
        if (c >= h.length) return;
        if (c + 1 < h.length && h[c + 1] < h[c]) c++;
        if (h[i] <= h[c]) return;
        [h[i], h[c]] = [h[c], h[i]]; i = c;
      }
    }
    cleanTop(levels, heap, sign) {
      while (heap.length) {
        const price = heap[0] * sign, level = levels.get(price);
        while (level.length && level[0].cancelled) level.shift();
        if (level.length) return;
        levels.delete(price); this.pop(heap);
      }
    }
    submit(id, buy, qty, price) {
      const o = { id, qty, cancelled: false }, [levels, heap, sign] = buy ? [this.asks, this.askHeap, 1] : [this.bids, this.bidHeap, -1];
      while (o.qty > 0) {
        this.cleanTop(levels, heap, sign);
        if (!heap.length) break;
        const best = heap[0] * sign;
        if (price != null && (buy ? best > price : best < price)) break;
        const rest = levels.get(best)[0], fill = Math.min(o.qty, rest.qty);
        o.qty -= fill; rest.qty -= fill;
        this.trades.push(buy ? `${id},${rest.id},${best},${fill}` : `${rest.id},${id},${best},${fill}`);
        if (!rest.qty) { levels.get(best).shift(); this.orders.delete(rest.id); }
      }
      if (o.qty > 0 && price != null) {
        const [own, ownHeap, s] = buy ? [this.bids, this.bidHeap, -1] : [this.asks, this.askHeap, 1];
        if (!own.has(price)) { own.set(price, []); this.push(ownHeap, price * s); }
        if (this.lifo) own.get(price).unshift(o); else own.get(price).push(o);   // lifo = the deliberate bug
        this.orders.set(id, o);
      }
    }
    cancel(id) { const o = this.orders.get(id); if (o) { o.cancelled = true; this.orders.delete(id); } }
  }
  class SlowBook {
    constructor() { this.resting = []; this.trades = []; }
    submit(id, buy, qty, price) {
      while (qty > 0) {
        let best = null;                                          // look at every order; earlier ones win ties
        for (const o of this.resting) {
          if (o.buy === buy || (price != null && (buy ? o.price > price : o.price < price))) continue;
          if (!best || (buy ? o.price < best.price : o.price > best.price)) best = o;
        }
        if (!best) break;
        const fill = Math.min(qty, best.qty);
        qty -= fill; best.qty -= fill;
        this.trades.push(buy ? `${id},${best.id},${best.price},${fill}` : `${best.id},${id},${best.price},${fill}`);
        if (!best.qty) this.resting.splice(this.resting.indexOf(best), 1);
      }
      if (qty > 0 && price != null) this.resting.push({ id, buy, qty, price });
    }
    cancel(id) { const i = this.resting.findIndex((o) => o.id === id); if (i >= 0) this.resting.splice(i, 1); }
  }
  // 200 random messages, mixed the same way as in the Python test. Returns [same trades?, how many].
  const compareBooks = (broken) => {
    const fast = new Book(broken), slow = new SlowBook(), ids = [];
    for (let i = 1; i <= 200; i++) {
      const r = R();
      if (r < 0.15 && ids.length) { const id = ids[(R() * ids.length) | 0]; fast.cancel(id); slow.cancel(id); continue; }
      const buy = R() < 0.5, qty = int(1, 20), price = r < 0.25 ? null : int(95, 105);
      fast.submit(i, buy, qty, price); slow.submit(i, buy, qty, price); ids.push(i);
    }
    return [fast.trades.join(";") === slow.trades.join(";"), slow.trades.length];
  };

  Object.assign(SCENES, {
    /* 1. Buyers on the left, sellers on the right, a gap in between */
    "ob-spread"(kit) {
      const LO = 94, HI = 106, COUNT = { 95: 5, 96: 4, 97: 4, 98: 3, 99: 2, 101: 2, 102: 3, 103: 3, 104: 5, 105: 4 };
      const orders = Object.entries(COUNT).flatMap(([p, n]) => range(n).map((level) => ({ p: +p, level })));
      let limit = 98, time = 0, shown = null, g;
      const pointer = watch(kit), note = kit.label("wrap"), mine = kit.label("hot"), gap = kit.label();
      const names = range(11).map((i) => { const d = kit.label(); d.textContent = 95 + i; return [d, 95 + i]; });
      const X = (p) => g.x0 + ((p - LO) / (HI - LO)) * g.xw;
      const hit = (o) => o.p > 100 && o.p <= shown;
      const place = (j) => {
        const role = j % 10;
        if (role < 7) { const o = orders[(((j / 10) | 0) * 7 + role) % orders.length]; kit.disc(j, X(o.p), g.base - (o.level * 2 + 1.1) * g.r, g.r * 0.86, hit(o) ? 1 : 0.42); }
        else if (role < 9) kit.put(j, X(limit) + kit.g[j] * 0.8 * kit.D, g.base - kit.u[j] * g.yh, 0.9);
        else kit.put(j, g.x0 + kit.u[j] * g.xw, g.base + 3 * kit.D + kit.g[j] * 0.6 * kit.D, 0.3);
      };
      const update = (all) => {
        const p = Math.floor(limit), changed = p !== shown;
        shown = p;
        for (let j = 0; j < kit.n; j++) if (all || j % 10 === 7 || j % 10 === 8 || (changed && j % 10 < 7)) place(j);
        const n = orders.filter(hit).length;
        mine.textContent = `your limit ${p}`;
        kit.at(mine, X(limit), 40 * kit.D, 0.5);
        if (changed || all) say(kit, note, n ? `you would trade with <b>${n} sell orders</b>, cheapest first` : "nobody sells that low, so your order <b>waits in the book</b>");
      };
      return {
        layout() {
          const { w, h, D } = kit;
          g = { x0: 10 * D, xw: w - 20 * D, base: h - 54 * D, yh: h - 116 * D };
          g.r = Math.min(g.xw / 12 / 2.3, g.yh / 11, 15 * D);
          names.forEach(([d, p]) => kit.at(d, X(p), g.base + 8 * D, 0.5));
          gap.innerHTML = `◀ buyers · best bid <b>99</b> · best ask <b>101</b> · sellers ▶`;
          kit.at(gap, X(100), g.base + 28 * D, 0.5);
        },
        draw() { update(true); },
        tick(dt) {
          time += dt;
          const goal = pointer.x != null ? LO + ((pointer.x * kit.w - g.x0) / g.xw) * (HI - LO) : still ? 102.5 : 100.4 - 3.6 * Math.cos(time / 2200);
          const next = limit + (clamp(goal, LO + 0.5, HI - 0.5) - limit) * Math.min(1, dt / (pointer.x != null ? 70 : 200));
          if (Math.abs(next - limit) > 0.002) { limit = next; update(false); }
        },
      };
    },

    /* 2. The demo from main.py: price first, then time, one share at a time */
    "ob-priority"(kit) {
      // the resting orders, in the order they arrived; then the two that come in
      const ORDERS = [[1, "sell", 10, 101], [2, "sell", 5, 102], [3, "sell", 8, 101], [4, "buy", 7, 99], [5, "buy", 3, 100], [6, "buy", 12, 101], [7, "sell", 5, null]];
      const ROWS = [102, 101, 100, 99], shares = ORDERS.flatMap(([id, , qty]) => range(qty).map((k) => ({ id, k })));
      const FILLS = [[6, 1, 10], [6, 3, 2], [7, 5, 3], [7, 4, 2]];
      let pos = [], g;
      const note = kit.label("wrap"), log = kit.label("wrap"), rows = ROWS.map((p) => { const d = kit.label(); d.innerHTML = `<b>${p}</b>`; return d; });
      const tags = ORDERS.map(([id]) => { const d = kit.label(); d.textContent = `#${id}`; return d; });
      const incoming = kit.label("hot"), tape = kit.label();
      kit.button("Again ↻", () => kit.restart());
      const move = (s, x, y, b) => { pos[s] = [x, y, b]; kit.each(s, shares.length, (j) => kit.disc(j, x, y, g.r * 0.84, b)); };
      const rowY = (p) => g.top + ROWS.indexOf(p) * g.row;
      const first = (id) => shares.findIndex((s) => s.id === id);
      const before = (id) => (id === 3 ? 10.8 : 0);                 // #3 queues behind the ten shares of #1
      const seat = (id, k) => g.x0 + (before(id) + k + 0.5) * g.r * 2;
      const enter = (id) => {
        const qty = ORDERS[id - 1][2];
        for (let k = 0; k < qty; k++) move(first(id) + k, seat(id, k), g.in, 1);
        tags[id - 1].style.opacity = 1;
      };
      return {
        layout() {
          const { w, h, D } = kit;
          g = { x0: 58 * D, top: 62 * D };
          g.row = (h - 80 * D) / 6;
          g.r = Math.min((w - g.x0 - 14 * D) / 19.6 / 2, g.row * 0.31, 20 * D);
          g.in = g.top + 4 * g.row; g.tape = g.top + 5 * g.row;
          rows.forEach((d, i) => kit.at(d, 14 * D, g.top + i * g.row - 9 * D));
          kit.at(incoming, 14 * D, g.in - 9 * D); kit.at(tape, 14 * D, g.tape - 9 * D);
          incoming.textContent = "in"; tape.textContent = "traded";
          g.tx = Math.max(g.x0, 14 * D + tape.offsetWidth * D + 10 * D);
        },
        draw() {
          shares.forEach((s, i) => {
            const [, , , price] = ORDERS[s.id - 1];
            if (s.id > 5) move(i, g.x0 + kit.w, g.in, 0);
            else move(i, seat(s.id, s.k), rowY(price), 0.5);
          });
          tags.forEach((d, i) => {
            const [id, , , price] = ORDERS[i];
            d.style.opacity = id > 5 ? 0 : 1;
            d.classList.remove("gone");
            kit.at(d, seat(id, 0) - g.r, (id > 5 ? g.in : rowY(price)) - g.r - 17 * kit.D);
          });
          log.innerHTML = "";
          say(kit, note, "five orders wait in the book. each dot is <b>one share</b>");
        },
        steps() {
          const list = [[1900, () => { enter(6); say(kit, note, "<b>#6</b> wants to buy 12 at 101 or better"); }]];
          let t = 3500, used = { 6: 0, 7: 0 }, taken = {}, slot = 0;
          FILLS.forEach(([taker, maker, qty], f) => {
            if (f === 2) {
              list.push([t, () => { enter(7); say(kit, note, "<b>#7</b> sells 5 at any price: a <b>market order</b>"); }]);
              t += 1700;
            }
            const words = ["both sells at 101 cost the same, so <b>#1 goes first: it came first</b>", "then 2 of the 8 in #3: a <b>partial fill</b>. the other 6 keep their place", "the <b>best bid</b> is 100, so #5 trades first", "3 were not enough, so the rest goes to #4 at 99"][f];
            list.push([t, () => say(kit, note, words)]);
            for (let q = 0; q < qty; q++) {
              const a = first(taker) + used[taker]++, b = first(maker) + (taken[maker] = (taken[maker] || 0) + 1) - 1, x = slot++;
              list.push([t + 350 + q * 170, () => {
                const X = g.tx + (x + 0.5) * Math.min(g.r * 2, (kit.w - g.tx - 14 * kit.D) / 17);
                move(a, X, g.tape, 0.75); move(b, X, g.tape, 0.75);
                if (taken[maker] === ORDERS[maker - 1][2] && q === qty - 1) tags[maker - 1].style.opacity = 0;
                if (f === 1 && q === qty - 1) tags[5].style.opacity = 0;
              }]);
            }
            t += 350 + qty * 170 + 1500;
          });
          list.push([t, () => {
            tags[6].style.opacity = 0;
            range(5).forEach((k) => { const s = first(2) + k; move(s, pos[s][0], pos[s][1], 0.1); });
            tags[1].style.opacity = 0.35;
            say(kit, note, "#2 is <b>cancelled</b>. four trades in all, exactly what main.py prints");
          }]);
          return list;
        },
        hold: 4200,
      };
    },

    /* 3. A heap keeps the best price on top */
    "ob-heap"(kit) {
      const SIZE = 12, SLOTS = 15;
      let vals = [], at = [], used = 0, g;
      const note = kit.label("wrap"), foot = kit.label("wrap"), nums = range(SIZE).map(() => kit.label());
      kit.button("New prices ↻", () => kit.restart());
      const spot = (s) => { const level = Math.floor(Math.log2(s + 1)), k = s + 1 - (1 << level); return [g.x0 + ((k + 0.5) / (1 << level)) * g.xw, g.top + level * g.row]; };
      const node = (id, b) => {
        const s = at[id], [x, y] = s < 0 ? [kit.w / 2, kit.h + 40 * kit.D] : spot(s);
        for (let j = id; j < kit.n; j += SIZE) if (((j / SIZE) | 0) % 4) ring(kit, j, x, y, g.r, s < 0 ? 0 : b);
        nums[id].innerHTML = s < 0 ? "" : `<b>${vals[id]}</b>`;
        kit.at(nums[id], x, y - 9 * kit.D, 0.5);
      };
      // the line from each filled slot up to its parent
      const links = () => {
        for (let j = 0; j < kit.n; j++) {
          if (((j / SIZE) | 0) % 4) continue;
          const s = 1 + (((j / (SIZE * 4)) | 0) * SIZE + (j % SIZE)) % (SLOTS - 1), on = s < used;
          const [x, y] = spot(s), [px, py] = spot((s - 1) >> 1), len = Math.hypot(px - x, py - y), t = (g.r * 1.15 + kit.u[j] * (len - g.r * 2.3)) / len;
          kit.put(j, x + (px - x) * t + kit.g[j] * 0.6 * kit.D, y + (py - y) * t + kit.g[j] * 0.6 * kit.D, on ? 0.35 : 0);
        }
      };
      return {
        layout() {
          const { w, h, D } = kit;
          g = { x0: 6 * D, xw: w - 12 * D, top: 74 * D, row: (h - 128 * D) / 3 };
          g.r = Math.min(g.xw / 8 / 2.3, g.row * 0.36, 22 * D);
        },
        draw() {
          vals = shuffled(range(30)).slice(0, SIZE).map((v) => 101 + v);
          at = range(SIZE).map(() => -1); used = 0;
          range(SIZE).forEach((id) => node(id, 0)); links();
          say(kit, note, "sell prices arrive in any order");
          sayLow(kit, foot, "one rule: <b>a price is never lower than the one above it</b>");
        },
        steps() {
          const list = [], slots = [];
          let t = 900;
          const swap = (a, b, t0, html) => {
            [slots[a], slots[b]] = [slots[b], slots[a]];
            const [x, y] = [slots[a], slots[b]];
            list.push([t0, () => { at[x] = a; at[y] = b; node(x, 1); node(y, 1); say(kit, note, html); }]);
            list.push([t0 + 380, () => { node(x, 0.6); node(y, 0.6); }]);
          };
          for (let id = 0; id < SIZE; id++) {
            let s = slots.push(id) - 1;
            const spotOf = s;
            list.push([t, () => { at[id] = spotOf; used = spotOf + 1; node(id, 1); links(); say(kit, note, `<b>${vals[id]}</b> joins at the bottom`); }]);
            list.push([t + 400, () => node(id, 0.6)]);
            t += 480;
            while (s && vals[slots[(s - 1) >> 1]] > vals[slots[s]]) {
              const p = (s - 1) >> 1;
              swap(p, s, t, `${vals[slots[s]]} is lower than ${vals[slots[p]]}, so they <b>swap</b>`);
              t += 560; s = p;
            }
          }
          const best = slots[0];
          list.push([t + 300, () => { node(best, 1); say(kit, note, `the best price is always on top: <span class="hot">${vals[best]}</span>. no searching`); }]);
          t += 3000;
          // the best level sells out: the last price takes its place and sinks
          const last = slots.pop();
          slots[0] = last;
          list.push([t, () => { at[best] = -1; node(best, 0); at[last] = 0; used = SIZE - 1; node(last, 1); links(); say(kit, note, `${vals[best]} sells out. the last price jumps to the top and <b>sinks</b>`); }]);
          t += 1300;
          let steps = 0;
          for (let i = 0; ;) {
            let c = 2 * i + 1;
            if (c >= slots.length) break;
            if (c + 1 < slots.length && vals[slots[c + 1]] < vals[slots[c]]) c++;
            if (vals[slots[i]] <= vals[slots[c]]) break;
            swap(i, c, t, `${vals[slots[i]]} swaps with the lower of the two below it, ${vals[slots[c]]}`);
            t += 900; i = c; steps++;
          }
          list.push([t + 200, () => say(kit, note, `the next best is on top after <b>${steps} step${steps === 1 ? "" : "s"}</b>. a million prices would need about 20`)]);
          return list;
        },
        hold: 4200,
      };
    },

    /* 4. Cancelling from the middle of a queue */
    "ob-cancel"(kit) {
      const N = 14, K = 8;
      let mode = "mark", x = [], y = [], b = [], flash = -1, g;
      const note = kit.label("wrap"), front = kit.label(), dict = kit.label();
      kit.choice({ mark: "Just mark it", dig: "Dig it out" }, "mark", (k) => { mode = k; kit.restart(); });
      // two thirds of the grains are the queue, the rest the dictionary above it
      const order = (id) => {
        for (let j = id; j < kit.n; j += N) {
          if (!(((j / N) | 0) % 3)) continue;
          if (b[id] < 0.2) ring(kit, j, x[id], y[id], g.r * 0.8, b[id]);       // cancelled: hollow
          else kit.disc(j, x[id], y[id], g.r * 0.8, b[id]);
        }
      };
      const cell = (id, on) => { for (let j = id; j < kit.n; j += N) if (!(((j / N) | 0) % 3)) kit.put(j, g.x0 + (id + 0.14 + kit.u[j] * 0.72) * g.sw, g.dict + (kit.v[j] - 0.5) * 16 * kit.D, on ? 1 : 0.22); };
      const link = () => { for (let j = K; j < kit.n; j += N) if (((j / N) | 0) % 6 === 0) kit.put(j, g.x0 + (K + 0.5) * g.sw + kit.g[j] * 0.7 * kit.D, g.dict + 8 * kit.D + kit.u[j] * (g.q - g.dict - 8 * kit.D - g.r), 1); };
      const seat = (i) => g.x0 + (i + 0.5) * g.sw;
      const go = (id, X, Y, B) => { x[id] = X; y[id] = Y; b[id] = B; order(id); };
      return {
        layout() {
          const { w, h, D } = kit;
          g = { x0: 14 * D, sw: (w - 28 * D) / N, dict: h * 0.36, q: h * 0.68 };
          g.r = Math.min(g.sw * 0.48, 20 * D);
        },
        draw() {
          range(N).forEach((id) => { go(id, seat(id), g.q, 0.6); cell(id, false); });
          say(kit, front, "◀ front of the queue: filled first", (g.q + g.r) / kit.D + 12);
          say(kit, dict, "dictionary: order number → where the order is", g.dict / kit.D - 34);
          say(kit, note, `14 orders wait at one price. <b>number ${K + 1} wants to cancel</b>`);
        },
        steps() {
          const list = [];
          if (mode === "mark") {
            list.push([1800, () => { cell(K, true); link(); say(kit, note, "the dictionary <b>points straight at it</b>"); }]);
            list.push([3500, () => { go(K, x[K], y[K], 0.15); cell(K, false); say(kit, note, `mark it as cancelled and walk away: <span class="hot">1 step</span>, however long the queue is`); }]);
            let t = 6300;
            list.push([t, () => say(kit, note, "later, buyers work through the queue from the front…")]);
            range(N).slice(0, K + 3).forEach((id, i) => {
              list.push([t + 500 + i * 330 + (id > K ? 1300 : 0), () => {
                go(id, seat(id), g.q + (id === K ? 60 : -40) * kit.D, 0);
                if (id === K) say(kit, note, "…and a cancelled order is <b>skipped</b> when it reaches the front");
              }]);
            });
            return list;
          }
          let steps = 0, t = 1800;
          for (let id = 0; id <= K; id++, t += 300) list.push([t, () => {
            if (id) go(id - 1, x[id - 1], y[id - 1], 0.6);
            go(id, x[id], y[id], 1); steps = id + 1;
            say(kit, note, `look for it from the front: <span class="hot">${steps} step${steps > 1 ? "s" : ""}</span>`);
          }]);
          list.push([t += 400, () => { go(K, x[K], g.q + 70 * kit.D, 0); say(kit, note, "take it out, and it leaves a hole"); }]);
          t += 900;
          for (let id = K + 1; id < N; id++, t += 300) list.push([t, () => {
            go(id, seat(id - 1), g.q, 1); steps++;
            if (id > K + 1) go(id - 1, x[id - 1], y[id - 1], 0.6);
            say(kit, note, `everyone behind it moves up: <span class="hot">${steps} steps</span>`);
          }]);
          list.push([t + 500, () => { go(N - 1, x[N - 1], y[N - 1], 0.6); say(kit, note, `<b>${N} steps for 14 orders.</b> with 10,000 orders it would be 10,000`); }]);
          return list;
        },
        hold: 3800,
      };
    },

    /* 5. A price where every order has been cancelled */
    "ob-ghost"(kit) {
      const LEVELS = [[101, 3], [102, 4], [103, 6]], N = 14;     // the last disc is the incoming buyer
      const orders = LEVELS.flatMap(([, n], l) => range(n).map((k) => ({ l, k })));
      let clean = true, g;
      const note = kit.label("wrap"), best = kit.label("hot"), names = LEVELS.map(([p]) => { const d = kit.label(); d.innerHTML = `<b>${p}</b>`; return d; });
      kit.choice({ yes: "Clean the top first", no: "Forget to clean" }, "yes", (k) => { clean = k === "yes"; kit.restart(); });
      const Y = (l) => g.top + l * g.row;
      const put = (id, X, y, b, hollow) => kit.each(id, N, (j) => (hollow ? ring(kit, j, X, y, g.r * 0.85, b) : kit.disc(j, X, y, g.r * 0.85, b)));
      const seat = (k) => g.x0 + (k + 0.5) * g.r * 2.3;
      const point = (l) => { best.textContent = "◀ best ask"; kit.at(best, seat(LEVELS[l][1]) + 6 * kit.D, Y(l) - 9 * kit.D); };
      return {
        layout() {
          const { w, h, D } = kit;
          g = { x0: 60 * D, top: 76 * D, row: (h - 90 * D) / 4 };
          g.r = Math.min(g.row * 0.34, (w - g.x0 - 110 * D) / 14, 20 * D);
          names.forEach((d, l) => kit.at(d, 16 * D, Y(l) - 9 * D));
        },
        draw() {
          orders.forEach((o, i) => put(i, seat(o.k), Y(o.l), o.l ? 0.6 : 0.2, !o.l));
          put(N - 1, seat(0), Y(3), 0);
          names[0].style.opacity = 1; best.style.opacity = 1; point(0);
          say(kit, note, "all three orders at 101 were cancelled, but the price is <b>still on top of the heap</b>");
        },
        steps() {
          const buyer = (y, b) => put(N - 1, seat(0), y, b);
          const list = [[2600, () => { buyer(Y(3), 1); say(kit, note, "a buyer arrives and asks for the best price"); }]];
          if (!clean) {
            list.push([4400, () => { buyer(Y(0), 1); say(kit, note, "the book says 101, so the buyer goes there…"); }]);
            list.push([6200, () => say(kit, note, '…and <span class="hot">nobody is there</span>. the best price was a ghost')]);
            return list;
          }
          range(3).forEach((k) => list.push([4400 + k * 520, () => { put(k, seat(k), Y(0) - 50 * kit.D, 0, true); say(kit, note, `skip what is marked: <b>${k + 1}</b> of 3`); }]));
          list.push([6300, () => { names[0].style.opacity = 0.25; point(1); say(kit, note, "101 is empty, so it leaves the heap. <b>now 102 is the best</b>"); }]);
          list.push([8300, () => { buyer(Y(1), 1); put(3, seat(0), Y(1), 1); say(kit, note, "the buyer trades at a price that really exists"); kit.blast(seat(0), Y(1), 0.16); }]);
          return list;
        },
        hold: 3600,
      };
    },

    /* 6. The real test, running in the browser */
    "ob-twins"(kit) {
      const N = 1000;
      let broken = false, done = 0, trades = 0, bad = 0, rest = 0, g;
      const note = kit.label("wrap"), foot = kit.label("wrap");
      kit.choice({ ok: "The real book", bug: "Break time priority on purpose" }, "ok", (k) => { broken = k === "bug"; kit.restart(); });
      kit.button("Run again ↻", () => kit.restart());
      const dot = (i, state) => {
        const x = g.x0 + ((i % g.cols) + 0.5) * g.cell, y = g.top + (((i / g.cols) | 0) + 0.5) * g.cell;
        kit.each(i, N, (j) => (state === 2 ? ring(kit, j, x, y, g.cell * 0.42, 0.55) : kit.disc(j, x, y, g.cell * (state ? 0.36 : 0.14), state ? 0.85 : 0.3)));
      };
      const report = () => {
        say(kit, note, `<b>${done.toLocaleString("en-US")}</b> of 1,000 random sequences · <b>${trades.toLocaleString("en-US")}</b> trades compared · <span class="${bad ? "hot" : "up"}">${bad.toLocaleString("en-US")} different</span>`);
      };
      const run = (ms) => {
        const until = performance.now() + ms;
        while (done < N && performance.now() < until) { const [same, n] = compareBooks(broken); trades += n; if (!same) bad++; dot(done++, same ? 1 : 2); }
        report();
        if (done === N) sayLow(kit, foot, bad ? "the brute-force book catches the bug right away" : "both books made <b>exactly the same trades</b>, every time");
      };
      return {
        layout() {
          const { w, h, D } = kit, W = w - 28 * D, H = h - 96 * D;
          g = { cols: Math.ceil(Math.sqrt((N * W) / H)) };
          while (Math.ceil(N / g.cols) * (W / g.cols) > H) g.cols++;
          g.cell = W / g.cols; g.x0 = 14 * D; g.top = 52 * D;
        },
        draw() { done = trades = bad = rest = 0; for (let i = 0; i < N; i++) dot(i, 0); report(); sayLow(kit, foot, "each dot is 200 random orders and cancels, sent to both books"); },
        tick(dt) { if (still && !kit.asked) return; if (done < N) run(still ? 1e4 : 3); else if ((rest += dt) > 9000 && !still) kit.restart(); },
        finish() { run(1e4); },
      };
    },

    /* 7. Measured with the Python code: microseconds per message */
    "ob-speed"(kit) {
      const SIZES = [100, 1000, 10000, 100000];
      const DATA = {
        market: { fast: [1.1, 1.5, 1.6, 1.94], slow: [8.26, 130, 1189, 13195] },
        cancel: { fast: [0.12, 0.21, 0.32, 0.96], slow: [1.51, 23, 261, 3412] },
      };
      let what = "market", scan = 0, g;
      const pointer = watch(kit), read = kit.label("wrap");
      const ends = [kit.label(), kit.label("hot")];
      ends[0].textContent = "brute force"; ends[1].textContent = "this book";
      const xs = SIZES.map((n) => { const d = kit.label(); d.textContent = pretty(n); return d; });
      const ys = [["0.1 µs", 0.1], ["1 µs", 1], ["10 µs", 10], ["100 µs", 100], ["1 ms", 1e3], ["10 ms", 1e4]].map(([t, v]) => { const d = kit.label(); d.textContent = t; return [d, v]; });
      kit.choice({ market: "Fill a market order", cancel: "Cancel an order" }, "market", (k) => { what = k; kit.restart(); });
      const X = (t) => g.x0 + t * g.xw, Y = (v) => g.base - ((Math.log10(v) + 1) / 5.3) * g.yh;
      const value = (list, t) => { const i = Math.min(2, (t * 3) | 0), f = t * 3 - i; return 10 ** (Math.log10(list[i]) * (1 - f) + Math.log10(list[i + 1]) * f); };
      const time = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} ms` : `${v < 10 ? v : Math.round(v)} µs`);
      const place = () => {
        const d = DATA[what];
        for (let j = 0; j < kit.n; j++) {
          const role = j % 8, u = kit.u[j], t = Math.min(u, scan);
          if (role === 7) { kit.put(j, X(u), g.base + kit.g[j] * 0.6 * kit.D, 0.3); continue; }
          const fast = role > 2;
          kit.put(j, X(t), Y(value(fast ? d.fast : d.slow, t)) + kit.g[j] * (fast ? 1.7 : 1.5) * kit.D, fast ? 1 : 0.5);
        }
        [d.slow, d.fast].forEach((l, i) => kit.at(ends[i], X(1) + 8 * kit.D, Y(l[3]) - 10 * kit.D));
      };
      const tell = (i) => { const d = DATA[what]; say(kit, read, `<b>${SIZES[i].toLocaleString("en-US")}</b> orders waiting: brute force ${time(d.slow[i])} · <span class="hot">this book ${time(d.fast[i])}</span>, ${Number((d.slow[i] / d.fast[i]).toPrecision(2)).toLocaleString("en-US")} times faster`); };
      let told = -1;
      return {
        layout() {
          const { w, h, D } = kit;
          g = { x0: 62 * D, base: h - 34 * D, yh: h - 96 * D };
          g.xw = w - g.x0 - Math.max(...ends.map((d) => d.offsetWidth)) * D - 24 * D;
          xs.forEach((d, i) => kit.at(d, X(i / 3), g.base + 8 * D, 0.5));
          ys.forEach(([d, v]) => kit.at(d, 8 * D, Y(v) - 10 * D));
        },
        draw() { scan = 0; told = -1; place(); say(kit, read, "time for one message, as the book fills up"); },
        tick(dt) {
          if (scan < 1 && !still) { scan = Math.min(1, scan + dt / 2600); place(); }
          if (scan < 1) return;
          const i = pointer.x == null ? 3 : clamp(Math.round(((pointer.x * kit.w - g.x0) / g.xw) * 3), 0, 3);
          if (i !== told) { told = i; tell(i); }
        },
        finish() { scan = 1; place(); },
      };
    },
  });

  /* =========================================================
     MOVING-AVERAGE CROSSOVER
     ========================================================= */
  const mean = (p, end, w) => { let s = 0; for (let i = end - w + 1; i <= end; i++) s += p[i]; return s / w; };
  const averages = (p, w) => p.map((_, i) => (i < w - 1 ? NaN : mean(p, i, w)));
  // The same rule as find_crossovers(): 1 when short is above long, then the change from day to day.
  const crossings = (s, l) => {
    const out = [];
    for (let i = 1; i < s.length; i++) {
      if (Number.isNaN(l[i]) || Number.isNaN(l[i - 1])) continue;
      const d = (s[i] > l[i] ? 1 : 0) - (s[i - 1] > l[i - 1] ? 1 : 0);
      if (d) out.push({ i, up: d > 0 });
    }
    return out;
  };
  const at = (list, t) => {                                      // between two days, or the nearest day that has a value
    const i = clamp(Math.floor(t), 0, list.length - 1), k = Math.min(list.length - 1, i + 1), a = list[i], b = list[k];
    return Number.isNaN(a) ? b : Number.isNaN(b) ? a : a + (b - a) * (t - i);
  };

  // A chart that draws itself from left to right. `make(kit)` returns { p, short, long } and
  // calls back with the day it has reached.
  const chart = (kit, { data, windows, area = () => [0.1, 0.9], extra, onDay }) => {
    const c = { p: [], s: [], l: [], day: 0, g: null, ms: 7000 };
    c.X = (t) => c.g.x0 + (t / (c.p.length - 1)) * c.g.xw;
    c.Y = (v) => c.g.y1 - ((v - c.lo) / (c.hi - c.lo)) * (c.g.y1 - c.g.y0);
    c.place = () => {
      const last = c.p.length - 1, [ws, wl] = windows();
      for (let j = 0; j < kit.n; j++) {
        const role = j % 10, u = kit.u[j], D = kit.D;
        if (role >= 8) { if (extra) extra(c, j, role - 8); else kit.put(j, c.X(u * last), c.g.y1 + 10 * D + kit.g[j] * 0.6 * D, 0.22); continue; }
        const [list, from, b, thick] = role < 4 ? [c.p, 0, 0.36, 1.6] : role < 6 ? [c.s, ws - 1, 1, 1] : [c.l, wl - 1, 0.75, 1.1];
        let t = from + u * (last - from);
        if (role >= 6) { const k = t / 5; if (k % 1 > 0.6) t = (Math.floor(k) + (k % 1 - 0.6) * 1.5) * 5; t = Math.max(t, from); }   // dashed
        if (t > c.day) t = Math.max(c.day, 0);
        const v = at(list, Math.max(t, from));
        kit.put(j, c.X(t), (c.day < from ? c.Y(at(c.p, c.day)) : c.Y(v)) + kit.g[j] * thick * D, c.day < from && role >= 4 ? 0 : b);
      }
    };
    return {
      c,
      layout() {
        const { w, h, D } = kit, [a, b] = area();
        c.g = { x0: 14 * D, xw: w - 28 * D, y0: h * a + 34 * D, y1: h * b - 24 * D };
      },
      draw() {
        c.p = data();
        const [ws, wl] = windows();
        c.s = averages(c.p, ws); c.l = averages(c.p, wl); c.cross = crossings(c.s, c.l);
        const pad = (Math.max(...c.p) - Math.min(...c.p)) * 0.06;
        c.lo = Math.min(...c.p) - pad; c.hi = Math.max(...c.p) + pad;
        c.day = 0; c.place(); onDay(c, 0);
      },
      tick(dt) {
        if (still) return;
        const last = c.p.length - 1;
        if (c.day < last) { c.day = Math.min(last, c.day + (dt / c.ms) * last); c.place(); onDay(c, c.day); c.rest = 0; }
        else if ((c.rest += dt) > 5000) kit.restart();
      },
      finish() { c.day = c.p.length - 1; c.place(); onDay(c, c.day); },
    };
  };

  // Prices that wander around a slow wave.
  const waves = (n, up = 9) => { const a = R() * 6; let e = 0; return range(n).map((i) => (e = e * 0.9 + gauss() * 0.8, 100 + up * Math.sin(i / 21 + a) + 3 * Math.sin(i / 8 + a * 2) + e)); };

  Object.assign(SCENES, {
    /* 1. A window slides along, and its average draws the smooth line */
    "ma-window"(kit) {
      const N = 90;
      let p = [], avg = [], w = 20, day = 40, time = 0, g;
      const pointer = watch(kit), note = kit.label("wrap"), foot = kit.label("wrap");
      kit.choice({ 5: "5 days", 20: "20 days", 40: "40 days" }, "20", (k) => { w = +k; avg = averages(p, w); day = Math.max(day, w - 1); place(); tell(); });
      kit.button("New prices ↻", () => kit.restart());
      const X = (i) => g.x0 + (i / (N - 1)) * g.xw, Y = (v) => g.base - ((v - g.lo) / (g.hi - g.lo)) * g.yh;
      const place = () => {
        const D = kit.D, end = Math.round(day), m = avg[end];
        for (let j = 0; j < kit.n; j++) {
          const role = j % 20, u = kit.u[j], v = kit.v[j];
          if (role < 8) { const t = u * (N - 1), inside = t <= day && t >= day - w + 1; kit.put(j, X(t), Y(at(p, t)) + kit.g[j] * 1.4 * D, inside ? 0.95 : 0.25); }
          else if (role < 13) { const t = w - 1 + u * (day - w + 1); kit.put(j, X(t), Y(at(avg, t)) + kit.g[j] * 0.9 * D, 0.95); }
          else if (role < 16) kit.put(j, X(day - v * (w - 1)), g.base - u * g.yh, 0.1);
          else if (role < 18) kit.put(j, X(day - v * (w - 1)), Y(m) + kit.g[j] * 0.5 * D, 0.5);
          else kit.disc(j, X(day), Y(m), 6 * D, 1);
        }
      };
      const tell = () => say(kit, note, `the last <b>${w}</b> days average <span class="hot">${avg[Math.round(day)].toFixed(1)}</span>. today’s price is ${p[Math.round(day)].toFixed(1)}`);
      return {
        layout() { const { w: W, h, D } = kit; g = { x0: 16 * D, xw: W - 32 * D, base: h - 40 * D, yh: h - 92 * D, lo: 0, hi: 1 }; if (p.length) { g.lo = Math.min(...p); g.hi = Math.max(...p); } },
        draw() {
          p = waves(N, 7); avg = averages(p, w); g.lo = Math.min(...p); g.hi = Math.max(...p);
          place(); tell();
          sayLow(kit, foot, "each day, one price enters the window and one leaves");
        },
        tick(dt) {
          time += dt;
          const goal = pointer.x != null ? ((pointer.x * kit.w - g.x0) / g.xw) * (N - 1) : still ? 60 : (N + w) / 2 - ((N - w) / 2) * Math.cos(time / 3200);
          const next = day + (clamp(goal, w - 1, N - 1) - day) * Math.min(1, dt / 90);
          if (Math.abs(next - day) > 0.02) { day = next; place(); tell(); }
        },
      };
    },

    /* 2. One sudden jump, and how long each average takes to believe it */
    "ma-lag"(kit) {
      const N = 120, JUMP = 55;
      let w = [20, 50];
      const note = kit.label("wrap"), names = [kit.label(), kit.label("hot"), kit.label()];
      const s = chart(kit, {
        data: () => range(N).map((i) => (i < JUMP ? 100 : 110)),
        windows: () => w,
        onDay(c, day) {
          const since = Math.floor(day) - JUMP + 1, [a, b] = w;
          say(kit, note, since < 1 ? "the price is flat, so all three lines agree"
            : since < a ? `day ${since} after the jump: the ${a}-day average is <b>${Math.round((100 * since) / a)}%</b> of the way`
            : since < b ? `the ${a}-day average has caught up. the ${b}-day one is only <b>${Math.round((100 * since) / b)}%</b> there`
            : `caught up after <b>${a}</b> days and <b>${b}</b> days`);
          const t = Math.min(day, JUMP + 13), show = since > 13;
          names.forEach((d) => (d.style.opacity = show ? 1 : 0));
          if (!show) return;
          [["price", 110, -26], [`${a}-day`, at(c.s, t), -4], [`${b}-day`, at(c.l, t), 8]].forEach(([txt, v, dy], i) => { names[i].textContent = txt; kit.at(names[i], c.X(t) + 8 * kit.D, c.Y(v) + dy * kit.D); });
        },
      });
      s.c.ms = 8000;
      kit.choice({ a: "20 and 50 days", b: "5 and 20 days" }, "a", (k) => { w = k === "a" ? [20, 50] : [5, 20]; kit.restart(); });
      return s;
    },

    /* 3. From two lines to a list of signals */
    "ma-flag"(kit) {
      let marks = [];
      const note = kit.label("wrap"), a = kit.label("wrap"), b = kit.label("wrap");
      const rows = () => { const h = kit.h, D = kit.D; return { flag: h * 0.74, diff: h * 0.92, up: 20 * D }; };
      const s = chart(kit, {
        data: () => { for (;;) { const p = waves(200), n = crossings(averages(p, 10), averages(p, 30)).length; if (n > 2 && n < 6) return p; } },
        windows: () => [10, 30],
        area: () => [0, 0.62],
        // one row of dust is the 1/0 column, the other its change from the day before
        extra(c, j, row) {
          const last = c.p.length - 1, r = rows(), t = 29 + kit.u[j] * (last - 29), D = kit.D;
          if (t > c.day) { kit.put(j, c.X(Math.max(c.day, 29)), row ? r.diff : r.flag, 0); return; }
          if (!row) { const i = Math.round(t), on = c.s[i] > c.l[i]; kit.put(j, c.X(i + (kit.v[j] - 0.5)), r.flag - (on ? r.up : 0) + kit.g[j] * D, on ? 1 : 0.45); return; }
          const seen = c.cross.filter((q) => q.i <= c.day);
          if (seen.length && kit.v[j] < 0.5) { const q = seen[(kit.u[j] * 997 | 0) % seen.length]; kit.put(j, c.X(q.i) + kit.g[j] * 1.1 * D, r.diff + (q.up ? -1 : 1) * kit.v[j] * 2 * r.up * 0.9, 1); }
          else kit.put(j, c.X(t), r.diff + kit.g[j] * 0.6 * D, 0.35);
        },
        onDay(c, day) {
          const seen = c.cross.filter((q) => q.i <= day), q = seen[seen.length - 1];
          if (day === 0) { marks.forEach((m) => m.remove()); marks = []; }
          while (marks.length < seen.length) { const x = seen[marks.length], m = kit.label(x.up ? "up" : "down"); m.textContent = x.up ? "+1" : "−1"; marks.push(m); }
          marks.forEach((m, i) => kit.at(m, c.X(seen[i].i) + 5 * kit.D, rows().diff + (seen[i].up ? -22 : 4) * kit.D));
          const fresh = q && day - q.i < 26;
          say(kit, note, fresh ? (q.up ? `the short average <b>crossed above</b>: <span class="up">golden cross</span>` : `the short average <b>crossed below</b>: <span class="down">death cross</span>`) : "short average: solid. long average: dashed");
          const h = kit.h / kit.D;
          say(kit, a, "<b>above</b> = 1 when short is over long", h * 0.74 - 44);
          say(kit, b, "<b>above.diff()</b>", h * 0.92 - 34);
        },
      });
      s.c.ms = 11000;
      kit.button("New prices ↻", () => kit.restart());
      return s;
    },

    /* 4. Real results: every crossover the tool finds in three years of Apple */
    "ma-count"(kit) {
      const SETS = [["5 / 20", 17, 16], ["10 / 30", 14, 14], ["20 / 50", 9, 8], ["50 / 200", 2, 1]];
      const dots = SETS.flatMap(([, up, down], s) => range(up + down).map((k) => ({ s, k, up: k % 2 === 0 })));
      let g;
      const note = kit.label("wrap"), names = SETS.map(() => kit.label()), totals = SETS.map(() => kit.label());
      kit.button("Count again ↻", () => kit.restart());
      const spot = (d) => { const cols = 3, x = g.x0 + (d.s + 0.5) * g.col + ((d.k % cols) - 1) * g.r * 2.2; return [x, g.base - (((d.k / cols) | 0) * 2.2 + 1.1) * g.r]; };
      const put = (i, x, y, b) => kit.each(i, dots.length, (j) => (dots[i].up ? kit.disc(j, x, y, g.r * 0.9, b) : ring(kit, j, x, y, g.r * 0.9, b * 0.75)));
      return {
        layout() {
          const { w, h, D } = kit;
          g = { x0: 10 * D, col: (w - 20 * D) / 4, base: h - 46 * D };
          g.r = Math.min((h - 122 * D) / 11 / 2.2, g.col / 7.4, 14 * D);
          names.forEach((d, s) => { d.innerHTML = `<b>${SETS[s][0]}</b>${g.col > 120 * D ? " days" : ""}`; kit.at(d, g.x0 + (s + 0.5) * g.col, g.base + 10 * D, 0.5); });
        },
        draw() {
          dots.forEach((d, i) => put(i, spot(d)[0], 52 * kit.D, 0));
          totals.forEach((d) => (d.textContent = ""));
          say(kit, note, "Apple, 2022 to 2024. filled = golden cross, hollow = death cross");
        },
        steps() {
          const list = [], next = [0, 0, 0, 0];
          dots.forEach((d, i) => list.push([900 + d.s * 1500 + d.k * (1200 / 33), () => {
            put(i, ...spot(d), 0.85);
            totals[d.s].innerHTML = `<b>${++next[d.s]}</b>`;
            kit.at(totals[d.s], g.x0 + (d.s + 0.5) * g.col, spot(d)[1] - g.r - 24 * kit.D, 0.5);
          }]));
          list.push([7200, () => say(kit, note, "the same three years: <b>33 signals or 3</b>, depending only on the windows you pick")]);
          return list;
        },
        hold: 6000,
      };
    },

    /* 5. The bottom, and the day the tool says so */
    "ma-late"(kit) {
      const N = 240, LOW = 110;
      let w = [20, 50];
      const note = kit.label("wrap"), low = kit.label(), hit = kit.label("up"), l1 = kit.line(), l2 = kit.line();
      const s = chart(kit, {
        data: () => { let e = 0; return range(N).map((i) => (e = e * 0.85 + gauss() * 0.35, i <= LOW ? 120 - (i / LOW) ** 1.3 * 30 + e : 90 + ((i - LOW) / (N - LOW)) ** 0.9 * 38 + e)); },
        windows: () => w,
        onDay(c, day) {
          let bottom = 0;
          c.p.forEach((v, i) => { if (v < c.p[bottom]) bottom = i; });
          const q = c.cross.find((x) => x.up && x.i > bottom), D = kit.D;
          const line = (d, i, on) => { d.style.opacity = on ? 1 : 0; d.style.height = `${(c.g.y1 - c.g.y0) / D + 14}px`; d.style.transform = `translate(${c.X(i) / D}px, ${c.g.y0 / D - 10}px)`; };
          line(l1, bottom, day > bottom + 4); line(l2, q ? q.i : 0, q && day >= q.i);
          low.textContent = day > bottom + 4 ? "the bottom" : ""; kit.at(low, c.X(bottom) - 6 * D, c.g.y0 - 8 * D, 1);
          hit.textContent = q && day >= q.i ? "golden cross" : ""; if (q) kit.at(hit, c.X(q.i) + 6 * D, c.g.y1 - 26 * D);
          say(kit, note, q && day >= q.i ? `the signal comes <span class="hot">${q.i - bottom} days after</span> the bottom. the price is already up <b>${Math.round((c.p[q.i] / c.p[bottom] - 1) * 100)}%</b>`
            : day > bottom + 4 ? "the price has turned, but the averages <b>still remember the fall</b>" : "a made-up stock falls, then recovers");
        },
      });
      s.c.ms = 8000;
      kit.choice({ a: "20 and 50 days", b: "5 and 20 days" }, "a", (k) => { w = k === "a" ? [20, 50] : [5, 20]; kit.restart(); });
      return s;
    },
  });

  /* =========================================================
     UNSAID — does the conclusion follow?
     =========================================================
     Each argument has two or three yes-or-no statements. A "world" is one way they could all
     turn out, so there are 4 or 8. The verdicts are worked out here by looking at every world. */
  const ARGS = {
    rain: {
      name: "Wet grass", facts: [["rained", "no rain"], ["grass wet", "grass dry"]],
      reasons: [["If it rained, the grass is wet.", (a, b) => !a || b], ["The grass is wet.", (a, b) => b]],
      goal: ["So it rained.", (a) => a], unsaid: ["If the grass is wet, then it rained.", (a, b) => !b || a],
      slip: "affirming the consequent. The grass could be wet for another reason, like a sprinkler.",
    },
    exam: {
      name: "The exam", facts: [["student", "not a student"], ["studies", "doesn’t study"], ["passes", "fails"]],
      reasons: [["Every student who studies passes the exam.", (a, b, c) => !(a && b) || c], ["Omar studies.", (a, b) => b]],
      goal: ["So Omar passes the exam.", (a, b, c) => c], unsaid: ["Omar is a student.", (a) => a],
      slip: "nobody said Omar is a student. It is easy to miss, because it feels obvious.",
    },
    pizza: {
      name: "Pizza Friday", facts: [["Friday", "not Friday"], ["pizza", "no pizza"]],
      reasons: [["If it is Friday, we get pizza.", (a, b) => !a || b], ["It is not Friday.", (a) => !a]],
      goal: ["So we do not get pizza.", (a, b) => !b], unsaid: ["If it is not Friday, then we do not get pizza.", (a, b) => a || !b],
      slip: "denying the antecedent. The rule says nothing about the other days.",
    },
    alarm: {
      name: "The alarm", facts: [["alarm on", "alarm off"], ["locked", "unlocked"]],
      reasons: [["If the alarm is on, the door is locked.", (a, b) => !a || b], ["The door is not locked.", (a, b) => !b]],
      goal: ["So the alarm is not on.", (a) => !a],
      why: "If the alarm were on, the door would be locked, and it isn’t.",
    },
    study: {
      name: "A chain", facts: [["I study", "no study"], ["I pass", "I fail"], ["cake", "no cake"]],
      reasons: [["If I study, I pass.", (a, b) => !a || b], ["If I pass, I get cake.", (a, b, c) => !b || c], ["I study.", (a) => a]],
      goal: ["So I get cake.", (a, b, c) => c],
      why: "I study, so I pass. I pass, so I get cake.",
    },
  };
  const worldsOf = (arg) => range(1 << arg.facts.length).map((w) => arg.facts.map((_, k) => !((w >> (arg.facts.length - 1 - k)) & 1)));
  const wordsOf = (arg, world) => world.map((v, k) => arg.facts[k][v ? 0 : 1]);
  const verdictOf = (left, goal) => (!left.length ? "clash" : left.every((w) => goal(...w)) ? "follows" : left.some((w) => goal(...w)) ? "open" : "ruled out");

  // Draws the worlds of an argument as balls. Violet: the conclusion is true there. White: false.
  const worldView = (kit, y0, y1) => {
    const v = { labels: [], n: 0, spot: () => [0, 0] };
    v.set = (arg) => {
      v.arg = arg; v.worlds = worldsOf(arg); v.n = v.worlds.length;
      while (v.labels.length < v.n) v.labels.push(kit.label("world"));
      v.labels.forEach((d, i) => { d.style.display = i < v.n ? "" : "none"; });
      const D = kit.D, cols = 4, rows = v.n / cols, cw = kit.w / cols, top = y0 * D, ch = (kit.h - top - y1 * D) / rows, text = (arg.facts.length * 15 + 8) * D;
      v.r = Math.min(cw * 0.36, (ch - text) * 0.46, 84 * D);
      v.spot = (i) => [((i % cols) + 0.5) * cw, top + ((i / cols) | 0) * ch + (ch - text) / 2];
      v.worlds.forEach((w, i) => {
        v.labels[i].innerHTML = wordsOf(arg, w).join("<br>");
        const [x, y] = v.spot(i);
        kit.at(v.labels[i], x, y + v.r + 5 * D, 0.5);
      });
    };
    v.paint = (i, on, flash) => {
      const [x, y] = v.spot(i), good = v.arg.goal[1](...v.worlds[i]);
      kit.each(i, v.n, (j) => globe(kit, j, x, y, v.r * (on ? 1 : 0.8), on ? (flash ? 1 : 0.85) : 0.05, on && good ? 1 : 0));
      v.labels[i].classList.toggle("out", !on);
    };
    return v;
  };

  Object.assign(SCENES, {
    /* The live page: switch reasons on and off, and grant what was left unsaid */
    "un-try"(kit) {
      const view = worldView(kit, 40, 6), panel = kit.box.parentElement.querySelector("[data-readout]");
      let arg = ARGS.rain, on = arg.reasons.map(() => true), granted = false;
      const note = kit.label("wrap");
      const names = Object.fromEntries(Object.entries(ARGS).map(([k, a]) => [k, a.name]));
      kit.choice(names, "rain", (k) => { arg = ARGS[k]; on = arg.reasons.map(() => true); granted = false; kit.restart(); });
      const left = () => view.worlds.map((w) => arg.reasons.every(([, f], i) => !on[i] || f(...w)) && (!granted || arg.unsaid[1](...w)));
      const show = () => {
        const keep = left(), alive = view.worlds.filter((_, i) => keep[i]), v = verdictOf(alive, arg.goal[1]);
        keep.forEach((k, i) => view.paint(i, k));
        const all = on.every(Boolean), count = `${alive.length} of ${view.n} cases left`;
        say(kit, note, v === "follows" ? `${count}: the conclusion is true in <span class="hot">all of them</span>` : `${count}: it is false in <b>${alive.filter((w) => !arg.goal[1](...w)).length}</b>, shown in white`);
        const line = (text, state, cls) => `<button type="button" class="un-line ${cls}" aria-pressed="${state}">${state ? "✓" : "○"} ${text}</button>`;
        const wrong = alive.find((w) => !arg.goal[1](...w));
        panel.innerHTML =
          `<div class="un-lines">${arg.reasons.map(([t], i) => line(t, on[i], "reason")).join("")}${granted || (arg.unsaid && all && v !== "follows") ? line(`<i>unsaid:</i> ${arg.unsaid[0]}`, granted, "unsaid") : ""}<p class="un-goal">${arg.goal[0]}</p></div>` +
          `<p class="un-verdict ${v === "follows" ? "yes" : ""}">${v === "follows" ? "Follows." : "Does not follow."} <span>${
            v === "follows" ? (granted ? "Now that the missing piece has been said, there is no way for the conclusion to be false." : all ? arg.why : "Even with a reason switched off.")
            : !all ? `With that switched off, this could be the case: ${wordsOf(arg, wrong).join(", ")}.`
            : `Everything said could be true and it could still be false: ${wordsOf(arg, wrong).join(", ")}. The slip: ${arg.slip}`}</span></p>`;
        panel.querySelectorAll(".reason").forEach((b, i) => b.addEventListener("click", () => { on[i] = !on[i]; show(); panel.querySelectorAll(".reason")[i].focus(); }));
        const u = panel.querySelector(".unsaid");
        if (u) u.addEventListener("click", () => { granted = !granted; show(); const again = panel.querySelector(".unsaid"); if (again) again.focus(); });
      };
      return { layout() { view.set(arg); }, draw() { view.set(arg); show(); } };
    },

    /* 1. Every statement doubles the number of cases */
    "un-worlds"(kit) {
      const MAX = 32, FACTS = ["it rained", "the grass is wet", "the sprinkler ran", "it is cloudy", "the dog is wet"];
      let g;
      const note = kit.label("wrap"), foot = kit.label("wrap");
      kit.button("Again ↻", () => kit.restart());
      const paint = (k) => {
        const W = 1 << k, cols = Math.min(W, kit.w / kit.D > 640 ? 8 : 4), rows = Math.ceil(W / cols), cw = g.w / cols, ch = g.h / rows, r = Math.min(cw, ch) * 0.4;
        range(MAX).forEach((i) => { const s = i % W, x = g.x0 + ((s % cols) + 0.5) * cw, y = g.top + (((s / cols) | 0) + 0.5) * ch; kit.each(i, MAX, (j) => globe(kit, j, x, y, Math.min(r, 90 * kit.D), k ? 0.95 : 0.6, 1)); });
      };
      return {
        layout() { const { w, h, D } = kit; g = { x0: 12 * D, w: w - 24 * D, top: 44 * D, h: h - 92 * D }; },
        draw() { paint(0); say(kit, note, "before anyone says anything, there is <b>one world</b> we know nothing about"); sayLow(kit, foot, "each ball is one way things could be"); },
        steps() {
          const list = FACTS.map((f, i) => [1900 + i * 1900, () => { paint(i + 1); say(kit, note, `“${f}”: true or false? <b>${1 << (i + 1)} cases</b>`); }]);
          list.push([1900 + 5 * 1900, () => say(kit, note, "every statement <b>doubles</b> it. with 20 statements there are over a million")]);
          return list;
        },
        hold: 4200,
      };
    },

    /* 2. Reasons switch cases off */
    "un-strike"(kit) {
      const view = worldView(kit, 44, 6);
      let arg = ARGS.rain;
      const note = kit.label("wrap");
      kit.choice({ rain: "Does not follow", alarm: "Follows" }, "rain", (k) => { arg = ARGS[k]; kit.restart(); });
      return {
        layout() { if (view.arg) view.set(arg); },
        draw() { view.set(arg); range(view.n).forEach((i) => view.paint(i, true)); say(kit, note, `the claim: “${arg.goal[0].slice(3)}” <span class="hot">violet</span> where it is true`); },
        steps() {
          const list = [], alive = range(view.n).map(() => true);
          arg.reasons.forEach(([text, f], r) => {
            const gone = range(view.n).filter((i) => alive[i] && !f(...view.worlds[i]));
            gone.forEach((i) => (alive[i] = false));
            list.push([2300 + r * 2600, () => say(kit, note, `“${text}”`)]);
            list.push([3300 + r * 2600, () => { gone.forEach((i) => view.paint(i, false)); say(kit, note, `“${text}” switches off <b>${gone.length}</b>`); }]);
          });
          const t = 2300 + arg.reasons.length * 2600, bad = range(view.n).filter((i) => alive[i] && !arg.goal[1](...view.worlds[i]));
          list.push([t, () => {
            alive.forEach((a, i) => view.paint(i, a, bad.length ? bad.includes(i) : true));
            say(kit, note, bad.length ? `one white ball is left: <b>${wordsOf(arg, view.worlds[bad[0]]).join(", ")}</b>. that is the counterexample` : "only violet is left, so the conclusion <span class=\"hot\">has to be true</span>");
          }]);
          return list;
        },
        hold: 4600,
      };
    },

    /* 3. Looking for the assumption nobody said out loud */
    "un-missing"(kit) {
      const arg = ARGS.rain, worlds = worldsOf(arg), base = worlds.map((w) => arg.reasons.every(([, f]) => f(...w))), goal = arg.goal[1];
      const TRY = [["It rained.", (a) => a], ["It did not rain.", (a) => !a], ["The grass is dry.", (a, b) => !b], arg.unsaid];
      const N = TRY.length * worlds.length;
      let g;
      const note = kit.label("wrap"), names = TRY.map(() => kit.label("wrap")), says = TRY.map(() => kit.label("wrap"));
      kit.button("Again ↻", () => kit.restart());
      const judge = ([, f]) => {
        const left = worlds.filter((w, i) => base[i] && f(...w));
        if (!left.length) return ["contradicts what was said", false];
        if (!left.every((w) => goal(...w))) return ["still doesn’t follow", false];
        if (worlds.filter((w) => f(...w)).every((w) => goal(...w))) return ["just assumes the conclusion", false];
        return ["this is what was left unsaid ✓", true];
      };
      const paint = (t, stage) => worlds.forEach((w, i) => {
        const on = stage ? base[i] && TRY[t][1](...w) : base[i], x = g.x0 + (i + 0.5) * g.cw, y = g.top + (t + 0.5) * g.row + g.dy;
        kit.each(t * worlds.length + i, N, (j) => globe(kit, j, x, y, g.r * (on ? 1 : 0.7), stage < 0 ? 0 : on ? 0.8 : 0.07, on && goal(...w) ? 1 : 0));
      });
      return {
        layout() {
          const { w, h, D } = kit, wide = w / D > 640;
          g = { top: 40 * D, row: (h - 48 * D) / 4, wide, x0: wide ? w * 0.4 : 10 * D, dy: wide ? 0 : 12 * D };
          g.r = Math.min(g.row * (wide ? 0.4 : 0.28), wide ? 34 * D : w * 0.048); g.cw = g.r * 2.4;
          g.right = g.x0 + 4 * g.cw + 14 * D;
        },
        draw() {
          TRY.forEach((c, t) => {
            paint(t, -1); says[t].textContent = "";
            names[t].innerHTML = `“${c[0]}”`; names[t].style.opacity = 0;
            kit.at(names[t], 14 * kit.D, g.top + (t + 0.5) * g.row - (g.wide ? 10 : g.row / kit.D / 2 - 1) * kit.D);
          });
          say(kit, note, "what would have to be added to make “so it rained” follow?");
        },
        steps() {
          const list = [];
          TRY.forEach((c, t) => {
            const [text, good] = judge(c);
            list.push([1500 + t * 2300, () => { names[t].style.opacity = 1; paint(t, 0); }]);
            list.push([2300 + t * 2300, () => {
              paint(t, 1);
              says[t].innerHTML = good ? `<span class="hot">${text}</span>` : text;
              says[t].style.maxWidth = `${(kit.w - g.right) / kit.D - 8}px`;
              kit.at(says[t], g.right, g.top + (t + 0.5) * g.row + g.dy - 10 * kit.D);
            }]);
          });
          return list;
        },
        hold: 6000,
      };
    },

    /* 4. Checking every case, or following what is forced */
    "un-solver"(kit) {
      const DEEP = 5, LEAVES = 1 << DEEP, EDGES = 2 * LEAVES - 2, FACTS = "ABCDE";
      let mode = "forced", g;
      const note = kit.label("wrap"), rule = kit.label("wrap"), sides = range(DEEP).map((i) => { const d = kit.label(); d.innerHTML = `<b>${FACTS[i]}</b>`; return d; });
      kit.choice({ forced: "Follow what is forced", all: "Check every case" }, "forced", (k) => { mode = k; kit.restart(); });
      // edge e leads to node e + 2 in a tree numbered from 1
      const spot = (n) => { const l = Math.floor(Math.log2(n)), k = n - (1 << l); return [g.x0 + ((k + 0.5) / (1 << l)) * g.xw, g.top + l * g.row]; };
      const edge = (e, b, tint) => {
        const [x, y] = spot(e + 2), [px, py] = spot((e + 2) >> 1), D = kit.D;
        kit.each(e, EDGES, (j) => (kit.v[j] < 0.3 ? kit.disc(j, x, y, (b > 0.5 ? 4.5 : 2.4) * D, b, tint) : kit.put(j, px + (x - px) * kit.u[j] + kit.g[j] * 0.5 * D, py + (y - py) * kit.u[j] + kit.g[j] * 0.5 * D, b * 0.8, tint)));
      };
      return {
        layout() {
          const { w, h, D } = kit;
          g = { x0: 30 * D, xw: w - 40 * D, top: 62 * D, row: (h - 122 * D) / DEEP };
          sides.forEach((d, i) => kit.at(d, 10 * D, g.top + (i + 1) * g.row - 10 * D));
        },
        draw() {
          range(EDGES).forEach((e) => edge(e, 0.22));
          sayLow(kit, rule, "A. if A then B, if B then C, if C then D, if D then E. <b>so E?</b>");
          say(kit, note, "five statements, so 32 cases. left is true, right is false");
        },
        steps() {
          const list = [];
          if (mode === "all") {
            range(LEAVES).forEach((k) => list.push([1700 + k * 190, () => {
              for (let n = LEAVES + k; n > 1; n >>= 1) edge(n - 2, 0.7);
              say(kit, note, `<b>${k + 1}</b> of 32 cases checked`);
            }]));
            list.push([1700 + LEAVES * 190 + 400, () => say(kit, note, "no counterexample, so E follows. but 32 cases for 5 statements is <b>a million for 20</b>")]);
            return list;
          }
          list.push([1700, () => say(kit, note, "pretend E is <b>false</b>, and look for a case that fits")]);
          range(DEEP).forEach((i) => list.push([3700 + i * 1100, () => {
            edge((1 << (i + 1)) - 2, 1, 1);
            say(kit, note, i ? `${FACTS[i - 1]} is true, and “if ${FACTS[i - 1]} then ${FACTS[i]}”, so <span class="hot">${FACTS[i]} is true</span>` : `we were told A, so <span class="hot">A is true</span>`);
          }]));
          list.push([3700 + DEEP * 1100 + 500, () => { say(kit, note, "E had to be false, and it had to be true. <b>dead end after one path</b>, so E follows"); kit.blast(...spot(1 << DEEP), 0.16); }]);
          return list;
        },
        hold: 4600,
      };
    },

    /* 5. The measured score on problems it had never seen */
    "un-score"(kit) {
      const N = 204, FIRM = 21, RIGHT = 19;
      let order = [], g;
      const note = kit.label("wrap"), a = kit.label(), b = kit.label();
      kit.button("Again ↻", () => kit.restart());
      const grid = (i) => [g.x0 + ((i % g.cols) + 0.5) * g.cell, g.top + (((i / g.cols) | 0) + 0.5) * g.cell];
      const put = (id, x, y, r, bright, tint) => kit.each(id, N, (j) => kit.disc(j, x, y, r, bright, tint));
      return {
        layout() {
          const { w, h, D } = kit, W = w - 28 * D, H = (h - 60 * D) * 0.6;
          g = { x0: 14 * D, top: 44 * D, cols: Math.ceil(Math.sqrt((N * W) / H)) };
          while (Math.ceil(N / g.cols) * (W / g.cols) > H) g.cols++;
          g.cell = W / g.cols; g.low = h - 60 * D; g.big = Math.min(W / FIRM / 2, 15 * D);
        },
        draw() {
          order = shuffled(range(N)); a.textContent = b.textContent = "";
          range(N).forEach((i) => put(i, ...grid(i), g.cell * 0.3, 0.45));
          say(kit, note, "<b>204</b> reasoning problems, none looked at while writing the rules");
        },
        steps() {
          const seat = (k) => g.x0 + (k + 0.5) * g.big * 2.1, list = [];
          list.push([2400, () => { order.slice(FIRM).forEach((i) => put(i, ...grid(i), g.cell * 0.2, 0.14)); say(kit, note, "for most it says “doesn’t follow from what I could read”"); }]);
          range(FIRM).forEach((k) => list.push([4600 + k * 90, () => put(order[k], seat(k), g.low, g.big * 0.85, 0.7)]));
          list.push([4600, () => say(kit, note, `for <b>${FIRM}</b> it gives a firm answer: “follows” or “ruled out”`)]);
          list.push([8000, () => {
            range(FIRM).forEach((k) => put(order[k], seat(k) + (k >= RIGHT ? g.big : 0), g.low, g.big * 0.85, k < RIGHT ? 1 : 0.6, k < RIGHT ? 1 : 0));
            a.innerHTML = `<span class="hot">${RIGHT} right</span>`; kit.at(a, g.x0, g.low + g.big + 8 * kit.D);
            b.innerHTML = `<b>${FIRM - RIGHT} wrong</b>`; kit.at(b, seat(RIGHT) + g.big, g.low + g.big + 8 * kit.D, 0.3);
            say(kit, note, "so <b>trust a firm answer</b>, about 9 times out of 10, and treat the rest as “I can’t tell”");
          }]);
          return list;
        },
        hold: 6000,
      };
    },
  });

  ["projects/orderbook/how", "projects/crossover/how", "projects/unsaid", "projects/unsaid/how"].forEach((id) => (window.DEMOS[id] = how));
})();
