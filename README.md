# world-explorer

A 3D map of the real Earth: satellite imagery, real terrain, 3D buildings, live day and night, search and distance measuring.

- `docs/index.html` is the website (street-level version, one self-contained file). GitHub Pages can serve it from `main`, folder `/docs`.
- `src/` holds the page and its code. `node build.mjs data` rebuilds `docs/index.html` and `dist/`.
- `dist/bundled/` (built, not committed) is the country-level version that uses only the tiles in `data/`.
- `tools/` holds the one-off Python scripts that made the terrain and imagery tiles in `data/`. They expect their inputs in the current folder.

## Data and credits

Imagery © Esri, Maxar, Earthstar Geographics (check Esri's terms before commercial use). Map data © OpenStreetMap contributors, via OpenMapTiles and OpenFreeMap. Terrain: Mapzen terrain tiles on AWS. Address search: Photon by Komoot. Bundled imagery: NASA Blue Marble and city lights. Borders and cities: Natural Earth. Map engine: MapLibre GL JS.
