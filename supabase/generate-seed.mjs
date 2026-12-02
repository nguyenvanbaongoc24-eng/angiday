import { readFile, writeFile } from 'node:fs/promises';
import { URL, fileURLToPath } from 'node:url';

const data = JSON.parse(await readFile(new URL('../data/dishes.seed.json', import.meta.url), 'utf8'));
const json = JSON.stringify(data).replaceAll("'", "''");
const sql = `-- Generated from data/dishes.seed.json by generate-seed.mjs. Restaurant locations are unknown.\n` +
  `do $seed$\ndeclare item jsonb; restaurant_uuid uuid;\nbegin\n` +
  `  for item in select * from jsonb_array_elements('${json}'::jsonb->'dishes') loop\n` +
  `    insert into public.dishes values (item->>'id', item->>'name', array(select jsonb_array_elements_text(item->'meals')), item->>'temp', (item->>'is_veg')::boolean, array(select jsonb_array_elements_text(item->'avoid_tags')), item->'illustration');\n` +
  `    insert into public.restaurants (name, area, rating, review_count, lat, lng) values (item->'restaurant'->>'name', item->'restaurant'->>'area', (item->'restaurant'->>'rating')::numeric, (item->'restaurant'->>'review_count')::integer, (item->'restaurant'->>'lat')::numeric, (item->'restaurant'->>'lng')::numeric) returning id into restaurant_uuid;\n` +
  `    insert into public.dish_restaurants values (item->>'id', restaurant_uuid);\n  end loop;\nend $seed$;\n`;
await writeFile(fileURLToPath(new URL('./seed.sql', import.meta.url)), sql);
