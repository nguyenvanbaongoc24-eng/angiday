/* global process, console, fetch, AbortSignal, setTimeout */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REQUIRED_COLUMNS } from './data-check.mjs';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const USER_AGENT =
  'AngidayDataCuration/1.0 (+https://github.com/nguyenvanbaongoc24-eng/angiday)';
const MIN_REQUEST_INTERVAL_MS = 1500;
let lastRequestAt = 0;

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function slugify(input) {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function buildOverpassQuery(south, west, north, east, limit = 50) {
  return `[out:json][timeout:25];
(
  node["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]["name"](${south},${west},${north},${east});
  way["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]["name"](${south},${west},${north},${east});
);
out center ${limit};`;
}

/**
 * Converts raw Overpass JSON elements into candidate CSV rows with
 * rating, review_note, verified_at, verified_by, dish_ids, price_range left BLANK
 * for human curation.
 */
export function overpassElementsToCsv(elements) {
  const lines = [REQUIRED_COLUMNS.join(',')];
  const usedSlugs = new Set();

  for (const el of elements ?? []) {
    const tags = el.tags ?? {};
    const name = typeof tags.name === 'string' ? tags.name.trim() : '';
    const lat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const lng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    if (!name || typeof lat !== 'number' || typeof lng !== 'number') continue;

    const district =
      tags['addr:district'] || tags['addr:suburb'] || tags['addr:city'] || '';
    const addressParts = [
      tags['addr:housenumber'],
      tags['addr:street'],
      tags['addr:suburb'],
      tags['addr:district'],
      tags['addr:city'] || 'TP.HCM',
    ].filter(Boolean);
    const address = addressParts.join(', ');

    let slug = slugify(`${name}-${district || el.id}`) || `osm-${el.id}`;
    if (usedSlugs.has(slug)) {
      slug = `${slug}-${el.id}`;
    }
    usedSlugs.add(slug);

    const row = [
      slug,
      name,
      district,
      address,
      lat.toFixed(5),
      lng.toFixed(5),
      '', // angiday_rating: intentionally blank for human curation
      '', // review_note: intentionally blank
      `OSM Overpass (${el.type}/${el.id})`,
      '', // verified_at: intentionally blank
      '', // verified_by: intentionally blank
      '', // dish_ids: intentionally blank
      '', // price_range: intentionally blank
      'false',
    ];
    lines.push(row.map(csvEscape).join(','));
  }

  return `${lines.join('\n')}\n`;
}

export async function fetchOsmCandidates(
  bbox,
  limit = 50,
  fetchImpl = fetch,
) {
  const [south, west, north, east] = bbox;
  const now = Date.now();
  const waitMs = MIN_REQUEST_INTERVAL_MS - (now - lastRequestAt);
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  lastRequestAt = Date.now();

  const query = buildOverpassQuery(south, west, north, east, limit);
  const res = await fetchImpl(OVERPASS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
    body: `data=${encodeURIComponent(query)}`,
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    throw new Error(`Overpass API trả về HTTP ${res.status}`);
  }

  const data = await res.json();
  return overpassElementsToCsv(data.elements ?? []);
}

async function runCli() {
  const args = Object.fromEntries(
    process.argv
      .slice(2)
      .filter((a) => a.startsWith('--'))
      .map((a) => {
        const [k, ...rest] = a.slice(2).split('=');
        return [k, rest.join('=')];
      }),
  );

  // Default bbox: central District 1, HCMC
  const bboxRaw = args.bbox || '10.768,106.690,10.785,106.708';
  const bbox = bboxRaw.split(',').map(Number);
  if (bbox.length !== 4 || bbox.some((n) => Number.isNaN(n))) {
    console.error(
      'Tham số --bbox phải có dạng south,west,north,east (ví dụ --bbox=10.768,106.690,10.785,106.708).',
    );
    process.exit(1);
  }

  const limit = Number(args.limit || 50);
  const outPath = path.resolve(
    process.cwd(),
    args.out || 'data/candidates.csv',
  );

  console.log(`Đang truy vấn Overpass API cho khung [${bbox.join(', ')}]…`);
  const csv = await fetchOsmCandidates(bbox, limit);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, csv, 'utf8');
  console.log(`Đã xuất ứng viên ra ${path.relative(process.cwd(), outPath)}.`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  runCli().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
