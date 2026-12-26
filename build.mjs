// node build.mjs <data dir>  ->  dist/bundled/ (page + data files)  and  dist/world-explorer.html (one live file)
import fs from 'node:fs'; import path from 'node:path';
const data = process.argv[2] || 'data', out = 'dist/bundled';
const html = fs.readFileSync('src/index.html', 'utf8'), js = fs.readFileSync('src/app.js', 'utf8');
fs.mkdirSync(out, { recursive: true });
for (const d of ['img', 'dem']) { fs.rmSync(`${out}/${d}`, { recursive: true, force: true }); fs.cpSync(`${data}/${d}`, `${out}/${d}`, { recursive: true }); }
for (const f of ['cities.json', 'borders.json', 'night.webp']) fs.copyFileSync(`${data}/${f}`, `${out}/${f}`);
const names = d => fs.readdirSync(`${data}/${d}`).map(f => path.parse(f).name).sort(), top = a => Math.max(...a.map(n => +n.split('-')[0]));
const img = names('img'), dem = names('dem'), imgMax = top(img), demMax = top(dem);
fs.writeFileSync(`${out}/index.json`, JSON.stringify({ imgMax, demMax, img, dem }));
fs.writeFileSync(`${out}/index.html`, html); fs.writeFileSync(`${out}/app.js`, js);
const safe = s => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const inline = `<script>window.WORLD_DATA={cities:${safe(fs.readFileSync(`${data}/cities.json`, 'utf8'))},borders:${safe(fs.readFileSync(`${data}/borders.json`, 'utf8'))}};window.NIGHT_LIGHTS="data:image/webp;base64,${fs.readFileSync(`${data}/night.webp`).toString('base64')}"</script>\n<script>\n${safe(js)}</script>`;
fs.writeFileSync('dist/world-explorer.html', html.replace('data-source="bundled"', 'data-source="live"').replace('<script src="app.js"></script>', () => inline));
fs.mkdirSync('docs', { recursive: true }); fs.copyFileSync('dist/world-explorer.html', 'docs/index.html'); // the website
console.log('bundled', img.length, 'imagery +', dem.length, 'terrain files; live file', (fs.statSync('dist/world-explorer.html').size / 1e6).toFixed(2), 'MB');
