import { describe, expect, it } from 'vitest';
import { getDishEmoji, sanitizeDishImageUrl } from './dish-visual';

describe('DishVisual helpers (K2)', () => {
  it('accepts local /dishes/ paths and free Supabase Storage public bucket URLs only', () => {
    expect(sanitizeDishImageUrl('/dishes/phobo.webp')).toBe('/dishes/phobo.webp');
    expect(sanitizeDishImageUrl('/dishes/v1/bun-bo-hue.jpg')).toBe(
      '/dishes/v1/bun-bo-hue.jpg',
    );
    expect(
      sanitizeDishImageUrl(
        'https://hdhvmnzrylorpetkxysa.supabase.co/storage/v1/object/public/dishes/phobo.webp',
      ),
    ).toBe(
      'https://hdhvmnzrylorpetkxysa.supabase.co/storage/v1/object/public/dishes/phobo.webp',
    );
  });

  it('rejects arbitrary external hotlinks, encoded traversal, double slashes, dot segments, and query strings', () => {
    expect(sanitizeDishImageUrl(null)).toBeNull();
    expect(sanitizeDishImageUrl(undefined)).toBeNull();
    expect(sanitizeDishImageUrl('   ')).toBeNull();
    expect(sanitizeDishImageUrl('https://random-site.example/pho.jpg')).toBeNull();
    expect(
      sanitizeDishImageUrl(
        'http://hdhvmnzrylorpetkxysa.supabase.co/storage/v1/object/public/dishes/a.jpg',
      ),
    ).toBeNull();
    expect(sanitizeDishImageUrl('//evil.example/pho.jpg')).toBeNull();
    expect(sanitizeDishImageUrl('/dishes/../icons/icon-192.png')).toBeNull();
    expect(sanitizeDishImageUrl('/dishes//phobo.webp')).toBeNull();
    expect(sanitizeDishImageUrl('/dishes/./phobo.webp')).toBeNull();
    expect(sanitizeDishImageUrl('/dishes/sub/')).toBeNull();
    expect(sanitizeDishImageUrl('/dishes/phobo.webp?v=1')).toBeNull();
    expect(
      sanitizeDishImageUrl(
        'https://hdhvmnzrylorpetkxysa.supabase.co/storage/v1/object/public/dishes/%2e%2e/private/a.jpg',
      ),
    ).toBeNull();
    expect(
      sanitizeDishImageUrl(
        'https://hdhvmnzrylorpetkxysa.supabase.co/storage/v1/object/public/dishes/%ZZ.jpg',
      ),
    ).toBeNull();
    expect(
      sanitizeDishImageUrl(
        'https://hdhvmnzrylorpetkxysa.supabase.co/storage/v1/object/public/only-bucket',
      ),
    ).toBeNull();
    expect(
      sanitizeDishImageUrl(
        'https://---.supabase.co/storage/v1/object/public/dishes/a.jpg',
      ),
    ).toBeNull();
    expect(sanitizeDishImageUrl('/icons/icon-192.png')).toBeNull();
    expect(sanitizeDishImageUrl('javascript:alert(1)')).toBeNull();
  });

  it('picks readable dish emojis for placeholder fallback', () => {
    expect(getDishEmoji('phobo', 'bowl', false)).toBe('🍜');
    expect(getDishEmoji('phobonam', 'bowl', false)).toBe('🍜');
    expect(getDishEmoji('comtam', 'plate', false)).toBe('🍛');
    expect(getDishEmoji('launam', 'bowl', true)).toBe('🥗');
    expect(getDishEmoji('banhmi', 'plate', false)).toBe('🥖');
  });
});
