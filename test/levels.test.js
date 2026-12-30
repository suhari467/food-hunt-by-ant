// node test/levels.test.js [dari] [sampai]  -> memeriksa setiap level bisa diselesaikan dan unik
const G = require('../js/engine.js');
const from = +process.argv[2] || 1, to = +process.argv[3] || 300;
let bad = 0, safe = 0, slow = 0, total = 0; const seen = new Map(), bands = {};
for (let n = from; n <= to; n++) {
  const t0 = performance.now(), L = G.makeLevel(n), ms = performance.now() - t0;
  slow = Math.max(slow, ms); total += ms; safe += L.safe;
  // jalankan solusi lewat antrean asli
  const s = G.start(L.board), at = [0, 0, 0, 0]; let peak = 0, ok = true;
  for (const k of L.sol) {
    if (G.lost(s)) { ok = false; break; }
    const q = L.cols[k][at[k]++]; G.place(s, q); peak = Math.max(peak, s.active.length);
  }
  const need = {}, have = {};
  L.grid.forEach(c => need[c] = (need[c] || 0) + 1); L.cols.flat().forEach(q => have[q.c] = (have[q.c] || 0) + q.n);
  if (Object.keys(need).some(c => need[c] !== have[c]) || L.grid.length !== L.N * L.N) ok = false;
  if (!ok || !G.won(s)) { bad++; console.log('GAGAL level', n); }
  const key = L.grid.join(''); if (seen.has(key)) console.log('gambar kembar', n, seen.get(key)); seen.set(key, n);
  const b = bands[n <= 10 ? '1-10' : n <= 30 ? '11-30' : n <= 100 ? '31-100' : '>100'] ||= { n: 0, N: 0, box: 0, rate: 0, peak: 0, col: 0 };
  b.n++; b.N += L.N; b.box += L.sol.length; b.rate += L.rate; b.peak += peak; b.col += Object.keys(need).length;
}
for (const k in bands) { const b = bands[k]; console.log(k.padEnd(7), 'ukuran', (b.N / b.n).toFixed(1), 'warna', (b.col / b.n).toFixed(1), 'kotak', (b.box / b.n).toFixed(1), 'peluang pemain tiruan', (b.rate / b.n).toFixed(2), 'puncak wadah', (b.peak / b.n).toFixed(1)); }
const q=[];console.log(`${to - from + 1} level, gagal ${bad}, unik ${seen.size}, cadangan ${safe}, rata2 ${(total / (to - from + 1)).toFixed(0)}ms, terlama ${slow.toFixed(0)}ms`);
process.exit(bad ? 1 : 0);
