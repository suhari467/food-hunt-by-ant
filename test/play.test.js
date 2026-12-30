// Uji di peramban: node test/play.test.js [folder tangkapan layar]
const { chromium } = require('playwright'), path = require('path'), G = require('../js/engine.js');
const http = require('http'), fs = require('fs'), root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = http.createServer((q, a) => { const f = path.join(root, q.url === '/' ? 'index.html' : path.normalize(q.url)); fs.readFile(f, (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); a.end(d); }); });
const out = process.argv[2]; let url;
const check = (ok, t) => { console.log(ok ? 'ok   ' : 'GAGAL', t); if (!ok) process.exitCode = 1; };
async function open(b, view, save) {
  const c = await b.newContext({ viewport: view, hasTouch: view.width < 500 }), p = await c.newPage(); p.errs = []; p.setDefaultTimeout(8000);
  p.on('pageerror', e => p.errs.push(e.message));
  if (save) await p.addInitScript(s => { if (!localStorage.getItem('semut-warna')) localStorage.setItem('semut-warna', s); }, JSON.stringify(save));
  await p.goto(url); await p.waitForTimeout(300); return p;
}
const shot = (p, n) => out && p.screenshot({ path: `${out}/${n}.png` });
const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem('semut-warna')));
const free = p => p.waitForFunction(() => [...document.querySelectorAll('.slot')].some(s => !s.children.length), null, { timeout: 20000 });
async function win(p, n, name) {
  const L = G.makeLevel(n); let i = 0;
  for (const k of L.sol) { await free(p); await p.click(`[data-col="${k}"]`, { force: true }); if (++i === Math.ceil(L.sol.length * .5)) { await p.waitForTimeout(500); await shot(p, name); } }
  await p.waitForSelector('#d-win[open]', { timeout: 30000 });
}
const tests = {
  async pemula(b) {
    const p = await open(b, { width: 390, height: 780 }); await shot(p, 'awal');
    await win(p, 1, 'lv1'); await p.waitForTimeout(300); await shot(p, 'menang');
    const s = await saved(p); check(s.max === 2 && s.stars === '3', 'level 1 menang, level 2 terbuka, 3 bintang');
    await p.click('#win-next'); check((await p.textContent('#lvl')) === 'Level 2', 'lanjut ke level 2'); check(!p.errs.length, 'tanpa galat ' + p.errs);
  },
  async lanjut(b) {
    const p = await open(b, { width: 390, height: 780 }, { max: 121, cur: 121, stars: '3'.repeat(120), fast: true });
    await win(p, 121, 'lv121'); check(true, 'level 121 bisa dimenangkan lewat tampilan'); await p.click('#win-next'); await p.waitForTimeout(300); await p.click('#btn-map'); await p.waitForTimeout(300); await shot(p, 'peta'); check(!p.errs.length, 'tanpa galat ' + p.errs);
  },
  async kalah(b) {
    // cari urutan yang kalah pada level 104
    const L = G.makeLevel(104); let bad = null;
    for (let t = 0; t < 3000 && !bad; t++) { const r = G.rng(t), s = G.start(L.board), at = [0, 0, 0, 0], m = []; while (!G.won(s) && !G.lost(s)) { const ok = [0, 1, 2, 3].filter(k => L.cols[k][at[k]]), k = ok[Math.floor(r() * ok.length)]; m.push(k); G.place(s, L.cols[k][at[k]++]); } if (G.lost(s)) bad = m; }
    const p = await open(b, { width: 720, height: 800 }, { max: 104, cur: 104, fast: true });
    for (const k of bad) { await free(p); await p.click(`[data-col="${k}"]`); }
    await p.waitForSelector('#d-lose[open]', { timeout: 30000 }); await p.waitForTimeout(300); await shot(p, 'kalah'); check(true, 'kalah saat 5 wadah buntu');
    await p.click('#lose-undo'); check((await saved(p)).moves.length === bad.length - 1, 'urungkan membuang 1 langkah');
    await p.click(`[data-col="${bad.at(-1)}"]`); await p.waitForSelector('#d-lose[open]'); await p.click('#lose-slot'); check(await p.locator('.slot').count() === 6, 'wadah jadi 6');
    await p.waitForTimeout(2500); await shot(p, 'lebar'); const before = await saved(p), q = await p.textContent('#queue'), w = await p.textContent('#slots');
    await p.reload(); await p.waitForTimeout(300); check(JSON.stringify(await saved(p)) === JSON.stringify(before) && q === await p.textContent('#queue') && w === await p.textContent('#slots'), 'muat ulang melanjutkan permainan');
    check(!p.errs.length, 'tanpa galat ' + p.errs);
  },
  async layar(b) {
    for (const [w, h] of [[320, 568], [360, 640], [1280, 720], [768, 1024]]) {
      const p = await open(b, { width: w, height: h }, { max: 60, cur: 59 }); await shot(p, `${w}x${h}`);
      const r = await p.evaluate(() => { const n = document.querySelector('nav').getBoundingClientRect(), q = document.querySelector('#queue').getBoundingClientRect(); return n.bottom <= innerHeight && q.bottom <= n.top && document.documentElement.scrollWidth <= innerWidth; }); check(r, `muat di layar ${w}x${h}`);
    }
  },
};
(async () => { await new Promise(r => server.listen(0, r)); url = `http://localhost:${server.address().port}/`; const b = await chromium.launch(); await Promise.all(Object.entries(tests).map(([n, f]) => f(b).catch(e => check(false, n + ': ' + e.message)))); await b.close(); server.close(); })();
