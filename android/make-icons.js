// Membuat ikon aplikasi dari satu gambar: node android/make-icons.js (perlu Playwright)
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const res = path.join(__dirname, 'app/src/main/res');
// [warna isi, path, warna garis, tebal garis] pada bidang 108 x 108; bagian penting di dalam lingkaran tengah 66
const E = (cx, cy, rx, ry = rx) => `M${cx - rx},${cy}a${rx},${ry} 0 1,0 ${2 * rx},0a${rx},${ry} 0 1,0 ${-2 * rx},0Z`;
const back = [['#7CC74A', 'M0,0H108V108H0Z'], ['#97DB62', 'M0,30Q54,6 108,34V52Q54,26 0,50Z'], ['#3F8B2C', 'M0,75Q28,69 54,74T108,73V108H0Z'], ['#9C5D34', 'M0,79Q28,73 54,78T108,77V108H0Z'], ['#7A4427', 'M0,92Q30,86 60,91T108,89V108H0Z']];
const feelers = 'M45,56C42,48 37,46 31,47M63,56C66,48 71,46 77,47', head = 'M30,79C30,63 40,54 54,54C68,54 78,63 78,79Z';
const blockAt = (x, y, base, dark) => [[dark, `M${x + 3},${y}h13a3,3 0 0,1 3,3v13a3,3 0 0,1 -3,3h-13a3,3 0 0,1 -3,-3v-13a3,3 0 0,1 3,-3Z`], [base, `M${x + 3},${y}h13a3,3 0 0,1 3,3v10a3,3 0 0,1 -3,3h-13a3,3 0 0,1 -3,-3v-10a3,3 0 0,1 3,-3Z`], ['#66FFFFFF', `M${x + 5},${y + 3}h9a1.4,1.4 0 0,1 0,2.8h-9a1.4,1.4 0 0,1 0,-2.8Z`]];
const front = [...blockAt(34, 34, '#FFD23A', '#C98F06'), ...blockAt(55, 34, '#2F63E3', '#183A9C'), [null, feelers, '#A81D2B', 4], ['#E63B3F', head], ['#A81D2B', 'M30,79C30,77 30.3,75 30.8,73H77.200C77.7,75 78,77 78,79Z'], ['#FFFFFF', E(45.5, 66, 6.2)], ['#FFFFFF', E(62.5, 66, 6.2)], ['#17151D', E(47, 66.8, 3.1)], ['#17151D', E(61, 66.8, 3.1)]];
const mono = [['#FFFFFF', 'M37,34h13a3,3 0 0,1 3,3v13h-19v-13a3,3 0 0,1 3,-3Z'], ['#FFFFFF', 'M58,34h13a3,3 0 0,1 3,3v13h-19v-13a3,3 0 0,1 3,-3Z'], [null, feelers, '#FFFFFF', 4], ['#FFFFFF', head + E(45.5, 66, 5) + E(62.5, 66, 5), null, 0, true]];
const xml = list => `<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android"\n    android:width="108dp"\n    android:height="108dp"\n    android:viewportWidth="108"\n    android:viewportHeight="108">\n${list.map(([f, d, s, w, eo]) => `    <path${f ? ` android:fillColor="${f}"` : ''}${s ? ` android:strokeColor="${s}" android:strokeWidth="${w}" android:strokeLineCap="round"` : ''}${eo ? ' android:fillType="evenOdd"' : ''} android:pathData="${d}" />`).join('\n')}\n</vector>\n`;
const css = f => !f ? 'none' : f.length === 9 ? '#' + f.slice(3) + f.slice(1, 3) : f;
const svg = (list, box) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="100%" height="100%" style="display:block">${list.map(([f, d, s, w]) => `<path d="${d}" fill="${css(f)}"${s ? ` stroke="${s}" stroke-width="${w}" stroke-linecap="round"` : ''}/>`).join('')}</svg>`;
fs.writeFileSync(`${res}/drawable/ic_background.xml`, xml(back)); fs.writeFileSync(`${res}/drawable/ic_foreground.xml`, xml(front)); fs.writeFileSync(`${res}/drawable/ic_monochrome.xml`, xml(mono));
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const png = async (size, file, radius) => { fs.mkdirSync(path.dirname(file), { recursive: true }); await p.setViewportSize({ width: size, height: size }); await p.setContent(`<body style="margin:0;background:none"><div style="width:${size}px;height:${size}px;overflow:hidden;border-radius:${radius}">${svg([...back, ...front], '18 18 72 72')}</div>`); await p.screenshot({ path: file, omitBackground: true }); };
  for (const [d, s] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) await png(s, `${res}/mipmap-${d}/ic_launcher.png`, '22%');
  await png(512, path.join(__dirname, 'play-store-icon.png'), '0'); await b.close();
})();
