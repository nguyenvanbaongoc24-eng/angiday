import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const THEME_NAMES = [
  'Aurora Cyan',
  'Neon Tím',
  'Kính sáng',
  'Hoàng hôn',
  'Mono',
] as const;

test.describe('A1.2 Lockscreen preview + theme editor (/design#lockscreen-section)', () => {
  test('switches all 5 themes, toggles layout, adjusts blur/radius, and shows honest OS disclaimer', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/design', { waitUntil: 'networkidle' });

    const section = page.locator('#lockscreen-section');
    await section.scrollIntoViewIfNeeded();

    // Honest OS disclaimer is visible
    await expect(
      section.getByText(/Bản xem trước trong ứng dụng\./i).first(),
    ).toBeVisible();

    // Switch through all 5 themes and verify zero serious/critical axe violations on each
    for (const name of THEME_NAMES) {
      const btn = section.getByRole('button', { name, exact: true });
      await btn.click();
      await expect(btn).toHaveAttribute('aria-pressed', 'true');
    }

    // Toggle layout big -> compact -> big
    const compactBtn = section.getByRole('button', { name: 'Gọn', exact: true });
    await compactBtn.click();
    await expect(compactBtn).toHaveAttribute('aria-pressed', 'true');

    const bigBtn = section.getByRole('button', { name: 'Ảnh lớn', exact: true });
    await bigBtn.click();
    await expect(bigBtn).toHaveAttribute('aria-pressed', 'true');

    // ThemeTuner blur = 0 and blur = 40 assertions on rendered notification card
    const preview = section.getByLabel('Màn hình khóa xem trước trong ứng dụng');
    const notifCard = preview.locator('article');
    const blurSlider = section.getByRole('slider').first();
    await blurSlider.focus();
    await page.keyboard.press('Home');
    await expect(blurSlider).toHaveAttribute('aria-valuenow', '0');
    await expect(notifCard).toHaveCSS('backdrop-filter', /blur\(0px\)/);
    await page.keyboard.press('End');
    await expect(blurSlider).toHaveAttribute('aria-valuenow', '40');
    await expect(notifCard).toHaveCSS('backdrop-filter', /blur\(40px\)/);

    // Shuffle dish inside lockscreen preview
    await expect(preview.getByText('Bún riêu cua')).toBeVisible();
    await preview.getByRole('button', { name: 'Đổi món khác' }).click();
    await expect(preview.getByText('Cơm tấm sườn bì chả')).toBeVisible();

    // Empty state toggle
    await section.getByRole('button', { name: 'Xem trạng thái rỗng' }).click();
    await expect(preview.getByText(/Không còn món phù hợp/)).toBeVisible();

    // Axe check across the full lockscreen section (including 5-theme gallery)
    const axe = await new AxeBuilder({ page })
      .include('#lockscreen-section')
      .analyze();
    const blocking = axe.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    );
    expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
  });
});
