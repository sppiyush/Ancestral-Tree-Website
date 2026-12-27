// Builds the district picker's map from geoBoundaries India ADM2 (2021), Open Database License 1.0.
// Run: node scripts/build-district-map.mjs
import { writeFileSync } from 'node:fs';

const META = 'https://www.geoboundaries.org/api/current/gbOpen/IND/ADM2/';
const OUT = new URL('../frontend/src/app/features/trees/district-map.json', import.meta.url);
const WIDTH = 1000;
const RENAMED = {
  'Kaimur (Bhabua)': 'kaimur',
  'Purba Champaran': 'east-champaran',
  'Pashchim Champaran': 'west-champaran',
};
const SLUGS = `araria arwal aurangabad banka begusarai bhagalpur bhojpur buxar darbhanga east-champaran gaya
gopalganj jamui jehanabad kaimur katihar khagaria kishanganj lakhisarai madhepura madhubani munger muzaffarpur
nalanda nawada patna purnia rohtas saharsa samastipur saran sheikhpura sheohar sitamarhi siwan supaul vaishali
west-champaran`.split(/\s+/);

const meta = await (await fetch(META)).json();
if (!meta.boundaryLicense.includes('Open Database License')) throw new Error(`Licence changed: ${meta.boundaryLicense}`);
const { features } = await (await fetch(meta.simplifiedGeometryGeoJSON)).json();

const ringsOf = ({ type, coordinates }) => (type === 'Polygon' ? [coordinates] : coordinates).flat();
// The data does not name states, and other states have districts with the same name (Aurangabad).
const inBihar = (rings) => rings.flat().every(([x, y]) => x > 83 && x < 88.6 && y > 24 && y < 27.8);

const districts = new Map();
for (const { properties, geometry } of features) {
  const name = properties.shapeName.trim();
  const slug = RENAMED[name] ?? name.toLowerCase();
  const rings = ringsOf(geometry);
  if (!SLUGS.includes(slug) || !inBihar(rings)) continue;
  if (districts.has(slug)) throw new Error(`Two shapes for ${slug}`);
  districts.set(slug, rings);
}
const missing = SLUGS.filter((slug) => !districts.has(slug));
if (missing.length) throw new Error(`Missing: ${missing}`);

const points = [...districts.values()].flat(2);
const west = Math.min(...points.map((p) => p[0]));
const east = Math.max(...points.map((p) => p[0]));
const south = Math.min(...points.map((p) => p[1]));
const north = Math.max(...points.map((p) => p[1]));
const squeeze = Math.cos((((north + south) / 2) * Math.PI) / 180);
const scale = WIDTH / ((east - west) * squeeze);
const project = ([x, y]) => [Math.round((x - west) * squeeze * scale), Math.round((north - y) * scale)];

/** Rounding to a grid shortens borders while neighbours still share the same points. */
function path(rings) {
  return rings
    .map((ring) => ring.map(project).filter((p, i, all) => i === 0 || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]))
    .filter((ring) => ring.length > 3)
    .map((ring) => 'M' + ring.slice(0, -1).map((p) => p.join(' ')).join('L') + 'Z')
    .join('');
}

const result = {
  source: 'geoBoundaries India ADM2 (2021), Open Database License 1.0',
  width: WIDTH,
  height: Math.ceil((north - south) * scale),
  paths: Object.fromEntries(SLUGS.map((slug) => [slug, path(districts.get(slug))])),
};
writeFileSync(OUT, JSON.stringify(result, null, 1) + '\n');
console.log(`${districts.size} districts, ${JSON.stringify(result).length} bytes, ${result.width} x ${result.height}`);
