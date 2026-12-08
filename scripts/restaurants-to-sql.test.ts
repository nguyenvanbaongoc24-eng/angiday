import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  generateDemoRestaurantsUpsertSql,
  generateDishesUpsertSql,
  generateRemovePlaceholdersSql,
  generateRestaurantsUpsertSql,
} from './restaurants-to-sql.mjs';

const SEED_PATH = path.resolve(process.cwd(), 'data/dishes.seed.json');
const TEMPLATE_PATH = path.resolve(
  process.cwd(),
  'data/restaurants.template.csv',
);

const validDishIds = new Set(
  (JSON.parse(fs.readFileSync(SEED_PATH, 'utf8')).dishes ?? []).map(
    (d: { id: string }) => d.id,
  ),
);

describe('T3 restaurants-to-sql idempotent upsert generator', () => {
  it('generates valid idempotent SQL from the 3-row template CSV (is_placeholder=true)', () => {
    const csv = fs.readFileSync(TEMPLATE_PATH, 'utf8');
    const sql = generateRestaurantsUpsertSql(
      csv,
      validDishIds,
      new Date('2026-12-05T00:00:00Z'),
    );

    expect(sql).toContain('begin;');
    expect(sql).toContain('commit;');
    expect(sql).toContain('on conflict (slug) do update set');
    expect(sql).toContain('insert into public.dish_restaurants (dish_id, restaurant_id)');
    expect(sql).toContain("'pho-le-nha-q1'");
    expect(sql).toContain('NULL, true)');
  });

  it('sets is_placeholder=false, verified_at, and safely escapes single quotes for real restaurants', () => {
    const header =
      'slug,name,district,address,lat,lng,angiday_rating,review_note,source_notes,verified_at,verified_by,dish_ids,price_range,is_placeholder';
    const row =
      "pho-ong-ba,Phở Ông's Bà,Quận 1,\"12 Lê Lợi, Q1\",10.77689,106.70090,4.6,\"Nước ngọt\",\"Khảo sát\",2026-12-04,ngoc,phobo;comtam,55k-75k,false";
    const sql = generateRestaurantsUpsertSql(
      `${header}\n${row}\n`,
      validDishIds,
      new Date('2026-12-05T00:00:00Z'),
    );

    expect(sql).toContain("'Phở Ông''s Bà'");
    expect(sql).toContain("'2026-12-04T00:00:00+07:00'::timestamptz, false)");
    expect(sql).toContain("('phobo'), ('comtam')");
  });

  it('refuses to generate SQL when CSV fails data:check validation', () => {
    const badCsv =
      'slug,name,district,address,lat,lng,angiday_rating,review_note,source_notes,verified_at,verified_by,dish_ids,price_range,is_placeholder\n' +
      'bad-dish,Quán X,Quận 1,123,10.77689,106.70090,4.5,OK,OSM,2026-12-04,ngoc,nonexistent-dish,50k,false\n';
    expect(() =>
      generateRestaurantsUpsertSql(
        badCsv,
        validDishIds,
        new Date('2026-12-05T00:00:00Z'),
      ),
    ).toThrow(/CSV không hợp lệ/);
  });

  it('generates safe idempotent SQL for --remove-placeholders (hides referenced, deletes unreferenced)', () => {
    const sql = generateRemovePlaceholdersSql();
    expect(sql).toContain('begin;');
    expect(sql).toContain('commit;');
    expect(sql).toContain('set is_hidden = true');
    expect(sql).toContain('where r.is_placeholder = true');
    expect(sql).toContain('public.suggestions');
    expect(sql).toContain('public.feedback');
    expect(sql).toContain('delete from public.restaurants r');

    const cliOut = execFileSync(
      process.execPath,
      [path.resolve(process.cwd(), 'scripts/restaurants-to-sql.mjs'), '--remove-placeholders', '--stdout'],
      { encoding: 'utf8' },
    );
    expect(cliOut).toBe(sql);
  });

  it('generates idempotent upsert SQL for all 21 dishes via --dishes', () => {
    const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
    const sql = generateDishesUpsertSql(seed);
    expect(sql).toContain('begin;');
    expect(sql).toContain('commit;');
    expect(sql).toContain('insert into public.dishes');
    expect(sql).toContain('on conflict (id) do update set');
    const insertMatches = sql.match(/insert into public\.dishes /g) ?? [];
    expect(insertMatches).toHaveLength(21);

    const cliOut = execFileSync(
      process.execPath,
      [path.resolve(process.cwd(), 'scripts/restaurants-to-sql.mjs'), '--dishes', '--stdout'],
      { encoding: 'utf8' },
    );
    expect(cliOut).toBe(sql);

    // K2: allows /dishes/... and Supabase Storage public bucket URLs, rejects random hotlinks
    const customSql = generateDishesUpsertSql({
      dishes: [
        { ...seed.dishes[0], image_url: '/dishes/phobo.webp' },
        {
          ...seed.dishes[1],
          image_url:
            'https://hdhvmnzrylorpetkxysa.supabase.co/storage/v1/object/public/dishes/chaosuon.webp',
        },
      ],
    });
    expect(customSql).toContain("'/dishes/phobo.webp'");
    expect(customSql).toContain(
      "'https://hdhvmnzrylorpetkxysa.supabase.co/storage/v1/object/public/dishes/chaosuon.webp'",
    );
    expect(() =>
      generateDishesUpsertSql({
        dishes: [{ ...seed.dishes[0], image_url: 'https://random-web.example/pho.jpg' }],
      }),
    ).toThrow(/không hotlink/i);
  });

  it('generates 21 placeholder demo restaurants + dish_restaurants via --demo-restaurants', () => {
    const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
    const sql = generateDemoRestaurantsUpsertSql(seed);
    expect(sql).toContain('begin;');
    expect(sql).toContain('commit;');
    expect(sql).toContain("'demo-phobo'");
    expect(sql).toContain('NULL, NULL, NULL, true, false)');
    expect(sql).toContain('is_placeholder = true,');
    expect(sql).toContain('insert into public.dish_restaurants (dish_id, restaurant_id)');
    const restaurantInserts = sql.match(/insert into public\.restaurants /g) ?? [];
    const linkInserts = sql.match(/insert into public\.dish_restaurants /g) ?? [];
    expect(restaurantInserts).toHaveLength(21);
    expect(linkInserts).toHaveLength(21);

    const cliOut = execFileSync(
      process.execPath,
      [path.resolve(process.cwd(), 'scripts/restaurants-to-sql.mjs'), '--demo-restaurants', '--stdout'],
      { encoding: 'utf8' },
    );
    expect(cliOut).toBe(sql);
  });
});
