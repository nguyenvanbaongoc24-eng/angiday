import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  REQUIRED_COLUMNS,
  haversineMeters,
  loadValidDishIds,
  validateRestaurantsCsv,
} from './data-check.mjs';
import { overpassElementsToCsv } from './osm-candidates.mjs';
import { buildCuratedSeed } from './restaurants-to-seed.mjs';

const ROOT = process.cwd();
const SEED_PATH = path.join(ROOT, 'data', 'dishes.seed.json');
const TEMPLATE_PATH = path.join(ROOT, 'data', 'restaurants.template.csv');
const VALID_DISHES = loadValidDishIds(SEED_PATH);
const FIXED_NOW = new Date('2026-12-03T00:00:00Z');
const HEADER = REQUIRED_COLUMNS.join(',');

describe('C3.3 restaurant data quality tooling', () => {
  it('validates data/restaurants.template.csv cleanly', () => {
    const csv = fs.readFileSync(TEMPLATE_PATH, 'utf8');
    const res = validateRestaurantsCsv(csv, VALID_DISHES, FIXED_NOW);
    expect(res.ok, res.errors.join('\n')).toBe(true);
    expect(res.records).toHaveLength(3);
  });

  it('catches out-of-bounds coords, insufficient decimals, invalid rating, stale verified_at, invalid dish_id, missing verified_by', () => {
    const badCsv = [
      HEADER,
      // Line 2: out of HCMC bbox, <5 decimals, rating 5.5, stale >90 days, bad dish_id, empty verified_by
      'bad-quan,Quán Lỗi,Quận 1,123 ABC,9.5000,106.700,5.5,Note,OSM,2026-01-01,,mon_khong_co,50000,false',
    ].join('\n');

    const res = validateRestaurantsCsv(badCsv, VALID_DISHES, FIXED_NOW);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes('Dòng 2') && e.includes('lat'))).toBe(true);
    expect(res.errors.some((e) => e.includes('Dòng 2') && e.includes('lng'))).toBe(true);
    expect(res.errors.some((e) => e.includes('Dòng 2') && e.includes('angiday_rating'))).toBe(true);
    expect(res.errors.some((e) => e.includes('Dòng 2') && e.includes('90 ngày'))).toBe(true);
    expect(res.errors.some((e) => e.includes('Dòng 2') && e.includes('mon_khong_co'))).toBe(true);
    expect(res.errors.some((e) => e.includes('Dòng 2') && e.includes('verified_by'))).toBe(true);
  });

  it('detects duplicate restaurants by same name+district or distance < 30m', () => {
    const dupCsv = [
      HEADER,
      'quan-a,Phở A,Quận 1,123 Đường A,10.77689,106.70091,4.5,Ngon,OSM,2026-12-01,ngoc,phobo,55000,false',
      // Line 3: different slug & far coords, same name + district
      'quan-a-2,Phở A,Quận 1,999 Đường B,10.78500,106.70500,4.4,Ngon,OSM,2026-12-01,ngoc,phobo,55000,false',
      // Line 4: different name, ~11m from line 2 (< 30m)
      'quan-b,Bún B,Quận 1,125 Đường A,10.77695,106.70092,4.3,Ổn,OSM,2026-12-01,ngoc,bunrieu,50000,false',
    ].join('\n');

    expect(haversineMeters(10.77689, 106.70091, 10.77695, 106.70092)).toBeLessThan(30);
    const res = validateRestaurantsCsv(dupCsv, VALID_DISHES, FIXED_NOW);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes('Dòng 3') && e.includes('Trùng quán'))).toBe(true);
    expect(res.errors.some((e) => e.includes('Dòng 4') && e.includes('< 30 m'))).toBe(true);
  });

  it('formats Overpass elements into candidate CSV with blank rating & verification columns', () => {
    const csv = overpassElementsToCsv([
      {
        type: 'node',
        id: 101,
        lat: 10.7768912,
        lon: 106.7009123,
        tags: {
          name: 'Phở Hòa',
          'addr:street': 'Pasteur',
          'addr:district': 'Quận 3',
        },
      },
    ]);
    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(2);
    // Rating, review_note, verified_at, verified_by, dish_ids, price_range are empty
    expect(lines[1]).toContain('10.77689,106.70091,,,OSM Overpass (node/101),,,,,false');
  });

  it('converts validated CSV to dishes.seed.json-compatible structure', () => {
    const baseSeed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
    const csv = fs.readFileSync(TEMPLATE_PATH, 'utf8');
    const out = buildCuratedSeed(baseSeed, csv, FIXED_NOW);

    expect(out.dishes).toHaveLength(baseSeed.dishes.length);
    const pho = out.dishes.find((d: { id: string }) => d.id === 'phobo');
    expect(pho.restaurant.lat).toBe(10.77689);
    expect(pho.restaurant.lng).toBe(106.70091);
    expect(pho.restaurants).toHaveLength(1);
  });
});
