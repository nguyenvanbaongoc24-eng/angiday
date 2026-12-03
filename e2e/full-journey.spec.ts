import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { setMockSupabaseSession } from './auth-helper';

const VIEWPORTS = [
  { name: '360', width: 360, height: 800 },
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 900 },
] as const;

const ROUTES = [
  '/',
  '/login',
  '/onboarding',
  '/settings',
  '/install',
  '/privacy',
  '/terms',
] as const;

test.describe('A3.1 Full user journey & accessibility verification', () => {
  test('onboarding -> home -> shuffle -> eat -> settings change -> re-suggest -> legal -> delete account', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 900 });

    // 1. Complete 4-step onboarding
    await page.goto('/onboarding', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Hải sản & cá' }).click();
    await page.getByRole('button', { name: 'Tiếp tục' }).click();

    await page.getByRole('button', { name: '15 phút', exact: true }).click();
    await page.getByRole('button', { name: 'Tiếp tục' }).click();

    await page.getByRole('checkbox').check();
    const workLabelInput = page.getByPlaceholder('Công ty');
    await workLabelInput.fill('Văn phòng Q1');
    const mealPicker = page.getByTestId('meal-anchor-picker');
    await mealPicker
      .getByRole('group', { name: 'Điểm neo cho Bữa sáng' })
      .getByRole('button', { name: /Nhà/ })
      .click();
    await mealPicker
      .getByRole('group', { name: 'Điểm neo cho Bữa trưa' })
      .getByRole('button', { name: /Văn phòng Q1/ })
      .click();
    await mealPicker
      .getByRole('group', { name: 'Điểm neo cho Bữa tối' })
      .getByRole('button', { name: /Nhà/ })
      .click();
    await page.getByRole('button', { name: 'Tiếp tục' }).click();

    await page
      .getByRole('button', { name: 'Theo tháng (30 ngày)', exact: true })
      .click();
    await page.getByRole('button', { name: 'Hoàn tất thiết lập' }).click();

    // 2. Home screen reflects remote onboarding settings & cleared legacy localStorage
    await page.waitForURL('**/');
    const legacyKey = await page.evaluate(() =>
      window.localStorage.getItem('angiday.user_settings.v1'),
    );
    expect(legacyKey).toBeNull();
    const suggestionCard = page.getByTestId('current-suggestion');
    await expect(suggestionCard).toBeVisible();
    await expect(suggestionCard).toContainText('Văn phòng Q1');
    await expect(
      page.locator('li[data-candidate-id="goicuon"]', {
        hasText: 'Kiêng: Hải sản & cá',
      }),
    ).toBeVisible();

    // 3. Shuffle -> dish changes
    const firstDish = (await suggestionCard.locator('h3').textContent())?.trim();
    await page.getByRole('button', { name: 'Đổi món khác' }).first().click();
    const secondDish = (
      await suggestionCard.locator('h3').textContent()
    )?.trim();
    expect(secondDish).toBeTruthy();
    expect(secondDish).not.toBe(firstDish);

    // 4. Eat -> toast & history drop
    await page.getByRole('button', { name: 'Tôi chọn món này' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: `Đã ghi "${secondDish}"` }),
    ).toBeVisible();
    await expect(
      page.locator('li[data-candidate-status="dropped"]', {
        hasText: 'Vừa chọn hôm nay',
      }),
    ).toBeVisible();

    // 5. Settings change -> re-suggest
    await page.getByRole('link', { name: 'Cài đặt' }).click();
    await page.waitForURL('**/settings');
    await page.getByRole('button', { name: 'Hải sản & cá' }).click();
    await page.getByRole('button', { name: 'Lưu cài đặt' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Đã lưu cài đặt cá nhân.' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Trang chủ' }).click();
    await page.waitForURL('**/');
    await expect(
      page.locator('li[data-candidate-id="goicuon"]'),
    ).not.toContainText('Kiêng: Hải sản & cá');

    // 6. Legal pages render TODO(legal) placeholders
    await page.goto('/privacy', { waitUntil: 'networkidle' });
    await expect(page.getByText(/TODO\(legal\)/).first()).toBeVisible();
    await page.getByRole('link', { name: 'Điều khoản sử dụng' }).click();
    await page.waitForURL('**/terms');
    await expect(page.getByText(/TODO\(legal\)/).first()).toBeVisible();

    // 7. Delete account flow calls DELETE /api/account and confirms deletion
    let deleteCalled = false;
    await page.route('**/api/account', async (route) => {
      if (route.request().method() === 'DELETE') {
        deleteCalled = true;
        await route.fulfill({ status: 200, body: JSON.stringify({ ok: true }) });
        return;
      }
      await route.continue();
    });

    await page.goto('/settings#delete-account', { waitUntil: 'networkidle' });
    await page.getByPlaceholder('Nhập XOA').fill('XOA');
    await page.getByRole('button', { name: 'Xóa vĩnh viễn tài khoản' }).click();
    await expect(page.getByTestId('delete-account-confirmed')).toBeVisible();
    expect(deleteCalled).toBe(true);
  });

  for (const vp of VIEWPORTS) {
    test(`viewport ${vp.name}px (dark & light) across all core routes has 0 overflow and 0 serious/critical axe violations`, async ({
      page,
      context,
    }) => {
      await setMockSupabaseSession(context);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: vp.width, height: vp.height });

      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => {
        consoleErrors.push(err.message);
      });

      for (const route of ROUTES) {
        await page.goto(route, { waitUntil: 'networkidle' });

        for (const theme of ['dark', 'light'] as const) {
          await page.evaluate((t) => {
            document.documentElement.setAttribute('data-theme', t);
          }, theme);

          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
          );
          expect(overflow, `overflow on ${route} at ${vp.name}px ${theme}`).toBe(
            false,
          );

          const axe = await new AxeBuilder({ page }).analyze();
          const blocking = axe.violations.filter(
            (v) => v.impact === 'serious' || v.impact === 'critical',
          );
          expect(
            blocking,
            `axe violations on ${route} at ${vp.name}px ${theme}`,
          ).toEqual([]);
        }
      }

      expect(consoleErrors, `console errors at ${vp.name}px`).toEqual([]);
    });
  }
});
