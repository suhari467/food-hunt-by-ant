// Tampilan, animasi semut, simpanan progres. Aturan mainnya ada di engine.js.
{
  const { makeLevel, picture, start: newState, place, won, lost, MAX_LEVEL } = Engine;
  const { COLORS } = Pictures;
  const $ = id => document.getElementById(id);
  const UNDOS = 3, EXTRAS = 1, PAGE = 50, KEY = 'semut-warna';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- simpanan ----------
  // stars[i] = bintang level i+1 ("0" belum selesai). moves = langkah level berjalan (0-3 kolom, "x" wadah tambahan).
  const save = { max: 1, stars: '', cur: 1, moves: [], undos: 0, sound: true, fast: false };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
  const mergeStars = (a, b) => { let o = ''; for (let i = 0; i < Math.max(a.length, b.length); i++) o += Math.max(+a[i] || 0, +b[i] || 0); return o; };

  // Di claude.ai progres juga disimpan ke akun pemain; di tempat lain cukup di peramban.
  let cloud = null;
  async function syncCloud() {
    if (!cloud) return;
    try {
      const snap = await cloud.get(), d = snap.exists ? snap.data() : {};
      const stars = mergeStars(save.stars, String(d.stars || '')), max = Math.min(MAX_LEVEL, Math.max(save.max, +d.max || 1));
      const fresh = !snap.metadata?.fromCache;
      save.stars = stars; save.max = max; store();
      if (fresh && (stars !== d.stars || max !== d.max)) await cloud.set({ stars, max });
    } catch {}
  }
  (async () => {
    try {
      const use = window.claude?.use; if (!use) return;
      const [user, db] = await Promise.all([window.claude.use('user'), window.claude.use('db')]);
      const id = user && db && await user.id(); if (!id) return;
      cloud = db.doc('data/users/' + id + '/progress'); await syncCloud();
      if ($('d-map').open) drawMap();
    } catch {}
  })();

  // ---------- suara ----------
  let ac = null, lastBlip = 0;
  function tone(f, len = .08, type = 'triangle', vol = .12, at = 0) {
    if (!save.sound) return;
    try {
      ac ||= new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
      o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
    } catch {}
  }
  const tune = (notes, type) => notes.forEach((f, i) => tone(f, .22, type, .12, i * .11));

  // ---------- keadaan ----------
  let L, state, at;             // level, keadaan logika, posisi depan tiap kolom
  let shown;                    // petak yang sudah hilang di layar (menyusul logika)
  let claimed;                  // petak yang hilang ATAU sedang dituju semut, supaya semut bisa berangkat beriringan
  let slots = [];               // kotak yang terlihat di wadah
  let ants = [], ended = false, reported = false, picked = 0;
  let geo = null, blocks = null, sprites = {};

  const extra = () => save.moves.filter(m => m === 'x').length;

  function load(n, moves = [], undos = 0) {
    L = makeLevel(n);
    Object.assign(save, { cur: n, moves: [], undos });
    replay(moves); layout();
    say(n === 1 && !save.moves.length ? 'Ketuk kotak semut untuk memulai' : '');
  }
  // Bangun ulang keadaan dari daftar langkah (dipakai untuk memuat, mengurungkan, dan mengulang).
  function replay(moves) {
    state = newState(L.board); at = [0, 0, 0, 0]; const ok = [];
    for (const m of moves) {
      if (m === 'x') { state.cap++; ok.push(m); continue; }
      const q = L.cols[m]?.[at[m]]; if (!q || state.active.length >= state.cap) break;
      at[m]++; place(state, q); ok.push(m);
    }
    save.moves = ok; store();
    shown = state.gone.slice(); claimed = shown.slice(); ants = []; ended = reported = false; picked = L.grid.length - state.left;
    slots = Array(state.cap).fill(null);
    state.active.forEach((a, i) => { slots[i] = { id: a.id, c: a.c, left: a.left, todo: [], ready: 0 }; });
    drawBlocks(); drawSlots(); drawQueue(); drawBar();
    ended = won(state) || lost(state);
  }

  function tap(k, el) {
    if (ended) return;
    const q = L.cols[k][at[k]]; if (!q) return;
    const i = slots.indexOf(null);
    if (i < 0) { el?.classList.remove('no'); void el?.offsetWidth; el?.classList.add('no'); tone(140, .12, 'square', .06); say(ants.length ? 'Tunggu sampai ada wadah kosong' : 'Semua wadah penuh'); return; }
    const from = el?.getBoundingClientRect(), log = [];
    place(state, q, log); at[k]++; save.moves.push(k); store();
    slots[i] = { id: q.id, c: q.c, left: q.n, todo: [], ready: performance.now() + (calm ? 0 : 240) };
    for (const [id, cell] of log) slots.find(s => s && s.id === id).todo.push(cell);
    ended = won(state) || lost(state);
    tone(420, .09); say(''); drawSlots(); drawQueue(); drawBar();
    const to = slots[i].el;
    if (from && !calm) {
      const r = to.getBoundingClientRect();
      to.animate([{ transform: `translate(${from.x + from.width / 2 - r.x - r.width / 2}px,${from.y + from.height / 2 - r.y - r.height / 2}px) scale(${from.width / r.width})` }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.3,1.3,.6,1)' });
    }
    wake();
  }

  function undo() {
    const i = save.moves.findLastIndex(m => m !== 'x');
    if (i < 0 || save.undos >= UNDOS) return;
    save.undos++; const m = save.moves.slice(); m.splice(i, 1); replay(m); tone(300, .1); say('Satu langkah diurungkan');
  }
  function addSlot() {
    if (extra() >= EXTRAS) return;
    state.cap++; slots.push(null); save.moves.push('x'); store();
    ended = won(state) || lost(state); reported = false;
    drawSlots(); drawBar(); measure(); tone(620, .12); say('Wadah bertambah satu'); wake();
  }

  // ---------- gambar DOM ----------
  const ink = c => ('YWSKTOA'.includes(c) ? '#3b1f12' : '#fff');
  const look = c => `--c:${COLORS[c][1]};--d:${COLORS[c][2]};--t:${ink(c)}`;
  function drawSlots() {
    $('slots').replaceChildren(...slots.map((s, i) => {
      const d = document.createElement('div'); d.className = 'slot';
      if (s) { s.el ||= document.createElement('div'); s.el.className = 'box'; s.el.style = look(s.c); s.el.textContent = s.left; d.append(s.el); d.setAttribute('aria-label', `Wadah ${i + 1}: ${COLORS[s.c][0]}, sisa ${s.left}`); }
      else d.setAttribute('aria-label', `Wadah ${i + 1} kosong`);
      return d;
    }));
    measure();
  }
  function drawQueue() {
    const old = document.activeElement?.dataset?.col;
    $('queue').replaceChildren(...L.cols.map((col, k) => {
      const d = document.createElement('div'), rest = col.slice(at[k]); d.className = 'col' + (rest.length ? '' : ' done');
      rest.slice(0, 5).forEach((q, i) => {
        const b = document.createElement(i ? 'div' : 'button'); b.className = 'box' + (i ? '' : ' front'); b.style = look(q.c);
        b.textContent = q.n;
        if (!i) {
          b.dataset.col = k; b.setAttribute('aria-label', `${COLORS[q.c][0]}, ${q.n} semut, kolom ${k + 1}`);
          b.insertAdjacentHTML('beforeend', '<svg><use href="#ant"/></svg>'); b.onclick = () => tap(k, b);
          if (L.n === 1 && !save.moves.length && k === L.sol[0]) b.classList.add('hint');
        }
        d.append(b);
      });
      if (rest.length > 3) { const m = document.createElement('div'); m.className = 'more'; m.textContent = `${rest.length} kotak`; d.append(m); }
      return d;
    }));
    if (old != null) document.querySelector(`[data-col="${old}"]`)?.focus({ preventScroll: true });
  }
  function drawBar() {
    $('lvl').textContent = 'Level ' + L.n;
    const u = UNDOS - save.undos, x = EXTRAS - extra();
    $('n-undo').textContent = u; $('n-slot').textContent = x;
    $('btn-undo').disabled = !u || !save.moves.some(m => m !== 'x'); $('btn-slot').disabled = !x;
    $('btn-fast').setAttribute('aria-pressed', save.fast); $('btn-sound').setAttribute('aria-pressed', save.sound);
    count();
  }
  const count = () => { $('count').textContent = `Sisa ${L.grid.length - picked} balok`; };
  let sayTimer; function say(t) { $('say').textContent = t; clearTimeout(sayTimer); if (t && L.n !== 1) sayTimer = setTimeout(() => { $('say').textContent = ''; }, 2500); }

  // ---------- tata letak & pemandangan ----------
  const sc = $('scene'), ov = $('ants'), g = ov.getContext('2d');
  let dpr = 1;
  function layout() {
    const st = $('stage'), tray = $('tray');
    tray.style.width = tray.style.height = '0px';
    let used = 0; for (const e of st.children) if (e !== tray) used += e.offsetHeight;
    const cs = getComputedStyle(st);
    const free = st.clientHeight - used - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 22;
    const wide = st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const size = Math.max(180, Math.min(wide, free));
    tray.style.width = tray.style.height = size + 'px';
    dpr = Math.min(2, devicePixelRatio || 1);
    for (const c of [sc, ov]) { c.width = innerWidth * dpr; c.height = innerHeight * dpr; }
    measure(); sprites = {}; drawBlocks(); drawScene(); wake();
  }
  function measure() {
    if (!L) return;
    const t = $('tray').getBoundingClientRect(), h = $('hole').getBoundingClientRect();
    const cell = t.width / (L.N + 1.7), pad = cell * .85;
    geo = { cell, x: t.x + pad, y: t.y + pad, tray: t, hole: [t.x + t.width / 2, h.y + h.height * .52], slots: [...$('slots').children].map(e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + 4]; }) };
  }
  const mid = (r, c) => [geo.x + (c + .5) * geo.cell, geo.y + (r + .5) * geo.cell];

  function drawScene() {
    const c = sc.getContext('2d'), W = innerWidth, H = innerHeight, t = geo.tray, rnd = Engine.rng(42);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [hx, hy] = geo.hole, edge = $('hole').getBoundingClientRect().bottom - 8;
    c.fillStyle = '#7cc74a'; c.fillRect(0, 0, W, H);
    // garis rumput terang-gelap
    c.fillStyle = '#72bd42'; for (let y = 0; y < edge; y += 88) { c.beginPath(); c.moveTo(0, y + 30); c.quadraticCurveTo(W / 2, y - 10, W, y + 34); c.lineTo(W, y + 74); c.quadraticCurveTo(W / 2, y + 34, 0, y + 70); c.fill(); }
    const outside = (x, y) => x < t.x - 14 || x > t.right + 14 || y < t.y - 10 || y > t.bottom + 12 && x < t.x - 14;
    for (let i = 0; i < W * edge / 2600; i++) {
      const x = rnd() * W, y = 56 + rnd() * (edge - 70), kind = rnd(); if (!outside(x, y)) continue;
      if (kind < .72) { c.strokeStyle = kind < .4 ? '#5aa632' : '#97db62'; c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); for (const k of [-5, 0, 5]) { c.moveTo(x, y); c.quadraticCurveTo(x + k * .4, y - 6, x + k, y - 9 - (k ? 0 : 3)); } c.stroke(); }
      else { c.fillStyle = '#5aa632'; c.beginPath(); c.ellipse(x + 1, y + 3, 7, 3, 0, 0, 7); c.fill(); c.fillStyle = kind < .85 ? '#fff' : '#ff9cc4'; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + Math.cos(k * 1.257) * 4, y + Math.sin(k * 1.257) * 4, 3, 0, 7); c.fill(); } c.fillStyle = '#ffd23a'; c.beginPath(); c.arc(x, y, 2.5, 0, 7); c.fill(); }
    }
    // tanah
    const wavy = (y0, a, f, s) => { c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 12; x += 12) c.lineTo(x, y0 + Math.sin(x * f + s) * a + Math.sin(x * f * 2.7 + s) * a * .4); c.lineTo(W, H); c.fill(); };
    c.fillStyle = '#3f8b2c'; wavy(edge - 9, 4, .028, 1); c.fillStyle = '#9c5d34'; wavy(edge, 4, .028, 1); c.fillStyle = '#83492a'; wavy(edge + 20, 6, .017, 2);
    const low = $('slots').getBoundingClientRect().bottom + 14; c.fillStyle = '#6d3a21'; wavy(low, 9, .012, 4); c.fillStyle = '#5d301b'; wavy(low + (H - low) * .55, 11, .01, 1);
    for (let i = 0; i < W * (H - edge) / 5200; i++) { const x = rnd() * W, y = edge + 22 + rnd() * (H - edge), r = 3 + rnd() * 8; c.fillStyle = '#3a1c0f55'; c.beginPath(); c.ellipse(x, y + 2, r, r * .7, 0, 0, 7); c.fill(); c.fillStyle = rnd() < .5 ? '#b58259' : '#a0734f'; c.beginPath(); c.ellipse(x, y, r, r * .7, 0, 0, 7); c.fill(); c.fillStyle = '#ffffff38'; c.beginPath(); c.ellipse(x - r * .3, y - r * .25, r * .35, r * .2, 0, 0, 7); c.fill(); }
    // nampan papan
    const rr = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
    c.fillStyle = '#4f9a2c'; rr(t.x - 6, t.y + 4, t.width + 12, t.height + 8, 20); c.fillStyle = '#c98e52'; rr(t.x - 6, t.y - 6, t.width + 12, t.height + 12, 18); c.fillStyle = '#e9c98d'; rr(t.x, t.y, t.width, t.height, 13);
    c.fillStyle = '#dcb777'; for (let i = 0; i < 130; i++) { c.beginPath(); c.arc(t.x + 6 + rnd() * (t.width - 12), t.y + 6 + rnd() * (t.height - 12), 1 + rnd() * 1.8, 0, 7); c.fill(); }
    // gundukan & lubang
    const u = Math.min(1.25, $('hole').offsetHeight / 44);
    c.fillStyle = '#c98e52'; c.beginPath(); c.moveTo(hx - 78 * u, edge + 2); c.quadraticCurveTo(hx - 50 * u, hy - 18 * u, hx, hy - 19 * u); c.quadraticCurveTo(hx + 50 * u, hy - 18 * u, hx + 78 * u, edge + 2); c.fill();
    c.fillStyle = '#dca768'; c.beginPath(); c.ellipse(hx, hy - 2 * u, 40 * u, 16 * u, 0, 0, 7); c.fill(); c.fillStyle = '#2a130a'; c.beginPath(); c.ellipse(hx, hy, 31 * u, 11.5 * u, 0, 0, 7); c.fill(); c.fillStyle = '#4a2616'; c.beginPath(); c.ellipse(hx, hy + 4 * u, 25 * u, 7 * u, 0, 0, 7); c.fill(); c.fillStyle = '#1a0a04'; c.beginPath(); c.ellipse(hx, hy + 2 * u, 27 * u, 8 * u, 0, 0, 7); c.fill();
  }

  function block(c, code, x, y, s) {
    const [, base, dark] = COLORS[code], r = s * .2, q = Math.max(.5, s * .035);
    c.fillStyle = dark; c.beginPath(); c.roundRect(x + q, y + q, s - 2 * q, s - 2 * q, r); c.fill();
    c.fillStyle = base; c.beginPath(); c.roundRect(x + q, y + q, s - 2 * q, s * .84 - q, r); c.fill();
    c.fillStyle = '#ffffff4d'; c.beginPath(); c.roundRect(x + s * .17, y + s * .13, s * .66, s * .14, s * .07); c.fill();
  }
  function drawBlocks() {
    if (!geo || !L) return; measure();
    blocks = document.createElement('canvas'); const s = geo.cell * dpr; blocks.width = blocks.height = Math.ceil(s * L.N);
    const c = blocks.getContext('2d'); L.grid.forEach((k, i) => { if (!shown[i]) block(c, k, (i % L.N) * s, Math.floor(i / L.N) * s, s); });
    wake();
  }

  // Semut dilihat dari atas, menghadap kanan. 4 bingkai langkah kaki per warna.
  function sprite(code) {
    if (sprites[code]) return sprites[code];
    const size = Math.max(17, geo.cell * 1.5) * dpr, dark = COLORS[code][2], base = COLORS[code][1];
    return sprites[code] = [0, 1, 2, 3].map(f => {
      const c = document.createElement('canvas'); c.width = c.height = Math.ceil(size); const x = c.getContext('2d'); x.scale(size / 40, size / 40); x.translate(20, 20);
      const sw = [0, 1, 0, -1][f]; x.lineCap = 'round'; x.strokeStyle = '#26130b'; x.lineWidth = 2.2;
      x.beginPath(); for (const side of [-1, 1]) { [-5, 0, 5].forEach((lx, i) => { const w = sw * side * (i % 2 ? 1 : -1) * 3; x.moveTo(lx * .6, 0); x.lineTo(lx + w * .5 + (i - 1) * 2, side * 8); x.lineTo(lx + w + (i - 1) * 5, side * 13); }); x.moveTo(12, side * 2); x.quadraticCurveTo(16, side * 3, 18, side * 8); } x.stroke();
      const body = (cx, rx, ry) => { x.fillStyle = '#26130b'; x.beginPath(); x.ellipse(cx, 0, rx + 1.3, ry + 1.3, 0, 0, 7); x.fill(); x.fillStyle = code === 'W' ? '#efe6d6' : code === 'D' ? '#5b5669' : dark; x.beginPath(); x.ellipse(cx, 0, rx, ry, 0, 0, 7); x.fill(); x.fillStyle = base; x.beginPath(); x.ellipse(cx - rx * .1, -ry * .3, rx * .62, ry * .42, 0, 0, 7); x.fill(); };
      body(-10, 7.5, 6); body(0, 4, 3.6); body(9, 5.5, 5.2);
      x.fillStyle = '#fff'; for (const s of [-1, 1]) { x.beginPath(); x.arc(11, s * 2.6, 1.7, 0, 7); x.fill(); } x.fillStyle = '#17151d'; for (const s of [-1, 1]) { x.beginPath(); x.arc(11.7, s * 2.6, .9, 0, 7); x.fill(); }
      return c;
    });
  }

  // ---------- jalan semut ----------
  // Petak + 1 lajur di sekeliling papan; semut hanya lewat petak yang sudah kosong.
  function route(cell) {
    const N = L.N, W = N + 2, from = new Int16Array(W * W).fill(-1), goal = (Math.floor(cell / N) + 1) * W + (cell % N) + 1;
    const q = [goal]; from[goal] = goal;
    for (let h = 0; h < q.length; h++) {
      const p = q[h], x = p % W, y = (p - x) / W;
      for (const [a, b] of [[x, y + 1], [x - 1, y], [x + 1, y], [x, y - 1]]) {
        if (a < 0 || b < 0 || a >= W || b >= W) continue; const k = b * W + a; if (from[k] >= 0) continue;
        if (a > 0 && b > 0 && a <= N && b <= N && !claimed[(b - 1) * N + a - 1]) continue;
        from[k] = p; q.push(k);
      }
    }
    return x0 => { // titik dari tepi bawah (kolom x0) menuju balok
      const c = Math.max(0, Math.min(W - 1, Math.round((x0 - geo.x) / geo.cell + .5))); let p = (W - 1) * W + c; const pts = [];
      for (;;) { pts.push(mid(Math.floor(p / W) - 1, p % W - 1)); if (from[p] === p) break; p = from[p]; }
      const out = [pts[0]]; for (let i = 1; i < pts.length; i++) out.push([(pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2]);
      out.push(pts.at(-1)); return out;
    };
  }
  function track(pts) { const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, d, len: d.at(-1) }; }
  function along(t, s) { let i = t.hint || 1; while (i < t.pts.length - 1 && t.d[i] < s) i++; t.hint = i; const a = t.pts[i - 1], b = t.pts[i], k = Math.min(1, (s - t.d[i - 1]) / (t.d[i] - t.d[i - 1] || 1)); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[1] - a[1], b[0] - a[0])]; }
  const reachable = (i, shown) => { const N = L.N, c = i % N; return i < N || i >= N * N - N || !c || c === N - 1 || shown[i - 1] || shown[i + 1] || shown[i - N] || shown[i + N]; };

  let running = false, before = 0;
  function wake() { if (!running) { running = true; before = performance.now(); requestAnimationFrame(frame); } }
  function frame(now) {
    const dt = Math.min(.05, (now - before) / 1000); before = now;
    const rate = (save.fast ? 2.2 : 1) * (calm ? 2 : 1), speed = Math.max(300, geo.tray.width * 1.05) * rate;
    // semut keluar satu per satu dari tiap wadah
    slots.forEach((s, i) => {
      if (!s || now < s.ready) return;
      if (s.todo.length && reachable(s.todo[0], claimed)) {
        const cell = s.todo.shift(); claimed[cell] = 1; const way = route(cell), from = geo.slots[i], up = way(from[0]), back = way(geo.hole[0]).reverse();
        ants.push({ c: s.c, cell, s: 0, wob: Math.random() * 4, out: track([from, ...up]), back: track([...back, geo.hole]) });
        s.left--; s.el.textContent = s.left; s.ready = now + 60 / rate;
        if (!s.left) { slots[i] = null; const el = s.el; tone(700, .1); (calm ? Promise.resolve() : el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)', offset: .3 }, { transform: 'scale(0)' }], { duration: 220 }).finished).then(() => el.remove(), () => {}); }
      }
      s.el.classList.toggle('wait', !s.todo.length && s.left > 0);
    });
    $('slots').classList.toggle('full', slots.every(s => s && !s.todo.length));

    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ov.width, ov.height);
    if (blocks) g.drawImage(blocks, geo.x * dpr, geo.y * dpr);
    const k = geo.cell * dpr;
    ants = ants.filter(a => {
      a.s += speed * dt;
      if (!a.home && a.s >= a.out.len && !reachable(a.cell, shown)) a.s = a.out.len; // tunggu semut di depannya
      else if (!a.home && a.s >= a.out.len) {
        a.home = true; a.s = 0; shown[a.cell] = 1; picked++; count();
        const x = a.cell % L.N, y = Math.floor(a.cell / L.N); blocks.getContext('2d').clearRect(x * k - .5, y * k - .5, k + 1, k + 1);
        // tetangga ikut digambar ulang supaya tepinya tidak terpotong
        const bc = blocks.getContext('2d'); for (const q of L.board.near[a.cell]) if (q >= 0 && !shown[q]) block(bc, L.grid[q], (q % L.N) * k, Math.floor(q / L.N) * k, k);
        if (now - lastBlip > 55) { lastBlip = now; tone(520 + (picked % 12) * 38, .05, 'sine', .07); }
      }
      const t = a.home ? a.back : a.out; if (a.home && a.s >= t.len) return false;
      const [x, y, ang] = along(t, a.s), sp = sprite(a.c)[Math.floor(a.wob + a.s / Math.max(4, geo.cell * .4)) % 4], w = sp.width;
      const left = t.len - a.s, sink = a.home && left < 16 ? left / 16 : 1;
      g.setTransform(Math.cos(ang) * sink, Math.sin(ang) * sink, -Math.sin(ang) * sink, Math.cos(ang) * sink, x * dpr, y * dpr);
      g.drawImage(sp, -w / 2, -w / 2);
      if (a.home) { const b = Math.max(9 * dpr, k * .8); block(g, a.c, w * .12, -b / 2, b); }
      return true;
    });

    if (ants.length || slots.some(s => s && s.todo.length)) requestAnimationFrame(frame);
    else { running = false; if (ended && !reported) { reported = true; setTimeout(finish, calm ? 0 : 350); } }
  }

  // ---------- menang & kalah ----------
  function drawPicture(cv, p, px) { cv.width = cv.height = p.N * px; const c = cv.getContext('2d'); p.grid.forEach((k, i) => { const x = (i % p.N) * px, y = Math.floor(i / p.N) * px; if (px > 6) block(c, k, x, y, px); else { c.fillStyle = COLORS[k][1]; c.fillRect(x, y, px, px); } }); }
  const starRow = n => [1, 2, 3].map(i => `<svg class="${i <= n ? 'on' : ''}"><use href="#star"/></svg>`).join('');
  function finish() {
    if (won(state)) {
      const helps = save.undos + extra(), n = helps === 0 ? 3 : helps <= 2 ? 2 : 1, i = L.n - 1;
      save.stars = mergeStars(save.stars, '0'.repeat(i) + n); save.max = Math.min(MAX_LEVEL, Math.max(save.max, L.n + 1)); store(); syncCloud();
      drawPicture($('win-pic'), L, 20); $('win-title').textContent = L.name; $('win-stars').innerHTML = starRow(n);
      $('win-text').textContent = `Level ${L.n} selesai. ` + (n === 3 ? 'Tanpa bantuan sama sekali.' : `Bantuan dipakai ${helps} kali.`);
      $('win-next').hidden = L.n >= MAX_LEVEL; tune([523, 659, 784, 1047]); open('d-win');
    } else if (lost(state)) {
      const u = UNDOS - save.undos, x = EXTRAS - extra();
      $('lose-text').textContent = `Tidak ada semut yang bisa bekerja lagi. Tersisa ${state.left} balok.`;
      $('lose-undo').hidden = !u; $('lose-undo').textContent = `Urungkan 1 langkah (sisa ${u})`; $('lose-slot').hidden = !x;
      tune([330, 262, 196], 'sawtooth'); open('d-lose');
    }
  }
  const open = id => { if (!$(id).open) $(id).showModal(); };
  const close = () => document.querySelectorAll('dialog[open]').forEach(d => d.close());

  // ---------- peta level ----------
  let page = 0;
  function drawMap() {
    const pages = Math.ceil(MAX_LEVEL / PAGE), a = page * PAGE + 1, b = Math.min(MAX_LEVEL, a + PAGE - 1);
    $('pg-label').textContent = `${a} – ${b}`; $('pg-prev').disabled = !page; $('pg-next').disabled = page >= pages - 1;
    $('go-n').max = save.max; $('go-n').placeholder = '1–' + save.max;
    const list = []; for (let n = a; n <= b; n++) {
      const el = document.createElement('button'), s = +save.stars[n - 1] || 0; el.disabled = n > save.max; if (n === L.n) el.className = 'now';
      if (s) { const cv = document.createElement('canvas'); drawPicture(cv, picture(n), 3); el.append(cv); }
      el.append(String(n)); if (s) { const i = document.createElement('i'); i.innerHTML = starRow(s); el.append(i); }
      el.setAttribute('aria-label', `Level ${n}` + (s ? `, ${s} bintang` : el.disabled ? ', terkunci' : '')); el.onclick = () => { close(); load(n); }; list.push(el);
    }
    $('grid').replaceChildren(...list);
  }

  // ---------- tombol ----------
  $('btn-map').onclick = () => { page = Math.floor((L.n - 1) / PAGE); drawMap(); open('d-map'); };
  $('pg-prev').onclick = () => { page--; drawMap(); }; $('pg-next').onclick = () => { page++; drawMap(); };
  $('go').onsubmit = e => { e.preventDefault(); const n = Math.floor(+$('go-n').value); if (n >= 1 && n <= save.max) { $('go-n').value = ''; close(); load(n); } else $('go-n').select(); };
  $('btn-help').onclick = () => open('d-help');
  $('btn-sound').onclick = () => { save.sound = !save.sound; store(); drawBar(); tone(600); };
  $('btn-fast').onclick = () => { save.fast = !save.fast; store(); drawBar(); };
  $('btn-undo').onclick = undo; $('btn-slot').onclick = addSlot; $('btn-again').onclick = () => load(L.n);
  $('win-next').onclick = () => { close(); load(L.n + 1); }; $('win-again').onclick = $('lose-again').onclick = () => { close(); load(L.n); };
  $('lose-undo').onclick = () => { close(); undo(); }; $('lose-slot').onclick = () => { close(); addSlot(); };
  document.querySelectorAll('[data-close]').forEach(b => { b.onclick = close; });
  for (const id of ['d-win', 'd-lose']) $(id).addEventListener('cancel', e => e.preventDefault());
  addEventListener('keydown', e => { if (!document.querySelector('dialog[open]') && '1234'.includes(e.key) && !e.repeat && !e.ctrlKey && !e.metaKey) tap(+e.key - 1, document.querySelector(`[data-col="${+e.key - 1}"]`)); });
  // Tombol kembali di aplikasi Android: true = sudah ditangani di sini.
  window.appBack = () => { const d = document.querySelector('dialog[open]'); if (d && (d.id === 'd-map' || d.id === 'd-help')) { d.close(); return true; } return false; };
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { layout(); }, 80); });

  // Level berjalan dilanjutkan dari langkah tersimpan.
  save.max = Math.max(1, Math.min(MAX_LEVEL, save.max | 0)); 
  load(Math.max(1, Math.min(save.max, save.cur | 0)), Array.isArray(save.moves) ? save.moves.slice() : [], save.undos | 0);
  document.fonts?.ready.then(layout);
}
