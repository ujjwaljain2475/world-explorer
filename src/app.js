/* World explorer. Two data modes, set by <html data-source>:
   "live"    streams satellite imagery, terrain and OpenStreetMap buildings for the whole planet
   "bundled" uses only the files published beside this page */
{
const LIVE = document.documentElement.dataset.source === 'live';
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rad = Math.PI / 180;
const FONT = ['Overpass Semibold,Overpass,Arial'];
const here = f => new URL(f, document.baseURI).href;
const fail = m => { $('boot').classList.remove('done'); $('bootmsg').textContent = m; };

/* ---------- places ---------- name, longitude, latitude, zoom, tilt, bearing */
const PLACES = LIVE ? [
  ['Mount Everest', 86.9250, 27.9700, 12.3, 74, 20], ['Manhattan', -74.0120, 40.7080, 15.1, 68, 28],
  ['Grand Canyon', -112.1130, 36.0850, 12.8, 72, 330], ['Mumbai', 72.8230, 18.9330, 14.6, 62, 20],
  ['Paris', 2.2945, 48.8584, 15.6, 62, 130], ['Matterhorn', 7.6586, 45.9900, 12.9, 74, 190],
  ['Dubai', 55.2744, 25.1972, 15.1, 64, 300], ['Mount Fuji', 138.7300, 35.3300, 11.6, 72, 5],
  ['Rio de Janeiro', -43.1800, -22.9500, 13.3, 70, 250], ['Tokyo', 139.7450, 35.6586, 15.2, 62, 40],
  ['Yosemite', -119.5800, 37.7350, 13.0, 74, 75], ['Taj Mahal', 78.0421, 27.1720, 16.2, 58, 0],
] : [
  ['Himalaya', 85.8, 27.3, 6.7, 66, 15], ['Alps', 9.2, 45.4, 6.7, 62, 350], ['Andes', -71.2, -33.4, 6.5, 64, 60],
  ['Hindu Kush', 71.8, 34.6, 6.7, 64, 20], ['Iceland', -18.6, 63.6, 6.2, 56, 350],
  ['Caucasus', 43.6, 42.0, 6.6, 64, 10], ['Rift Valley', 36.6, -2.6, 6.4, 60, 10], ['Japan', 138.2, 34.6, 6.3, 60, 340],
  ['New Zealand', 169.6, -44.8, 6.4, 62, 40], ['Rocky Mountains', -106.2, 38.6, 6.3, 62, 300], ['Tibet', 88, 31, 5.2, 50, 0],
];
const PEAKS = [['Mount Everest', 86.925, 27.988, 8849], ['K2', 76.513, 35.881, 8611], ['Kilimanjaro', 37.355, -3.067, 5895], ['Mont Blanc', 6.865, 45.833, 4806],
  ['Matterhorn', 7.658, 45.976, 4478], ['Mount Fuji', 138.727, 35.361, 3776], ['Aconcagua', -70.011, -32.653, 6961], ['Denali', -151.007, 63.069, 6190],
  ['Mount Elbrus', 42.445, 43.353, 5642], ['Kangchenjunga', 88.147, 27.703, 8586], ['Nanga Parbat', 74.589, 35.237, 8126], ['Mauna Kea', -155.468, 19.821, 4207],
  ['Mount Etna', 14.995, 37.751, 3403], ['Mount Ararat', 44.3, 39.702, 5137], ['Aoraki / Mount Cook', 170.142, -43.595, 3724], ['Vinson Massif', -85.617, -78.525, 4892]];

/* ---------- sun ---------- */
const state = { shift: 0, night: true, exag: LIVE ? 1 : 1.5 };
const when = () => new Date(Date.now() + state.shift * 6e4);
function subsolar(d) { // where the sun is straight overhead
  const n = d / 864e5 + 2440587.5 - 2451545, g = (357.529 + 0.98560028 * n) * rad;
  const L = (280.459 + 0.98564736 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = 23.439 * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * n) * 15 * rad;
  return { lng: ((((ra - gmst) / rad) % 360) + 540) % 360 - 180, lat: dec / rad };
}
const sunHeight = (lng, lat, s) => Math.asin(Math.sin(lat * rad) * Math.sin(s.lat * rad) + Math.cos(lat * rad) * Math.cos(s.lat * rad) * Math.cos((lng - s.lng) * rad)) / rad;

/* ---------- pixels ---------- */
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const EXACT = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
const honest = (() => { // some privacy browsers add noise to canvas reads, which would put spikes in the terrain
  const x = canvas(8, 8).getContext('2d', { willReadFrequently: true }), d = x.createImageData(8, 8);
  for (let i = 0; i < 256; i++) d.data[i] = i % 4 === 3 ? 255 : (i * 37) % 256;
  x.putImageData(d, 0, 0);
  return x.getImageData(0, 0, 8, 8).data.every((v, i) => v === d.data[i]);
})();
const cache = new Map();
function file(name) { // small most-recently-used cache of decoded pictures
  let p = cache.get(name);
  if (p) cache.delete(name);
  else {
    p = fetch(here(name)).then(r => { if (!r.ok) throw Error(name + ' ' + r.status); return r.blob(); }).then(b => createImageBitmap(b, EXACT));
    p.catch(() => cache.delete(name));
  }
  cache.set(name, p);
  if (cache.size > 8) cache.delete(cache.keys().next().value);
  return p;
}
let level;
const flat = () => { // sea level everywhere
  if (!level) { level = new ImageData(512, 512); for (let i = 0; i < level.data.length; i += 4) { level.data[i] = 128; level.data[i + 3] = 255; } }
  return level;
};
const nums = url => url.split('://')[1].split('?')[0].split('/').map(Number);

let index; // which bundled files exist
/* Files: level 0 is one 1024px picture of the world; level f is a grid of 2048px pictures, 2^(f-1) across. A 512px map tile at zoom z comes from level z-1. */
async function piece(kind, z, x, y) {
  const f = Math.max(0, z - 1), size = f ? 2048 : 1024, s = z ? 512 : 1024, name = `${f}-${x * s / size | 0}-${y * s / size | 0}`;
  if (!index[kind].has(name)) { if (kind === 'dem') return flat(); throw Error('no tile'); }
  const img = await file(`${kind}/${name}.webp`), sx = x * s % size, sy = y * s % size;
  if (kind !== 'dem') return createImageBitmap(img, sx, sy, s, s, { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high' });
  const c = canvas(512, 512).getContext('2d', { willReadFrequently: true }); c.imageSmoothingEnabled = false; c.drawImage(img, sx, sy, s, s, 0, 0, 512, 512);
  return c.getImageData(0, 0, 512, 512);
}
const heights = new Map(); // the terrain and shading layers ask for the same tiles
async function demTile(z, x, y) {
  const k = `${z}/${x}/${y}`; let p = heights.get(k); if (p) { heights.delete(k); heights.set(k, p); }
  if (!p) { p = piece('dem', z, x, y); heights.set(k, p); p.catch(() => heights.delete(k)); if (heights.size > 36) heights.delete(heights.keys().next().value); }
  return createImageBitmap(await p, EXACT);
}
/* the elevation data includes the sea floor; lift it to sea level, except in these inland basins */
const BASINS = [[35.2, 30.6, 35.8, 33], [46, 36, 55, 48], [-117.3, 35.5, -116.2, 37], [88, 42, 90.5, 43.5], [-116.6, 32.6, -115, 33.9], [39.8, 12, 42, 15], [25.5, 28.4, 29.5, 30.6], [136, -30, 138.5, -27.5], [3.3, 51, 7.3, 53.6]];
const lngOf = (x, z) => x / 2 ** z * 360 - 180, latOf = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / rad;
async function liveDem(z, x, y, signal) {
  const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, { signal });
  if (!r.ok) throw Error('terrain ' + r.status);
  const img = await createImageBitmap(await r.blob(), EXACT), w = lngOf(x, z), e = lngOf(x + 1, z), n = latOf(y, z), s = latOf(y + 1, z);
  if (!honest || (z > 4 && BASINS.some(b => w < b[2] && e > b[0] && s < b[3] && n > b[1]))) return img;
  const c = canvas(256, 256).getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0);
  const d = c.getImageData(0, 0, 256, 256), p = d.data; let sea = false;
  for (let i = 0; i < p.length; i += 4) if (p[i] < 128) { p[i] = 128; p[i + 1] = p[i + 2] = 0; sea = true; }
  return sea ? createImageBitmap(d, EXACT) : img;
}

async function groundAt(lng, lat) { // metres, read from the finest elevation data, whatever the camera shows
  if (!honest || Math.abs(lat) > 85) return null;
  const at = z => { const n = 2 ** z, x = (lng + 180) / 360 * n, y = (1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2 * n; return [Math.min(n - 1, x | 0), Math.min(n - 1, y | 0), x % 1, y % 1]; };
  let img, x, y, fx, fy;
  if (LIVE) { [x, y, fx, fy] = at(13); img = await liveDem(13, x, y); }
  else { const f = index.demMax; [x, y, fx, fy] = at(f - 1); const k = `${f}-${x}-${y}`; if (!index.dem.has(k)) return 0; img = await file(`dem/${k}.webp`); }
  const c = canvas(1, 1).getContext('2d'); c.drawImage(img, fx * img.width | 0, fy * img.height | 0, 1, 1, 0, 0, 1, 1);
  const p = c.getImageData(0, 0, 1, 1).data; return p[0] * 256 + p[1] + p[2] / 256 - 32768;
}

let lights; // city lights, one byte per pixel, 4096 x 2048
async function loadLights() {
  const img = await createImageBitmap(await (await fetch(window.NIGHT_LIGHTS || here('night.webp'))).blob());
  const x = canvas(4096, 2048).getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 4096, 2048);
  const p = x.getImageData(0, 0, 4096, 2048).data; lights = new Uint8Array(4096 * 2048);
  for (let i = 0; i < lights.length; i++) lights[i] = p[i * 4];
}
function nightTile(z, x, y) { // shade by the sun's height, then add the lights
  const S = 256, o = new ImageData(S, S), d = o.data, s = subsolar(when()), sd = Math.sin(s.lat * rad), cd = Math.cos(s.lat * rad);
  const cosH = Float32Array.from({ length: S }, (_, i) => Math.cos((lngOf(x + (i + .5) / S, z) - s.lng) * rad));
  const col = Int32Array.from({ length: S }, (_, i) => (x + (i + .5) / S) / 2 ** z * 4096 | 0);
  for (let j = 0, i = 0; j < S; j++) {
    const lat = latOf(y + (j + .5) / S, z), a = Math.sin(lat * rad) * sd, b = Math.cos(lat * rad) * cd, row = Math.min(2047, (90 - lat) / 180 * 2048 | 0) * 4096;
    for (let k = 0; k < S; k++, i += 4) {
      let t = (.05 - (a + b * cosH[k])) / .26; // from 3 degrees above the horizon to 12 below
      if (t <= 0) continue; t = t >= 1 ? 1 : t * t * (3 - 2 * t);
      const l = lights ? lights[row + col[k]] / 255 * t : 0;
      d[i] = 4 + 251 * l; d[i + 1] = 9 + 199 * l; d[i + 2] = 22 + 118 * l; d[i + 3] = 255 * Math.min(1, t * .9 + l * .5);
    }
  }
  return createImageBitmap(o);
}

/* ---------- map ---------- */
function style(data) {
  const pt = (c, p) => ({ type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: c } }), fc = features => ({ type: 'FeatureCollection', features });
  const dem = { type: 'raster-dem', encoding: 'terrarium', tiles: ['world-dem://{z}/{x}/{y}'], tileSize: LIVE ? 256 : 512, maxzoom: LIVE ? 14 : index.demMax + 1 };
  const halo = { 'text-color': '#fff', 'text-halo-color': 'rgba(6,14,20,.82)', 'text-halo-width': 1.5, 'text-halo-blur': .4 };
  const word = (id, more) => ({ id, type: 'symbol', ...more, layout: { 'text-font': FONT, 'text-max-width': 8, ...more.layout }, paint: { ...halo, ...more.paint } });
  const omt = (id, layer, more) => ({ id, source: 'osm', 'source-layer': layer, ...more });
  const NAME = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
  const dot = ['step', ['zoom'], ['case', ['==', ['get', 'cap'], 1], ['image', 'cap'], ['image', 'dot']], 9, ['image', 'none']];
  return {
    version: 8, projection: { type: 'globe' },
    sources: {
      sat: LIVE ? { type: 'raster', tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19 }
        : { type: 'raster', tiles: ['world-img://{z}/{x}/{y}'], tileSize: 512, maxzoom: index.imgMax + 1 },
      dem, shade: { ...dem },
      night: { type: 'raster', tiles: ['world-night://{z}/{x}/{y}?t=0'], tileSize: 256, maxzoom: 4 },
      borders: { type: 'geojson', data: data.borders.lines },
      countries: { type: 'geojson', data: fc(data.borders.countries.map(c => pt([c[1], c[2]], { name: c[0], rank: c[3], min: c[4] }))) },
      cities: { type: 'geojson', data: fc(data.cities.map(c => pt([c.lng, c.lat], { name: c.name, pop: c.pop, cap: c.cap, min: c.min }))) },
      peaks: { type: 'geojson', data: fc(PEAKS.map(p => pt([p[1], p[2]], { name: p[0], ele: p[3] }))) },
      ruler: { type: 'geojson', data: fc([]) },
      ...LIVE && { osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    },
    sky: { 'sky-color': '#3f7fc4', 'horizon-color': '#cfe2ee', 'fog-color': '#c9d9e2', 'sky-horizon-blend': .8, 'horizon-fog-blend': .7, 'fog-ground-blend': .82, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 4, .8, 7, .35, 9, 0] },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': '#0a1c3a' } },
      { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 200 } },
      { id: 'shade', type: 'hillshade', source: 'shade', paint: { 'hillshade-method': 'standard', 'hillshade-illumination-direction': 315, 'hillshade-shadow-color': '#0a1420', 'hillshade-highlight-color': 'rgba(255,248,232,.55)', 'hillshade-accent-color': '#101a22',
        'hillshade-exaggeration': LIVE ? ['interpolate', ['linear'], ['zoom'], 2, .3, 8, .25, 12, 0] : ['interpolate', ['linear'], ['zoom'], 1, .28, 7, .5] } },
      { id: 'night', type: 'raster', source: 'night', paint: { 'raster-fade-duration': 0, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 4, 1, 6.5, 0] } },
      ...LIVE ? [
        omt('roads', 'transportation', { type: 'line', minzoom: 9, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]], layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': ['match', ['get', 'class'], ['motorway', 'trunk'], '#ffd98a', '#fff'], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 9, .2, 14, .34],
            'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 9, ['match', ['get', 'class'], ['motorway', 'trunk'], 1, .3], 18, ['match', ['get', 'class'], ['motorway', 'trunk'], 16, 'primary', 13, 'secondary', 11, 7]] } })] : [],
      { id: 'borders', type: 'line', source: 'borders', filter: ['==', ['get', 'd'], 0], paint: { 'line-color': '#fff', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, .3, 5, .6], 'line-width': ['interpolate', ['linear'], ['zoom'], 1, .6, 7, 1.6] } },
      { id: 'borders2', type: 'line', source: 'borders', filter: ['==', ['get', 'd'], 1], paint: { 'line-color': '#fff', 'line-opacity': .5, 'line-width': 1, 'line-dasharray': [3, 3] } },
      ...LIVE ? [word('n-road', omt('n-road', 'transportation_name', { minzoom: 15.3, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'path']]], layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-size': 12.5 } })),
        omt('buildings', 'building', { type: 'fill-extrusion', minzoom: 13, filter: ['!=', ['get', 'hide_3d'], true], paint: {
        'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, '#d9d2c6', 40, '#cfcfcb', 120, '#b9c4cc', 300, '#a3b6c4'],
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, ['coalesce', ['get', 'render_height'], 6]],
        'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, ['coalesce', ['get', 'render_min_height'], 0]], 'fill-extrusion-vertical-gradient': true } })] : [],
      { id: 'ruler', type: 'line', source: 'ruler', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ff5a3c', 'line-width': 3.5 } },
      { id: 'rulerdots', type: 'circle', source: 'ruler', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-color': '#d0341c', 'circle-stroke-width': 3 } },
      ...LIVE ? [
        word('n-peak', omt('n-peak', 'mountain_peak', { minzoom: 9, filter: ['all', ['has', 'name'], ['!', ['in', ['coalesce', ['get', 'name:en'], ['get', 'name']], ['literal', PEAKS.map(p => p[0])]]], ['>', ['coalesce', ['get', 'ele'], 0], 250]], layout: { 'text-field': ['concat', '▲\n', NAME, '\n', ['number-format', ['get', 'ele'], { 'max-fraction-digits': 0 }], ' m'], 'text-size': 13, 'text-padding': 8, 'text-anchor': 'bottom', 'symbol-sort-key': ['-', 0, ['get', 'ele']] } })),
        word('n-poi', omt('n-poi', 'poi', { minzoom: 15.5, filter: ['<=', ['coalesce', ['get', 'rank'], 99], 12], layout: { 'text-field': NAME, 'text-size': 12.5 }, paint: { 'text-color': '#ffe9b8' } })),
        word('n-place', omt('n-place', 'place', { minzoom: 8, filter: ['in', ['get', 'class'], ['literal', ['town', 'village', 'suburb', 'quarter', 'neighbourhood', 'city']]], layout: { 'text-field': NAME, 'text-size': ['match', ['get', 'class'], 'city', 19, 'town', 16, 13.5], 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] } })),
      ] : [],
      word('n-top', { source: 'peaks', minzoom: LIVE ? 7 : 4.5, layout: { 'text-field': ['concat', '▲\n', ['get', 'name'], '\n', ['number-format', ['get', 'ele'], {}], ' m'], 'text-size': 14, 'text-anchor': 'bottom' } }),
      word('n-city', { source: 'cities', minzoom: 2, ...LIVE && { maxzoom: 8 }, filter: ['<=', ['get', 'min'], ['+', ['zoom'], 1]],
        layout: { 'icon-image': dot, 'icon-size': .5, 'text-field': ['get', 'name'], 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': .55, 'text-justify': 'auto', 'text-size': ['interpolate', ['linear'], ['get', 'pop'], 0, 12.5, 3000, 15, 20000, 17], 'symbol-sort-key': ['-', 0, ['get', 'pop']] } }),
      word('n-country', { source: 'countries', maxzoom: 7, filter: ['<=', ['get', 'min'], ['+', ['zoom'], 1.6]], layout: { 'text-field': ['get', 'name'], 'text-size': ['interpolate', ['linear'], ['get', 'rank'], 2, 19, 6, 13], 'symbol-sort-key': ['get', 'rank'] }, paint: { 'text-color': '#fff3d6' } }),
    ],
  };
}
const GROUPS = { lLabels: ['n-city', 'n-country', 'n-top', 'n-peak', 'n-place', 'n-poi', 'n-road'], lBorders: ['borders', 'borders2'], lBuildings: ['buildings'], lRoads: ['roads', 'n-road'], lNight: ['night'] };

function firstView() { // the viewer's side of the planet, turned toward daylight if it is night there
  const mine = -new Date().getTimezoneOffset() / 4, s = subsolar(new Date()).lng, d = ((s - mine + 540) % 360) - 180;
  return mine + Math.sign(d) * Math.min(55, Math.max(0, Math.abs(d) - 70));
}
async function start(saved) {
  if (!window.maplibregl) return fail('The map engine did not load. Check your connection and reload the page.');
  let data;
  try {
    const get = async f => { const r = await fetch(here(f)); if (!r.ok) throw Error(f); return r.json(); };
    const [cities, borders, idx] = window.WORLD_DATA ? [window.WORLD_DATA.cities, window.WORLD_DATA.borders] : await Promise.all([get('cities.json'), get('borders.json'), LIVE ? 0 : get('index.json')]);
    data = { borders, countries: cities.countries, cities: cities.cities.map(c => ({ name: c[0], country: cities.countries[c[1]], lng: c[2], lat: c[3], pop: c[4], cap: c[5] ? 1 : 0, min: c[6], plain: (c[7] || c[0]).toLowerCase() })) };
    if (idx) index = { ...idx, img: new Set(idx.img), dem: new Set(idx.dem) };
  } catch (e) { return fail('Some map files did not load. Reload the page to try again.'); }
  loadLights().then(() => redrawNight()).catch(() => {});
  await Promise.race([document.fonts.load('600 16px Overpass').catch(() => {}), new Promise(r => setTimeout(r, 1500))]);

  const wrap = fn => async (req, ctl) => ({ data: await fn(...nums(req.url), ctl.signal) });
  maplibregl.addProtocol('world-img', wrap((z, x, y) => piece('img', z, x, y)));
  maplibregl.addProtocol('world-dem', wrap(LIVE ? liveDem : demTile));
  maplibregl.addProtocol('world-night', wrap(nightTile));

  const small = innerWidth < 620, home = { center: [firstView(), 18], zoom: Math.max(.8, Math.log2(Math.min(innerWidth - 24, innerHeight - 170) / 130)), pitch: 0, bearing: 0 };
  let map;
  try {
    map = new maplibregl.Map({ container: 'map', style: style(data), ...home, ...saved.view, minZoom: .6, maxZoom: LIVE ? 19.5 : index.imgMax + 2.9, maxPitch: 80, attributionControl: false, hash: LIVE, dragRotate: true, canvasContextAttributes: { antialias: true }, fadeDuration: 150 });
  } catch (e) { return fail('This browser could not start 3D graphics (WebGL). Try another browser, or turn on hardware acceleration.'); }
  window.world = map;
  map.on('styleimagemissing', e => {
    const c = canvas(24, 24).getContext('2d', { willReadFrequently: true });
    if (e.id !== 'none') { c.fillStyle = e.id === 'cap' ? '#d0341c' : '#fff'; c.strokeStyle = e.id === 'cap' ? '#fff' : '#0d1b22'; c.lineWidth = 4; c.beginPath(); c.arc(12, 12, e.id === 'cap' ? 9 : 7, 0, 7); c.stroke(); c.fill(); }
    if (!map.hasImage(e.id)) map.addImage(e.id, c.getImageData(0, 0, 24, 24));
  });
  const lost = new Set();
  map.on('error', e => { if (e.sourceId && !lost.has(e.sourceId)) { lost.add(e.sourceId); console.warn('Source problem:', e.sourceId, e.error?.message); credit(); } });
  map.once('load', () => { map.setTerrain({ source: 'dem', exaggeration: state.exag }); light(); $('boot').classList.add('done'); });
  setTimeout(() => $('boot').classList.add('done'), 9000);
  window.claude?.hot?.snapshot?.(() => ({ view: { center: map.getCenter().toArray(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() } }));

  /* light: from space the sun lights the air; near the ground it lights the buildings */
  let lit = '';
  function light() {
    const z = map.getZoom(), near = z > 11, s = subsolar(when()), c = map.getCenter(), day = state.night ? Math.min(1, Math.max(0, (z - 4) / 2.5)) : 1; // night fades out as you descend
    const key = near ? 'near' : `${day.toFixed(2)},${s.lng.toFixed(1)}` + (day ? `,${c.lng.toFixed(0)},${c.lat.toFixed(0)}` : '');
    if (key === lit) return; lit = key;
    if (near) return map.setLight({ anchor: 'map', position: [1.3, 210, 40], color: '#fff8ec', intensity: .42 });
    const vec = p => [Math.cos(p.lat * rad) * Math.sin(p.lng * rad), Math.sin(p.lat * rad), Math.cos(p.lat * rad) * Math.cos(p.lng * rad)], a = vec(s), b = vec(c);
    const v = a.map((n, i) => -(n * (1 - day) + b[i] * day)), len = Math.hypot(...v) || 1; // the engine wants the direction the light travels
    map.setLight({ anchor: 'map', position: [1.5, (Math.atan2(v[1], v[0]) / rad - 90 + 720) % 360, Math.acos(v[2] / len) / rad], color: '#fff', intensity: .3 });
  }
  let nightWait;
  redrawNight = () => { if (nightWait) return; nightWait = setTimeout(() => { nightWait = 0; if (map.getSource('night')) { map.getSource('night').setTiles([`world-night://{z}/{x}/{y}?t=${+when()}`]); light(); } }, 60); };
  setInterval(() => { if (state.night && !document.hidden) { redrawNight(); clock(); } }, 12e4);

  /* stars turn with the globe */
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const stars = Array.from({ length: 1400 }, () => { const z = rnd() * 2 - 1, a = rnd() * 6.283, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a), rnd() ** 5]; });
  function sky() {
    const c = $('stars'), show = map.getZoom() < 6; c.style.visibility = show ? '' : 'hidden'; if (!show) return;
    const q = Math.min(2, devicePixelRatio || 1), w = innerWidth * q | 0, h = innerHeight * q | 0; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext('2d'), { lng, lat } = map.getCenter(), ca = Math.cos(lng * rad), sa = Math.sin(lng * rad), cb = Math.cos(lat * rad), sb = Math.sin(lat * rad), f = Math.hypot(w, h) * .62;
    x.clearRect(0, 0, w, h); x.fillStyle = '#fff';
    for (const [X, Y, Z, m] of stars) {
      const x1 = X * ca - Z * sa, z1 = X * sa + Z * ca, y1 = Y * cb - z1 * sb, z2 = Y * sb + z1 * cb; if (z2 < .15) continue;
      const r = (.5 + m * 1.3) * q; x.globalAlpha = .3 + .7 * m; x.beginPath(); x.arc(w / 2 + x1 / z2 * f, h / 2 - y1 / z2 * f, r, 0, 7); x.fill();
    }
  }

  /* readout */
  const num = n => Math.round(n).toLocaleString('en'), dist = m => m < 1000 ? num(m) + ' m' : m < 1e5 ? (m / 1000).toFixed(1) + ' km' : num(m / 1000) + ' km';
  const coord = (lng, lat, n = 4) => `${Math.abs(lat).toFixed(n)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lng).toFixed(n)}° ${lng < 0 ? 'W' : 'E'}`;
  function read() {
    const c = map.getCenter().wrap(), up = map.transform.cameraToCenterDistance * 40075016 * Math.cos(c.lat * rad) / (512 * 2 ** map.getZoom()) * Math.cos(map.getPitch() * rad);
    $('pos').textContent = `${coord(c.lng, c.lat)}, seen from ${dist(up)} up`;
    $('needle').style.transform = `rotate(${-map.getBearing()}deg)`; $('bTilt').setAttribute('aria-pressed', map.getPitch() > 20);
  }
  function credit() {
    const off = [lost.has('sat') && 'satellite imagery', lost.has('osm') && 'buildings and roads', lost.has('dem') && 'terrain'].filter(Boolean);
    $('credit').textContent = (off.length ? `Some ${off.join(', ')} did not load. ` : '') + (LIVE ? 'Imagery © Esri, Maxar, Earthstar Geographics | Map data © OpenStreetMap contributors, OpenMapTiles, OpenFreeMap | Terrain: Mapzen on AWS' : 'Imagery: NASA Blue Marble and city lights | Terrain: Mapzen on AWS (SRTM, GMTED2010, ETOPO1) | Borders and cities: Natural Earth');
  }
  let due; const tick = () => { due ||= requestAnimationFrame(() => { due = 0; read(); sky(); light(); }); };
  map.on('move', tick); map.on('resize', tick); tick(); credit();

  const footSize = new ResizeObserver(() => document.documentElement.style.setProperty('--foot', $('foot').offsetHeight + 'px')); footSize.observe($('foot'));

  /* movement */
  let spin = !calm && !saved.view && !location.hash, orbit = false, last = 0; const began = performance.now();
  const halt = () => { spin = false; if (orbit) { orbit = false; $('bOrbit').setAttribute('aria-pressed', false); } };
  function frame(t) {
    const dt = Math.min(50, t - last); last = t;
    if (spin && t - began > 9e4) spin = false;
    if (spin && !map.isMoving()) { const c = map.getCenter(); map.jumpTo({ center: [c.lng - dt * .0022, c.lat] }); }
    if (orbit && !map.isEasing()) map.setBearing(map.getBearing() + dt * .006);
    if (spin || orbit) requestAnimationFrame(frame);
  }
  if (spin) requestAnimationFrame(frame);
  for (const e of ['mousedown', 'touchstart', 'wheel', 'keydown']) map.getCanvasContainer().addEventListener(e, halt, { passive: true });
  const room = n => ({ top: 0, left: 0, right: 0, bottom: n }); // keeps the pin clear of the card on phones
  function go({ keep = 0, ...o }) { halt(); map.stop(); map.flyTo({ speed: 1.1, curve: 1.5, maxDuration: 9000, padding: room(small ? keep : 0), ...o }); }
  $('places').innerHTML = PLACES.map((p, i) => `<button type="button" data-i="${i}">${p[0]}</button>`).join('');
  const mark = b => { for (const e of $('places').children) e.classList.toggle('on', e === b); };
  $('places').onclick = e => { const b = e.target.closest('button'); if (!b) return; const p = PLACES[b.dataset.i]; mark(b); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); go({ center: [p[1], p[2]], zoom: p[3], pitch: p[4], bearing: p[5] }); };
  map.on('dragstart', () => mark());
  $('bIn').onclick = () => { halt(); map.zoomIn(); }; $('bOut').onclick = () => { halt(); map.zoomOut(); };
  $('bNorth').onclick = () => { halt(); map.easeTo({ bearing: 0 }); };
  $('bTilt').onclick = () => { halt(); const up = map.getPitch() > 20; map.easeTo({ pitch: up ? 0 : 65, ...!up && map.getZoom() < 5 && { zoom: 5.5 }, duration: 1200 }); };
  $('bOrbit').onclick = () => { const on = !orbit; halt(); if (on) { orbit = true; $('bOrbit').setAttribute('aria-pressed', true); if (map.getPitch() < 40 && map.getZoom() > 4) map.easeTo({ pitch: 60, duration: 1200 }); last = performance.now(); requestAnimationFrame(frame); } };
  if (LIVE && navigator.geolocation) { $('bHere').hidden = false; $('bHere').onclick = () => navigator.geolocation.getCurrentPosition(p => { const c = [p.coords.longitude, p.coords.latitude]; go({ center: c, zoom: 15.5, pitch: 55 }); about(c, 'You are here'); }, () => note('Location is off', 'Allow location for this page in your browser, then try again.')); }

  /* layers */
  const text = () => { $('exagOut').textContent = state.exag === 1 ? 'True scale' : `${state.exag.toFixed(1)}× real`; };
  function clock() { const d = when(); $('timeOut').textContent = d.toLocaleString('en', { weekday: 'short', hour: '2-digit', minute: '2-digit' }); $('now').hidden = !state.shift; }
  const has = id => map.getLayer(id);
  function layers() {
    const vis = {}; for (const [id, ls] of Object.entries(GROUPS)) for (const l of ls) vis[l] = (vis[l] ?? true) && $(id).checked;
    for (const l in vis) if (has(l)) map.setLayoutProperty(l, 'visibility', vis[l] ? 'visible' : 'none');
    state.night = $('lNight').checked; $('rowTime').hidden = !state.night; lit = ''; light();
  }
  for (const id of Object.keys(GROUPS)) $(id).onchange = layers;
  $('rowBuildings').hidden = $('rowRoads').hidden = !LIVE;
  $('time').oninput = e => { state.shift = +e.target.value; clock(); redrawNight(); };
  $('now').onclick = () => { $('time').value = state.shift = 0; clock(); redrawNight(); };
  $('exag').oninput = e => { state.exag = +e.target.value; text(); map.setTerrain({ source: 'dem', exaggeration: state.exag }); };
  const panel = open => { $('panel').hidden = !open; $('bLayers').setAttribute('aria-expanded', open); if (open && small) $('card').hidden = true; };
  $('bLayers').onclick = () => panel($('panel').hidden); $('exag').value = state.exag; clock(); text();

  /* card: what is here, and measuring */
  const pin = new maplibregl.Marker({ color: '#d0341c' });
  const near = (a, b) => { const h = Math.sin((b[1] - a[1]) * rad / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin((b[0] - a[0]) * rad / 2) ** 2; return 12742017.6 * Math.asin(Math.min(1, Math.sqrt(h))); };
  const X = '<button class="x" type="button" data-do="close" aria-label="Close"><svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m3 3 10 10M13 3 3 13"/></svg></button>';
  let spot = null;
  function card(title, html) { const c = $('card'); c.innerHTML = `<div class="top"><h2></h2>${X}</div>${html}`; c.querySelector('h2').textContent = title; c.hidden = false; if (small) panel(false); }
  function note(title, msg) { card(title, '<p></p>'); $('card').querySelector('p').textContent = msg; }
  function about(c, name) {
    spot = c; pin.setLngLat(c).addTo(map);
    let best, d = Infinity; for (const p of data.cities) { if (Math.abs(p.lat - c[1]) * 111e3 > d) continue; const m = near(c, [p.lng, p.lat]); if (m < d) { d = m; best = p; } }
    const s = subsolar(when()), h = sunHeight(c[0], c[1], s), far = d > 25e4;
    card(name || (d < 12e3 ? best.name : far ? 'Remote spot' : 'Near ' + best.name), '<dl></dl><div class="acts"><button class="text" type="button" data-do="fly">Fly closer</button><button class="text" type="button" data-do="copy">Copy coordinates</button></div>');
    const rows = [['Nearest city', `${best.name}, ${best.country}`], ...d > 1500 ? [['Distance to it', dist(d)]] : [], ['Ground height', 'Reading…'], ['Sun now', h > 0 ? `Up, ${Math.round(h)}° high` : h > -12 ? 'Twilight' : 'Night'], ['Position', coord(c[0], c[1], 3)]];
    $('card').querySelector('dl').append(...rows.flatMap(r => ['dt', 'dd'].map((t, i) => Object.assign(document.createElement(t), { textContent: r[i] }))));
    const cell = $('card').querySelectorAll('dd')[d > 1500 ? 2 : 1];
    groundAt(...c).then(e => { cell.textContent = e == null ? 'Not available' : Math.abs(e) < 1.5 ? 'Sea level' : `About ${num(e)} m`; }, () => { cell.textContent = 'Not available'; });
  }
  let ruler = null;
  function arc(a, b) { // great circle
    const v = p => [Math.cos(p[1] * rad) * Math.cos(p[0] * rad), Math.cos(p[1] * rad) * Math.sin(p[0] * rad), Math.sin(p[1] * rad)], A = v(a), B = v(b), w = near(a, b) / 6371008.8, n = Math.max(2, Math.ceil(w * 60)), out = [];
    if (w < 1e-7) return [a, b];
    for (let i = 0, prev = a[0]; i <= n; i++) { const s = Math.sin((1 - i / n) * w) / Math.sin(w), t = Math.sin(i / n * w) / Math.sin(w), q = A.map((m, k) => m * s + B[k] * t); let l = Math.atan2(q[1], q[0]) / rad; while (l - prev > 180) l -= 360; while (l - prev < -180) l += 360; prev = l; out.push([l, Math.atan2(q[2], Math.hypot(q[0], q[1])) / rad]); }
    return out;
  }
  function measure() {
    const p = ruler || [], line = p.slice(1).flatMap((b, i) => arc(p[i], b)); let sum = 0; p.slice(1).forEach((b, i) => sum += near(p[i], b));
    map.getSource('ruler').setData({ type: 'FeatureCollection', features: [...line.length ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } }] : [], ...p.map(c => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } }))] });
    $('bMeasure').setAttribute('aria-pressed', !!ruler); map.getCanvas().style.cursor = ruler ? 'crosshair' : '';
    if (ruler) card('Measure distance', p.length < 2 ? `<p>${p.length ? 'Now tap the second point.' : 'Tap the first point on the map.'}</p>` : `<p class="big">${dist(sum)}</p><p>Straight over the surface, ${p.length} points. Tap to add more.</p><div class="acts"><button class="text" type="button" data-do="undo">Undo last point</button><button class="text" type="button" data-do="clear">Start again</button></div>`);
  }
  const shut = () => { $('card').hidden = true; pin.remove(); spot = null; if (ruler) { ruler = null; measure(); } if (map.getPadding().bottom) map.easeTo({ padding: room(0) }); };
  $('bMeasure').onclick = () => { halt(); if (ruler) return shut(); pin.remove(); ruler = []; measure(); };
  $('card').onclick = async e => {
    const b = e.target.closest('[data-do]'); if (!b) return; const w = b.dataset.do;
    if (w === 'close') shut();
    if (w === 'undo') { ruler.pop(); measure(); }
    if (w === 'clear') { ruler = []; measure(); }
    if (w === 'fly') go({ center: spot, zoom: Math.min(map.getMaxZoom(), Math.max(map.getZoom() + 2.5, LIVE ? 13 : 6.5)), pitch: 62, keep: 300 });
    if (w === 'copy') { const t = `${spot[1].toFixed(5)}, ${spot[0].toFixed(5)}`; try { await navigator.clipboard.writeText(t); b.textContent = 'Copied'; } catch { b.textContent = t; } }
  };
  map.on('click', e => { const c = e.lngLat.wrap().toArray(); if (ruler) { ruler.push(c); measure(); } else about(c); });

  /* search */
  const q = $('q'), hits = $('hits'); let found = [], at = -1, wait, ask = 0, eager = false;
  const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const book = [...PEAKS.map(p => ({ name: p[0], sub: 'Mountain', c: [p[1], p[2]], z: LIVE ? 12.3 : 6.8, pitch: 70, w: 3000 })), ...data.borders.countries.map(c => ({ name: c[0], sub: 'Country', c: [c[1], c[2]], z: c[3] < 3 ? 4 : 5.2, pitch: 0, w: 9e4 - c[3] })), ...data.cities.map(p => ({ name: p.name, sub: p.country, c: [p.lng, p.lat], z: LIVE ? 13.6 : 6.6, pitch: 50, w: p.pop, k: fold(p.plain) }))];
  for (const b of book) b.k ||= fold(b.name);
  function local(t) {
    const m = t.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m && Math.abs(m[1]) <= 85 && Math.abs(m[2]) <= 180) return [{ name: `${m[1]}, ${m[2]}`, sub: 'Coordinates', c: [+m[2], +m[1]], z: LIVE ? 13 : 6.5, pitch: 50 }];
    const k = fold(t); return book.filter(b => b.k.startsWith(k) || b.k.includes(' ' + k)).sort((a, b) => (b.k === k) - (a.k === k) || b.k.startsWith(k) - a.k.startsWith(k) || b.w - a.w).slice(0, 7);
  }
  function list(noteText) {
    hits.replaceChildren(...found.map((h, i) => { const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.append(Object.assign(document.createElement('span'), { textContent: h.name }), Object.assign(s, { textContent: h.sub })); b.onclick = () => pick(h); li.className = i === at ? 'on' : ''; li.append(b); return li; }));
    if (noteText) hits.append(Object.assign(document.createElement('li'), { className: 'note', textContent: noteText }));
    hits.hidden = !hits.children.length; q.setAttribute('aria-expanded', !hits.hidden);
  }
  function pick(h) { q.value = h.name; hits.hidden = true; q.setAttribute('aria-expanded', false); q.blur(); mark(); if (ruler) shut(); go({ center: h.c, zoom: h.z, pitch: h.pitch, bearing: 0, keep: h.sub === 'Country' ? 0 : 300 }); if (h.sub !== 'Country') about(h.c, h.name); }
  async function online(t, mine) { // street addresses and small places, live version only
    try {
      const r = await fetch('https://photon.komoot.io/api/?limit=6&lang=en&q=' + encodeURIComponent(t)); if (!r.ok) throw 0; const j = await r.json(); if (mine !== ask) return;
      for (const f of j.features || []) { const p = f.properties, name = p.name || [p.street, p.housenumber].filter(Boolean).join(' '); if (!name || found.some(h => fold(h.name) === fold(name) && near(h.c, f.geometry.coordinates) < 3e4)) continue; found.push({ name, sub: [...new Set([p.city, p.state, p.country])].filter(v => v && v !== name).join(', '), c: f.geometry.coordinates, z: { country: 4.5, state: 6, city: 12.5, district: 13.5 }[p.type] || 16.3, pitch: 55 }); }
      found = found.slice(0, 10); list(found.length ? '' : 'No place with that name.'); if (eager && found[0]) pick(found[0]);
    } catch { if (mine === ask && !found.length) list('No match in the built-in list, and address search could not be reached.'); }
  }
  q.oninput = () => {
    const t = q.value; $('clear').hidden = !t; at = -1; eager = false; clearTimeout(wait); const mine = ++ask;
    if (!t.trim()) { found = []; return list(); }
    found = local(t); const more = LIVE && t.trim().length > 2 && !(found[0]?.sub === 'Coordinates');
    list(found.length ? '' : more ? 'Searching…' : 'No city, country or major peak with that name.');
    if (more) wait = setTimeout(() => online(t.trim(), mine), 400);
  };
  q.onfocus = () => { if (q.value && found.length) list(); };
  q.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (found.length) { at = (at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length; list(); } }
    if (e.key === 'Escape') { hits.hidden = true; q.blur(); }
  };
  $('search').onsubmit = e => { e.preventDefault(); const h = found[Math.max(0, at)]; if (h) pick(h); else eager = true; };
  $('clear').onclick = () => { q.value = ''; q.oninput(); q.focus(); };
  map.on('mousedown', () => { hits.hidden = true; });
  addEventListener('keydown', e => { if (e.key === 'Escape' && document.activeElement !== q) { panel(false); shut(); } if (e.key === '/' && document.activeElement !== q) { e.preventDefault(); q.focus(); } });
}
let redrawNight = () => {};
const hot = window.claude?.hot;
hot?.ready ? hot.ready(d => start(d || {})) : start(hot?.data ?? {});
}
