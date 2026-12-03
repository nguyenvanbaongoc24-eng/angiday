import { expect, it, vi } from 'vitest';
import { fetchAllPages } from './pagination';

it('reads all pages without silently dropping earlier history', async () => {
  const source = Array.from({ length: 1201 }, (_, i) => i);
  const page = vi.fn(async (from: number, to: number) => ({ data: source.slice(from, to + 1), error: null }));
  expect(await fetchAllPages(page)).toEqual(source);
  expect(page).toHaveBeenCalledTimes(2);
});
it('fails rather than returning an incomplete result when a page fails', async () => {
  await expect(fetchAllPages(async () => ({ data: null, error: new Error('failure') }))).rejects.toThrow();
});
