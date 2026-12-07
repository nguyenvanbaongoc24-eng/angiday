import { expect, test } from '@playwright/test';
import { setMockSupabaseSession } from './auth-helper';

const H1_SESSION = {
  accessToken: 'e2e-onboarding-h1-token',
  userId: '00000000-0000-4000-8000-000000000006',
  email: 'onboarding-h1@angiday.vn',
};

const EXPECTED_WARNING =
  'Không có điểm neo sẽ không nhận được gợi ý quán gần bạn và thông báo theo giờ';

test.use({ serviceWorkers: 'block' });

test.describe('H1: Missing-anchor warning in onboarding and reminders on Home & Settings', () => {
  test('warns in onboarding Step 3 & Step 4 when skipping anchors, then shows reminder cards on / and /settings', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setMockSupabaseSession(context, H1_SESSION);

    await page.goto('/onboarding', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Cá nhân hóa/ })).toBeVisible();

    // Step 1 -> Step 2 -> Step 3 (Vị trí)
    await page.getByRole('button', { name: 'Tiếp tục' }).click();
    await page.getByRole('button', { name: 'Tiếp tục' }).click();

    const step3Warning = page.getByTestId('onboarding-no-anchor-warning');
    await expect(step3Warning).toBeVisible();
    await expect(step3Warning).toContainText(EXPECTED_WARNING);

    // Step 3 -> Step 4 (skip anchors)
    await page.getByRole('button', { name: 'Tiếp tục' }).click();
    const step4Warning = page.getByTestId('onboarding-step4-no-anchor-warning');
    await expect(step4Warning).toBeVisible();
    await expect(step4Warning).toContainText(EXPECTED_WARNING);

    // Complete onboarding without anchors -> redirected to /
    await page.getByRole('button', { name: 'Hoàn tất thiết lập' }).click();
    await expect(page).toHaveURL(/\/$/);

    // Home shows reminder card with exact warning & link to /settings#anchor-settings
    const homeReminder = page.getByTestId('home-missing-anchor-reminder');
    await expect(homeReminder).toBeVisible();
    await expect(homeReminder).toContainText(EXPECTED_WARNING);

    // Clicking "Thêm điểm neo" navigates to /settings#anchor-settings and shows reminder card
    await homeReminder.getByRole('link', { name: 'Thêm điểm neo' }).click();
    await expect(page).toHaveURL(/\/settings/);

    const settingsReminder = page.getByTestId('settings-missing-anchor-reminder');
    await expect(settingsReminder).toBeVisible();
    await expect(settingsReminder).toContainText(EXPECTED_WARNING);
    await expect(
      settingsReminder.getByRole('link', { name: 'Thêm điểm neo ngay' }),
    ).toBeVisible();
  });

  test('hides missing-anchor reminder on /settings and / when an anchor with coordinates is configured', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setMockSupabaseSession(context, H1_SESSION);

    await page.route('**/api/settings', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            settings: {
              avoid: [],
              mealTimes: { sang: '07:30', trua: '11:30', toi: '19:00' },
              leadMinutes: 30,
              repeatWindowDays: 7,
              minRating: 4.0,
              locationConsentGranted: true,
              locationConsentUpdatedAt: '2026-12-06T00:00:00.000Z',
              onboardingCompleted: true,
              quietMode: false,
            },
          }),
        });
      } else {
        await route.continue();
      }
    });

    await page.route('**/api/anchors', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          anchors: [
            {
              key: 'home',
              label: 'Nhà',
              address: 'Quận 1, TP.HCM',
              lat: 10.776,
              lng: 106.7,
            },
          ],
        }),
      });
    });

    await page.route('**/api/meal-anchors', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          mappings: { sang: 'home', trua: 'home', toi: 'home' },
        }),
      });
    });

    await page.route('**/api/suggestion*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          suggestion: null,
          weather: { category: 'mat', temperatureC: 29, fallback: false },
        }),
      });
    });

    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('settings-loading-skeleton')).toHaveCount(0);
    await expect(page.getByTestId('settings-missing-anchor-reminder')).toHaveCount(0);

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('suggestion-empty')).toBeVisible();
    await expect(page.getByTestId('home-missing-anchor-reminder')).toHaveCount(0);
  });

  test('I1: shows reminder when anchor has coords but meal_anchors is empty, and auto-assigns default anchor for all 3 meals on save', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setMockSupabaseSession(context, H1_SESSION);

    let savedMappings: Record<string, string> | null = null;

    await page.route('**/api/settings', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            settings: {
              avoid: [],
              mealTimes: { sang: '07:30', trua: '11:30', toi: '19:00' },
              leadMinutes: 30,
              repeatWindowDays: 7,
              minRating: 4.0,
              locationConsentGranted: true,
              locationConsentUpdatedAt: '2026-12-06T00:00:00.000Z',
              onboardingCompleted: true,
              quietMode: false,
            },
          }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true }),
        });
      }
    });

    await page.route('**/api/anchors', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            anchors: [
              {
                key: 'home',
                label: 'Nhà',
                address: 'Quận 1, TP.HCM',
                lat: 10.776,
                lng: 106.7,
              },
              { key: 'work', label: 'Công ty', address: '', lat: null, lng: null },
            ],
          }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true }),
        });
      }
    });

    await page.route('**/api/meal-anchors', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ mappings: savedMappings ?? {} }),
        });
      } else {
        const body = route.request().postDataJSON() as {
          mappings?: Record<string, string>;
        };
        savedMappings = body.mappings ?? null;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true }),
        });
      }
    });

    await page.route('**/api/suggestion*', async (route) => {
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'anchor_missing',
          error: 'Hãy chọn điểm neo cho bữa ăn.',
        }),
      });
    });

    // Home shows reminder card because meal_anchors is empty even though Nhà has coords
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const homeReminder = page.getByTestId('home-missing-anchor-reminder');
    await expect(homeReminder).toBeVisible();
    await expect(homeReminder).toContainText(
      'Cần chọn đủ 3 bữa để nhận gợi ý và thông báo đúng giờ',
    );

    // Settings shows reminder + new MealAnchorPicker copy, and saving auto-assigns 'home' to all 3 meals
    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('settings-loading-skeleton')).toHaveCount(0);
    await expect(page.getByTestId('settings-missing-anchor-reminder')).toBeVisible();
    await expect(page.getByTestId('meal-anchor-picker')).toContainText(
      'Bạn hay ăn mỗi bữa ở đâu?',
    );
    await expect(page.getByTestId('meal-anchor-picker')).toContainText(
      'Cần chọn đủ 3 bữa để nhận gợi ý và thông báo đúng giờ',
    );

    await page.getByRole('button', { name: 'Lưu cài đặt' }).click();
    await expect(page.getByTestId('settings-missing-anchor-reminder')).toHaveCount(0);
    expect(savedMappings).toEqual({ sang: 'home', trua: 'home', toi: 'home' });
  });
});
