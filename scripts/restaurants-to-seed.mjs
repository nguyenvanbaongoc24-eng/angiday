/* global process, console */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateRestaurantsCsv } from './data-check.mjs';

/**
 * Converts validated curated restaurant records into a structure compatible
 * with `data/dishes.seed.json` (preserving `avoid` and dish metadata, while
 * attaching curated restaurants + verified coordinates per dish).
 */
export function buildCuratedSeed(baseSeed, csvContent, now = new Date()) {
  const validDishIds = new Set((baseSeed.dishes ?? []).map((d) => d.id));
  const check = validateRestaurantsCsv(csvContent, validDishIds, now);
  if (!check.ok) {
    throw new Error(`CSV không hợp lệ:\n- ${check.errors.join('\n- ')}`);
  }

  const restaurantsByDish = new Map();
  for (const record of check.records) {
    for (const dishId of record.dish_ids) {
      const list = restaurantsByDish.get(dishId) ?? [];
      list.push({
        slug: record.slug,
        name: record.name,
        area: record.district,
        address: record.address,
        lat: record.lat,
        lng: record.lng,
        rating: record.angiday_rating,
        review_count: null,
        review_note: record.review_note,
        source_notes: record.source_notes,
        verified_at: record.verified_at,
        verified_by: record.verified_by,
        price_range: record.price_range,
        is_placeholder: record.is_placeholder,
      });
      restaurantsByDish.set(dishId, list);
    }
  }

  const dishes = (baseSeed.dishes ?? []).map((dish) => {
    const curated = restaurantsByDish.get(dish.id);
    if (!curated || curated.length === 0) {
      return dish;
    }
    const primary = curated[0];
    return {
      ...dish,
      restaurant: {
        ...dish.restaurant,
        name: primary.name,
        area: primary.area,
        address: primary.address,
        lat: primary.lat,
        lng: primary.lng,
        rating: primary.rating,
        verified_at: primary.verified_at,
        verified_by: primary.verified_by,
        is_placeholder: primary.is_placeholder,
      },
      restaurants: curated,
    };
  });

  return {
    avoid: baseSeed.avoid,
    dishes,
    curated_restaurants: check.records,
  };
}

function runCli() {
  const root = process.cwd();
  const args = Object.fromEntries(
    process.argv
      .slice(2)
      .filter((a) => a.startsWith('--'))
      .map((a) => {
        const [k, ...rest] = a.slice(2).split('=');
        return [k, rest.join('=')];
      }),
  );

  const inPath = path.resolve(root, args.in || 'data/restaurants.csv');
  const outPath = path.resolve(root, args.out || 'data/curated.seed.json');
  const baseSeedPath = path.join(root, 'data', 'dishes.seed.json');

  if (!fs.existsSync(inPath)) {
    console.error(`Không tìm thấy file đầu vào: ${path.relative(root, inPath)}`);
    process.exit(1);
  }

  const baseSeed = JSON.parse(fs.readFileSync(baseSeedPath, 'utf8'));
  const csvContent = fs.readFileSync(inPath, 'utf8');
  const output = buildCuratedSeed(baseSeed, csvContent);

  fs.writeFileSync(outPath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  console.log(
    `Đã chuyển đổi ${output.curated_restaurants.length} quán sang ${path.relative(root, outPath)}.`,
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  runCli();
}
