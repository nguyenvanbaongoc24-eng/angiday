import { expect, test } from '@playwright/test';
import { setMockSupabaseSession } from './auth-helper';

const F6_SESSION = {
  accessToken: 'e2e-mobile-f6-token',
  userId: '00000000-0000-4000-8000-000000000004',
  email: 'mobile-f6@angiday.vn',
};

test.describe('F6 Mobile polish', () => {
  test.use({ serviceWorkers: 'block' });

  test('primary buttons, interactive chips, and footer links are >= 44px on mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const shuffleBtn = page.getByRole('button', { name: 'Đổi món khác' }).first();
    await expect(shuffleBtn).toBeVisible();
    expect((await shuffleBtn.boundingBox())!.height).toBeGreaterThanOrEqual(44);

    const footerNav = page.getByRole('navigation', { name: 'Liên kết chân trang' });
    const footerLinks = footerNav.getByRole('link');
    const count = await footerLinks.count();
    expect(count).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < count; i += 1) {
      const box = await footerLinks.nth(i).boundingBox();
      expect(box!.height, `footer link ${i} height`).toBeGreaterThanOrEqual(44);
    }

    // Check interactive chips in Bộ lọc tab
    await page.getByRole('tab', { name: 'Bộ lọc' }).click();
    const chip = page.getByRole('button', { name: 'Hải sản & cá' });
    await expect(chip).toBeVisible();
    expect((await chip.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test('/onboarding uses concise 4-step labels (Kiêng, Giờ ăn, Vị trí, Xong) without overflow at 360px', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context, F6_SESSION);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/onboarding', { waitUntil: 'networkidle' });

    const stepper = page.getByRole('list', { name: 'Tiến độ thiết lập' });
    await expect(stepper).toContainText('1. Kiêng');
    await expect(stepper).toContainText('2. Giờ ăn');
    await expect(stepper).toContainText('3. Vị trí');
    await expect(stepper).toContainText('4. Xong');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  });

  test('/settings shows loading skeleton until GET /api/settings resolves', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context, F6_SESSION);
    await page.setViewportSize({ width: 390, height: 844 });

    let releaseSettings!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseSettings = resolve;
    });

    await page.route('**/api/settings', async (route) => {
      await gate;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          settings: {
            avoid: ['cay'],
            mealTimes: { sang: '06:45', trua: '11:45', toi: '18:30' },
            leadMinutes: 15,
            repeatWindowDays: 30,
            minRating: 4.2,
            locationConsentGranted: false,
            locationConsentUpdatedAt: null,
            onboardingCompleted: true,
            quietMode: false,
          },
        }),
      });
    });

    const settingsReqPromise = page.waitForRequest(
      (req) => req.url().includes('/api/settings') && req.method() === 'GET',
    );
    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await settingsReqPromise;
    await expect(page.getByTestId('settings-loading-skeleton')).toBeVisible();
    releaseSettings();

    await expect(page.getByTestId('settings-loading-skeleton')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Lưu cài đặt' })).toBeVisible();
  });

  test('/install displays real user meal times & lead minutes and clear missing-VAPID copy', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context, F6_SESSION);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          settings: {
            avoid: [],
            mealTimes: { sang: '06:45', trua: '11:45', toi: '18:30' },
            leadMinutes: 15,
            repeatWindowDays: 7,
            minRating: 4.0,
            locationConsentGranted: true,
            locationConsentUpdatedAt: '2026-12-06T00:00:00.000Z',
            onboardingCompleted: true,
          },
        }),
      });
    });

    await page.goto('/install', { waitUntil: 'domcontentloaded' });

    const scheduleSummary = page.getByTestId('install-schedule-summary');
    await expect(scheduleSummary).toContainText('15 phút');
    await expect(scheduleSummary).toContainText('06:45, 11:45, 18:30');

    // In CI/dev without NEXT_PUBLIC_VAPID_PUBLIC_KEY, notice states clearly to contact admin
    const vapidNotice = page.getByTestId('vapid-missing-notice');
    await expect(vapidNotice).toBeVisible();
    await expect(vapidNotice).toContainText('chưa cấu hình, liên hệ quản trị');
  });
});
