import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { setMockSupabaseSession } from './auth-helper';

const VIEWPORTS = [
  { name: '360', width: 360, height: 800 },
  { name: '390', width: 390, height: 844 },
  { name: '430', width: 430, height: 932 },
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
  test('onboarding -> home (real API) -> shuffle -> eat -> feedback -> settings change -> legal -> delete account', async ({
    page,
    context,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-07T05:00:00Z')); // 12:00 VN -> trua (Văn phòng Q1)
    await setMockSupabaseSession(context);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });

    await page.route('https://nominatim.openstreetmap.org/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            place_id: 101,
            display_name: 'Phường Bến Nghé, Quận 1, Thành phố Hồ Chí Minh',
            lat: '10.7769',
            lon: '106.7009',
          },
        ]),
      });
    });

    // 1. Complete 4-step onboarding including rounded coordinates for anchors
    await page.goto('/onboarding', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Hải sản & cá' }).click();
    await page.getByRole('button', { name: 'Tiếp tục' }).click();

    await page.getByRole('button', { name: '15 phút', exact: true }).click();
    await page.getByRole('button', { name: 'Tiếp tục' }).click();

    await page.getByRole('checkbox').check();
    const addressInputs = page.getByPlaceholder(
      'Ví dụ: 123 Nguyễn Huệ, Quận 1, TP.HCM',
    );
    await addressInputs.nth(0).fill('Bến Nghé, Quận 1');
    await page.getByRole('button', { name: 'Tìm địa chỉ cho Điểm neo: Nhà' }).click();
    await page
      .getByRole('list', { name: 'Kết quả địa chỉ cho Điểm neo: Nhà' })
      .getByRole('button')
      .first()
      .click();

    const workLabelInput = page.getByPlaceholder('Công ty');
    await workLabelInput.fill('Văn phòng Q1');
    await addressInputs.nth(1).fill('Nguyễn Huệ, Quận 1');
    await page
      .getByRole('button', { name: 'Tìm địa chỉ cho Điểm neo: Công ty' })
      .click();
    await page
      .getByRole('list', { name: 'Kết quả địa chỉ cho Điểm neo: Công ty' })
      .getByRole('button')
      .first()
      .click();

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

    // 2. Home screen loads real suggestion via GET /api/suggestion & clears legacy localStorage
    await page.waitForURL('**/');
    const legacyKey = await page.evaluate(() =>
      window.localStorage.getItem('angiday.user_settings.v1'),
    );
    expect(legacyKey).toBeNull();
    const suggestionCard = page.getByTestId('current-suggestion');
    await expect(suggestionCard).toBeVisible();
    await expect(suggestionCard).toContainText('Văn phòng Q1');
    await expect(page.getByTestId('demo-mode-banner')).toHaveCount(0);

    // 3. Shuffle -> calls real POST /api/suggestion/shuffle and changes dish
    const firstDish = (await suggestionCard.locator('h3').textContent())?.trim();
    const shuffleResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/suggestion/shuffle') &&
        res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Đổi món khác' }).first().click();
    const shuffleResponse = await shuffleResponsePromise;
    expect(shuffleResponse.status()).toBe(200);
    await expect(suggestionCard.locator('h3')).not.toHaveText(firstDish ?? '');
    const secondDish = (
      await suggestionCard.locator('h3').textContent()
    )?.trim();
    expect(secondDish).toBeTruthy();

    // 4. Eat -> calls real POST /api/history, shows toast & eaten badge
    const historyResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/history') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Tôi chọn món này' }).click();
    const historyResponse = await historyResponsePromise;
    expect(historyResponse.status()).toBe(201);
    await expect(
      page.getByRole('status').filter({ hasText: `Đã ghi "${secondDish}"` }),
    ).toBeVisible();
    await expect(page.getByTestId('dish-eaten-badge')).toBeVisible();

    // 4b. Feedback -> calls real POST /api/feedback
    const feedbackResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/feedback') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Hài lòng', exact: true }).click();
    const feedbackResponse = await feedbackResponsePromise;
    expect(feedbackResponse.status()).toBe(201);

    // 5. Settings change -> persists via PUT /api/settings and reloads on Home
    await page.getByRole('link', { name: 'Cài đặt' }).click();
    await page.waitForURL('**/settings');
    await page.getByRole('button', { name: 'Hải sản & cá' }).click();
    await page.getByRole('button', { name: 'Lưu cài đặt' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Đã lưu cài đặt cá nhân.' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Trang chủ' }).click();
    await page.waitForURL('**/');
    await expect(suggestionCard).toBeVisible();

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

      // Ensure authenticated mock user has valid anchors even when running this test standalone
      const settingsRes = await page.request.get('/api/settings');
      const settingsJson = (await settingsRes.json()) as {
        settings: Record<string, unknown> | null;
      };
      if (!settingsJson.settings) {
        await page.request.put('/api/settings', {
          data: {
            settings: {
              avoid: ['noitang'],
              mealTimes: { sang: '07:30', trua: '12:00', toi: '19:00' },
              leadMinutes: 30,
              repeatWindowDays: 7,
              minRating: 4.0,
              locationConsentGranted: true,
              locationConsentUpdatedAt: new Date().toISOString(),
              onboardingCompleted: true,
            },
          },
        });
        await page.request.put('/api/anchors', {
          data: {
            anchors: [
              {
                key: 'home',
                label: 'Nhà',
                address: 'Quận 1, TP.HCM',
                lat: 10.777,
                lng: 106.701,
              },
              {
                key: 'work',
                label: 'Công ty',
                address: 'Quận 1, TP.HCM',
                lat: 10.777,
                lng: 106.701,
              },
            ],
          },
        });
        await page.request.put('/api/meal-anchors', {
          data: { mappings: { sang: 'home', trua: 'work', toi: 'home' } },
        });
      }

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
