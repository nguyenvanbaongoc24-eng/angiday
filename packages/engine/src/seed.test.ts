import { describe, expect, it } from 'vitest';
import { suggestionSeed } from './seed';

describe('suggestion seed', () => {
  it('preserves the existing API hash and yields a deterministic unsigned value', () => {
    expect(suggestionSeed('user-a', '2026-12-03', 'trua')).toBe(2039747140);
    expect(suggestionSeed('user-a', '2026-12-03', 'trua')).toBe(suggestionSeed('user-a', '2026-12-03', 'trua'));
    expect(suggestionSeed('user-a', '2026-12-03', 'toi')).not.toBe(suggestionSeed('user-a', '2026-12-03', 'trua'));
  });
});
