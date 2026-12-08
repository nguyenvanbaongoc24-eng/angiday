import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('A1.3 Home screen (/)', () => {
  test('shows suggestion, reasons, ranking, shuffle, eat with toast, meal × weather × lunar, and empty state', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });

    // Current suggestion + 6 Vietnamese reasons + placeholder unverified location guard
    const suggestionCard = page.getByTestId('current-suggestion');
    await expect(suggestionCard).toBeVisible();
    await expect(page.getByTestId('placeholder-badge')).toContainText(
      'Quán mẫu xem thử',
    );
    await expect(page.getByTestId('location-unverified')).toContainText(
      'Chưa có bản đồ quán (dữ liệu mẫu)',
    );
    await expect(
      suggestionCard.getByRole('link', { name: /Google Maps/ }),
    ).toHaveCount(0);
    await expect(
      suggestionCard.getByRole('link', { name: /Apple Maps/ }),
    ).toHaveCount(0);
    const initialDish = (
      await suggestionCard.locator('h3').textContent()
    )?.trim();
    expect(initialDish).toBeTruthy();

    const reasons = page.getByRole('list', { name: 'Lý do gợi ý món ăn' });
    await expect(reasons.getByRole('listitem')).toHaveCount(6);

    // Shuffle changes to a different dish
    await page.getByRole('button', { name: 'Đổi món khác' }).first().click();
    const shuffledDish = (
      await suggestionCard.locator('h3').textContent()
    )?.trim();
    expect(shuffledDish).toBeTruthy();
    expect(shuffledDish).not.toBe(initialDish);

    // "Tôi chọn món này" shows toast and drops that dish as "Vừa chọn hôm nay"
    await page.getByRole('button', { name: 'Tôi chọn món này' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: `Đã ghi "${shuffledDish}"` }),
    ).toBeVisible();
    await expect(
      page.locator('li[data-candidate-status="dropped"]', {
        hasText: 'Vừa chọn hôm nay',
      }),
    ).toBeVisible();

    // Switch meal × weather × lunar: Tối + Nắng 35° + Mùng 1 drops Bún măng vịt
    await page.getByRole('button', { name: 'Tối', exact: true }).click();
    await page.getByRole('button', { name: 'Nắng 35°', exact: true }).click();
    await page.getByRole('button', { name: 'Mùng 1', exact: true }).click();
    await expect(
      page.locator('li[data-candidate-id="bunmangvit"]', {
        hasText: 'Mùng 1 âm: tránh thịt vịt, thịt chó',
      }),
    ).toBeVisible();

    // Trigger empty state via Bộ lọc tab (minRating -> 4.8★ excludes all dinner dishes)
    await page.getByRole('tab', { name: 'Bộ lọc' }).click();
    const ratingSlider = page.getByRole('slider');
    await ratingSlider.focus();
    await page.keyboard.press('End');
    await page.getByRole('tab', { name: 'Gợi ý' }).click();

    await expect(page.getByText('Không còn món phù hợp').first()).toBeVisible();
    await page.getByRole('button', { name: 'Đặt lại bộ lọc' }).click();
    await expect(suggestionCard).toBeVisible();
  });

  test('passes axe-core and zero horizontal overflow at 360/390/430px in dark & light, and centers <=430px column on wide screens', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });

    for (const width of [360, 390, 430]) {
      await page.setViewportSize({ width, height: 860 });
      await page.goto('/', { waitUntil: 'networkidle' });

      for (const theme of ['dark', 'light'] as const) {
        await page.evaluate((t) => {
          document.documentElement.setAttribute('data-theme', t);
        }, theme);

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflow, `overflow at ${width}px ${theme}`).toBe(false);

        const axe = await new AxeBuilder({ page }).analyze();
        const blocking = axe.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical',
        );
        expect(blocking, `axe violations at ${width}px ${theme}`).toEqual([]);
      }
    }

    // On wide screens, render a centered mobile-only column (max-width: 430px)
    await page.setViewportSize({ width: 1024, height: 860 });
    const shell = page.getByTestId('mobile-app-shell');
    await expect(shell).toBeVisible();
    const box = await shell.boundingBox();
    expect(box).toBeTruthy();
    expect(box!.width).toBeLessThanOrEqual(431);
    expect(box!.x).toBeGreaterThan(200);
  });
});
