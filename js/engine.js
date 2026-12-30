// Aturan permainan + pembuat level. Tidak menyentuh tampilan, jadi bisa diuji di Node.
(function (root) {
  const P = typeof module !== 'undefined' ? require('./pictures.js') : root.Pictures;
  const COLUMNS = 4, SLOTS = 5, MAX_LEVEL = 9999;
  const CODES = Object.keys(P.COLORS);

  function rng(seed) { // mulberry32: angka acak yang selalu sama untuk benih yang sama
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const shuffle = (r, a) => {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };

  // ---------- gambar ----------
  function boardSize(n) {
    if (n <= 2) return 11;
    if (n <= 5) return 12;
    const base = Math.min(24, 12 + Math.floor(Math.sqrt(n - 5) * 1.25)); // 24 mulai sekitar level 98
    const wave = [0, -2, 0, -1, 1, -3, 0, -1, 1, -4][n % 10];           // naik-turun supaya tidak melelahkan
    return Math.max(12, Math.min(24, base + wave));
  }

  // Tiap putaran memakai semua gambar satu kali dalam urutan teracak.
  function subject(n) {
    if (n <= 2) return { pic: n - 1 };
    if (n % 3 === 0) return { mosaic: true };
    const i = n - 1 - Math.floor(n / 3), len = P.PICTURES.length, cycle = Math.floor(i / len);
    const order = shuffle(rng(7001 + cycle * 97), P.PICTURES.map((_, k) => k));
    return { pic: order[i % len] };
  }

  function picture(n) {
    const r = rng(n * 7919 + 13), s = subject(n);
    let N = boardSize(n), name, grid;
    if (s.mosaic) {
      const m = pick(r, P.MOSAICS), k = Math.min(3 + Math.floor(r() * (n < 12 ? 1 : n < 40 ? 3 : 4)), 6);
      const pal = shuffle(r, CODES.slice()).slice(0, k), f = m[1](k, r);
      name = m[0];
      // Sebagian mozaik punya pola kedua di tengah, supaya ribuan level tidak ada yang kembar.
      const f2 = n > 12 && r() < .65 ? pick(r, P.MOSAICS)[1](k, r) : null, R = .4 + r() * .4, turn = 1 + Math.floor(r() * (k - 1)), e = pick(r, [1, 2, 9]);
      const inner = (x, y) => (e === 9 ? Math.max(Math.abs(x), Math.abs(y)) : (Math.abs(x) ** e + Math.abs(y) ** e) ** (1 / e)) < R;
      grid = paint(N, (x, y) => pal[f2 && inner(x, y) ? (f2(x, y) + turn) % k : f(x, y)]);
    } else {
      const [nm, min, as, bs, draw] = P.PICTURES[s.pic];
      N = Math.max(N, min); name = nm;
      const a = pick(r, [...as]), b = pick(r, [...bs]), layers = [], used = new Set();
      draw((c, f) => { layers.push([c, f]); if (c) used.add(c); }, a, b);
      const free = shuffle(r, CODES.filter(c => !used.has(c))), flip = r() < .5 ? -1 : 1;
      const ground = (n <= 4 ? P.GROUNDS[0] : P.GROUNDS[pick(r, [0, 0, 0, 1, 1, 2, 2, 3, 4, 5, 5, 6, 7])])(r);
      // Ukuran dan letak gambar sedikit bervariasi tiap level.
      const z = n <= 4 ? 1 : .84 + r() * .17, dx = n <= 4 ? 0 : (r() - .5) * (1 - z) * 1.6, dy = n <= 4 ? 0 : (r() - .5) * (1 - z) * 1.6;
      grid = paint(N, (x, y) => {
        for (let i = layers.length - 1; i >= 0; i--) if (layers[i][1](((x - dx) * flip) / z, (y - dy) / z)) { if (layers[i][0]) return layers[i][0]; break; }
        return free[ground(x, y)];
      });
    }
    // Warna yang cuma 1 balok dilebur ke tetangganya.
    const cnt = {}; for (const c of grid) cnt[c] = (cnt[c] || 0) + 1;
    grid.forEach((c, i) => { if (cnt[c] === 1) grid[i] = grid[i % N ? i - 1 : i + 1]; });
    return { N, name, grid };
  }
  function paint(N, f) {
    const g = [];
    for (let i = 0; i < N * N; i++) g.push(f((2 * (i % N) + 1) / N - 1, (2 * Math.floor(i / N) + 1) / N - 1));
    return g;
  }

  // ---------- aturan ----------
  // Balok bisa diambil bila di tepi papan atau bersebelahan dengan petak kosong.
  // Semut memilih balok sewarna yang paling dekat ke lubang (tengah bawah).
  function board(N, grid) {
    const rank = new Float64Array(N * N), near = [];
    for (let i = 0; i < N * N; i++) {
      const c = i % N, y = (i - c) / N;
      rank[i] = (N - 1 - y) + Math.abs(c - (N - 1) / 2) + i * 1e-5;
      near.push([y > 0 ? i - N : -1, y < N - 1 ? i + N : -1, c > 0 ? i - 1 : -1, c < N - 1 ? i + 1 : -1]);
    }
    return { N, grid, rank, near };
  }
  function start(b) {
    const s = { b, left: b.grid.length, gone: new Uint8Array(b.grid.length), open: {}, seen: new Uint8Array(b.grid.length), active: [], cap: SLOTS };
    b.near.forEach((q, i) => { if (q.includes(-1)) expose(s, i); });
    return s;
  }
  function expose(s, i) { if (!s.seen[i]) { s.seen[i] = 1; (s.open[s.b.grid[i]] ||= []).push(i); } }
  function clone(s) {
    const o = {}; for (const k in s.open) o[k] = s.open[k].slice();
    return { b: s.b, left: s.left, gone: s.gone.slice(), open: o, seen: s.seen.slice(), active: s.active.map(a => ({ ...a })), cap: s.cap };
  }
  // Taruh kotak di wadah, lalu biarkan semua semut bekerja sampai tak ada lagi yang bisa diambil.
  // log (opsional) menerima [id kotak, petak] berurutan untuk animasi.
  function place(s, box, log) {
    s.active.push({ id: box.id, c: box.c, left: box.n });
    settle(s, log);
  }
  function settle(s, log) {
    for (let moved = true; moved;) {
      moved = false;
      for (const a of s.active) {
        const o = s.open[a.c];
        if (!a.left || !o || !o.length) continue;
        let m = 0; for (let i = 1; i < o.length; i++) if (s.b.rank[o[i]] < s.b.rank[o[m]]) m = i;
        const cell = o[m]; o[m] = o[o.length - 1]; o.pop();
        s.gone[cell] = 1; s.left--; a.left--; moved = true;
        for (const q of s.b.near[cell]) if (q >= 0) expose(s, q);
        if (log) log.push([a.id, cell]);
      }
    }
    s.active = s.active.filter(a => a.left);
  }
  const won = s => s.left === 0;
  const lost = s => s.left > 0 && s.active.length >= s.cap;

  // ---------- pembuat level ----------
  function cutBoxes(r, grid, avg) {
    const cnt = {}; for (const c of grid) cnt[c] = (cnt[c] || 0) + 1;
    const out = [];
    for (const c in cnt) {
      let t = cnt[c];
      while (t > 0) {
        let n = Math.max(3, Math.round(avg * (.55 + r() * .9)));
        if (t - n < Math.max(3, avg * .4)) n = t;
        if (n > avg * 1.9) n = Math.ceil(t / 2);
        out.push({ c, n }); t -= n;
      }
    }
    return out;
  }
  // Susun urutan yang TERBUKTI selesai: setiap langkah disimulasikan dan wadah tak pernah penuh.
  function buildOrder(r, b, boxes, hard, room) {
    const rest = shuffle(r, boxes.slice()), seq = [];
    let s = start(b);
    while (rest.length) {
      let calm = null, bold = null;
      for (let i = 0; i < rest.length && !(calm && bold); i++) {
        if (rest.findIndex(q => q.c === rest[i].c && q.n === rest[i].n) < i) continue;
        const t = clone(s); place(t, rest[i]);
        if (t.active.length > room) continue;
        if (t.active.length > s.active.length) bold ||= [i, t]; else calm ||= [i, t];
      }
      const go = bold && (!calm || r() < hard) ? bold : calm;
      if (!go) return null;
      seq.push(rest.splice(go[0], 1)[0]); s = go[1];
    }
    return won(s) ? seq : null;
  }
  // Cadangan: kotak dipotong persis sebanyak balok yang sedang terjangkau, jadi selalu berhasil.
  function safeOrder(r, b, avg) {
    const seq = []; const s = start(b);
    while (!won(s)) {
      const c = pick(r, Object.keys(s.open).filter(k => s.open[k].length)), t = clone(s);
      place(t, { c, n: 1e9 });
      const n = Math.min(s.left - t.left, Math.ceil(avg * (.6 + r())));
      seq.push({ c, n }); place(s, { c, n });
    }
    return seq;
  }
  function deal(r, seq) { // bagi ke 4 kolom; urutan di dalam kolom tetap, jadi solusinya tetap berlaku
    const cols = Array.from({ length: COLUMNS }, () => []), sol = [];
    seq.forEach((q, i) => {
      const min = Math.min(...cols.map(c => c.length)), ok = [0, 1, 2, 3].filter(k => cols[k].length <= min + 1), k = pick(r, ok);
      cols[k].push({ id: i, c: q.c, n: q.n }); sol.push(k);
    });
    return { cols, sol };
  }
  // Pemain tiruan: biasanya memilih kotak yang paling banyak bisa langsung bekerja, kadang asal pilih.
  function trial(r, b, cols) { // -> daftar langkah bila menang, null bila kalah
    const s = start(b), at = [0, 0, 0, 0], moves = [];
    for (;;) {
      if (won(s)) return moves;
      if (lost(s)) return null;
      let best = -1, score = -1;
      const wild = r() < .25;
      for (let k = 0; k < COLUMNS; k++) {
        const q = cols[k][at[k]]; if (!q) continue;
        const v = wild ? r() : Math.min(1, (s.open[q.c] || []).length / q.n) + r() * .05;
        if (v > score) { score = v; best = k; }
      }
      moves.push(best); place(s, cols[best][at[best]++]);
    }
  }
  // Peluang menang pemain tiruan yang diincar: tinggi di awal, makin kecil di level lanjut.
  function targetRate(n) {
    if (n <= 3) return 1;
    const t = Math.min(1, Math.log(n / 3) / Math.log(60)), dip = [0, .25, .05, .15, 0, .3, .1, .2, 0, .4][n % 10];
    return Math.min(1, .9 - .85 * t + dip * t);
  }

  function measure(r, b, cols, times) {
    let w = 0, sol = null;
    for (let i = 0; i < times; i++) { const m = trial(r, b, cols); if (m) { w++; sol = m; } }
    return { rate: w / times, sol };
  }

  function makeLevel(n) {
    const { N, name, grid } = picture(n), r = rng(n * 104729 + 7), b = board(N, grid);
    const avg = n <= 2 ? 16 : Math.max(8, 13 - n * .06) + (N - 12) * .5 + r() * 3, target = targetRate(n), hard = n <= 3 ? .1 : Math.min(.85, .25 + n * .012);
    let seq = null;
    for (let i = 0; i < 8 && !seq; i++) seq = buildOrder(r, b, cutBoxes(r, grid, avg), hard * (1 - i * .1), SLOTS - 1);
    const safe = !seq;
    seq ||= safeOrder(r, b, avg);
    let { cols, sol } = deal(r, seq), rate = measure(r, b, cols, 16).rate;
    // Perubahan antrean hanya diterima bila ada permainan yang benar-benar menang (solusinya disimpan).
    const consider = next => {
      const m = measure(r, b, next, 20);
      if (m.sol && Math.abs(m.rate - target) <= Math.abs(rate - target)) { cols = next; rate = m.rate; sol = m.sol; }
      return m.rate;
    };
    // Warna yang rata-rata terletak dekat tepi = 1, yang paling dalam = 0.
    const deep = {}, cnt = {};
    grid.forEach((c, i) => { const x = i % N, y = Math.floor(i / N); deep[c] = (deep[c] || 0) + Math.min(x, y, N - 1 - x, N - 1 - y); cnt[c] = (cnt[c] || 0) + 1; });
    const bury = {}, ds = Object.keys(cnt).sort((a, c) => deep[c] / cnt[c] - deep[a] / cnt[a]); ds.forEach((c, i) => { bury[c] = i / Math.max(1, ds.length - 1); });
    // 1) Cari kadar kesulitan: 0 = kotak berurutan sesuai solusi, 1 = warna terkubur justru di depan.
    for (let i = 0, lo = 0, hi = 1; i < 9 && Math.abs(rate - target) > .07; i++) {
      const mix = (lo + hi) / 2, L = seq.length;
      const order = seq.map((q, k) => [q, (1 - mix) * k + mix * bury[q.c] * L + r() * L * .15]).sort((x, y) => x[1] - y[1]).map(x => x[0]);
      if (consider(deal(r, order).cols) > target) lo = mix; else hi = mix;
    }
    // 2) Haluskan dengan menukar beberapa kotak.
    for (let i = 0; i < 25 && Math.abs(rate - target) > .1; i++) {
      const next = cols.map(c => c.slice());
      for (let k = 1 + Math.floor(r() * 2); k > 0; k--) {
        const u = pick(r, next), v = pick(r, next), x = Math.floor(r() * u.length), y = Math.floor(r() * v.length);
        if (u.length && v.length) [u[x], v[y]] = [v[y], u[x]];
      }
      consider(next);
    }
    return { n, N, name, grid, board: b, cols, sol, rate, safe };
  }

  const api = { COLUMNS, SLOTS, MAX_LEVEL, rng, picture, makeLevel, start, clone, place, settle, won, lost, targetRate };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
