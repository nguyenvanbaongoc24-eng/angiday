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

  test('I4: form inputs, MealAnchorPicker, clear coords, /login back link, and /welcome footer links are >= 44px', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    // /welcome footer links >= 44px
    await page.goto('/welcome', { waitUntil: 'domcontentloaded' });
    const welcomeFooterLinks = page.locator('footer a');
    const wfCount = await welcomeFooterLinks.count();
    expect(wfCount).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < wfCount; i += 1) {
      expect((await welcomeFooterLinks.nth(i).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }

    // /login "Trang chủ" back link & email input >= 44px
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    const backLink = page.getByRole('link', { name: 'Trang chủ' });
    await expect(backLink).toBeVisible();
    expect((await backLink.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const emailInput = page.getByLabel('Địa chỉ email');
    await expect(emailInput).toBeVisible();
    expect((await emailInput.boundingBox())!.height).toBeGreaterThanOrEqual(44);

    // /settings controls >= 44px
    await setMockSupabaseSession(context, F6_SESSION);
    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          settings: {
            avoid: [],
            mealTimes: { sang: '07:30', trua: '12:00', toi: '19:00' },
            leadMinutes: 30,
            repeatWindowDays: 7,
            minRating: 4.0,
            locationConsentGranted: true,
            locationConsentUpdatedAt: '2026-12-06T00:00:00.000Z',
            onboardingCompleted: true,
          },
        }),
      });
    });
    await page.route('**/api/anchors', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          anchors: [
            { key: 'home', label: 'Nhà', address: 'Quận 1', lat: 10.776, lng: 106.7 },
          ],
        }),
      });
    });
    await page.route('**/api/meal-anchors', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ mappings: { sang: 'home', trua: 'home', toi: 'home' } }),
      });
    });

    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Lưu cài đặt' })).toBeVisible();
    await expect(page.getByTestId('settings-loading-skeleton')).toHaveCount(0);

    const timeInputs = page.locator('input[type="time"]');
    await expect(timeInputs).toHaveCount(3);
    for (let i = 0; i < 3; i += 1) {
      expect((await timeInputs.nth(i).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }

    const consentCheckbox = page.locator('input[type="checkbox"]').first();
    await expect(consentCheckbox).toBeVisible();
    const consentWrapper = consentCheckbox.locator('..');
    const consentBox = (await consentWrapper.boundingBox())!;
    expect(consentBox.height).toBeGreaterThanOrEqual(44);
    expect(consentBox.width).toBeGreaterThanOrEqual(44);

    const mealButtons = page.getByTestId('meal-anchor-picker').getByRole('button');
    await expect(mealButtons).toHaveCount(6);
    for (let i = 0; i < 6; i += 1) {
      expect((await mealButtons.nth(i).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }

    const clearBtn = page.getByRole('button', { name: 'Xóa tọa độ' }).first();
    await expect(clearBtn).toBeVisible();
    expect((await clearBtn.boundingBox())!.height).toBeGreaterThanOrEqual(44);

    const labelInputs = page.getByLabel('Tên hiển thị');
    await expect(labelInputs).toHaveCount(2);
    for (let i = 0; i < 2; i += 1) {
      expect((await labelInputs.nth(i).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }

    const addressInputs = page.getByLabel('Địa chỉ (OpenStreetMap)');
    await expect(addressInputs).toHaveCount(2);
    for (let i = 0; i < 2; i += 1) {
      expect((await addressInputs.nth(i).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  });

  test('I5: VN-time default meal, single-line card actions, pressed feedback state, compact header, full-width AnchorPicker, and inline /login email error', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    // 1. Default meal follows Vietnam time (<10h sang, 10h-15h trua, >=15h toi)
    const mealCases: Array<{ iso: string; expectedLabel: string }> = [
      { iso: '2026-12-07T01:00:00Z', expectedLabel: 'Sáng' }, // 08:00 VN
      { iso: '2026-12-07T05:00:00Z', expectedLabel: 'Trưa' }, // 12:00 VN
      { iso: '2026-12-07T11:00:00Z', expectedLabel: 'Tối' }, // 18:00 VN
    ];
    for (const { iso, expectedLabel } of mealCases) {
      await page.clock.setFixedTime(new Date(iso));
      await page.goto('/', { waitUntil: 'networkidle' });
      const mealGroup = page.getByRole('group', { name: 'Chọn bữa ăn' });
      await expect(
        mealGroup.getByRole('button', { name: expectedLabel, exact: true }),
      ).toHaveAttribute('aria-pressed', 'true');
    }

    // 2. Primary actions sit inside suggestion card below dish header, single-line (>=44px, <=52px)
    const card = page.getByTestId('current-suggestion');
    const dishHeadingBox = (await card.locator('h3').boundingBox())!;
    const actionsRow = card.getByTestId('suggestion-primary-actions');
    await expect(actionsRow).toBeVisible();
    const chooseBtn = actionsRow.getByRole('button', { name: 'Tôi chọn món này' });
    const shuffleBtn = actionsRow.getByRole('button', { name: 'Đổi món khác' });
    const chooseBox = (await chooseBtn.boundingBox())!;
    const shuffleBox = (await shuffleBtn.boundingBox())!;
    expect(chooseBox.y).toBeGreaterThan(dishHeadingBox.y);
    expect(chooseBox.height).toBeGreaterThanOrEqual(44);
    expect(chooseBox.height).toBeLessThanOrEqual(52);
    expect(shuffleBox.height).toBeGreaterThanOrEqual(44);
    expect(shuffleBox.height).toBeLessThanOrEqual(52);

    // 3. Feedback buttons keep clear aria-pressed state after clicking
    const upBtn = card.getByRole('button', { name: 'Hài lòng', exact: true });
    const downBtn = card.getByRole('button', { name: 'Không hài lòng', exact: true });
    await expect(upBtn).toHaveAttribute('aria-pressed', 'false');
    await upBtn.click();
    await expect(upBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(downBtn).toHaveAttribute('aria-pressed', 'false');
    await downBtn.click();
    await expect(downBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(upBtn).toHaveAttribute('aria-pressed', 'false');

    // 4. Compact header at 390px when signed in (<= 2 rows, <= 120px height)
    await setMockSupabaseSession(context, F6_SESSION);
    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          settings: {
            avoid: [],
            mealTimes: { sang: '07:30', trua: '12:00', toi: '19:00' },
            leadMinutes: 30,
            repeatWindowDays: 7,
            minRating: 4.0,
            locationConsentGranted: true,
            locationConsentUpdatedAt: '2026-12-06T00:00:00.000Z',
            onboardingCompleted: true,
          },
        }),
      });
    });
    await page.route('**/api/anchors', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          anchors: [
            { key: 'home', label: 'Nhà', address: 'Quận 1', lat: 10.776, lng: 106.7 },
          ],
        }),
      });
    });
    await page.route('**/api/meal-anchors', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ mappings: { sang: 'home', trua: 'home', toi: 'home' } }),
      });
    });
    await page.route('**/api/suggestion?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          suggestion: {
            dish: { id: 'phobo', name: 'Phở bò tái nạm' },
            restaurant: {
              id: '20000000-0000-4000-8000-000000000001',
              name: 'Quán minh họa: Phở Hòa',
              rating: 4.6,
              reviewCount: 520,
              distanceM: 420,
              is_placeholder: true,
            },
            reasons: ['Trời mát dịu'],
            directions: null,
            maps: null,
          },
          weather: { category: 'mat', temperatureC: 28, fallback: false },
        }),
      });
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('header-signout-button')).toBeVisible();
    const headerBox = (await page.getByTestId('home-header').boundingBox())!;
    expect(headerBox.height).toBeLessThanOrEqual(120);

    // 5. AnchorPicker full-width address input + non-truncated Nominatim result
    const longAddress =
      '123 Đường Nguyễn Huệ, Phường Bến Nghé, Quận 1, Thành phố Hồ Chí Minh, 700000, Việt Nam';
    await page.route('https://nominatim.openstreetmap.org/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { place_id: 901, display_name: longAddress, lat: '10.7769', lon: '106.7009' },
        ]),
      });
    });
    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Lưu cài đặt' })).toBeVisible();
    const labelInputBox = (await page.getByLabel('Tên hiển thị').first().boundingBox())!;
    const addrInput = page.getByLabel('Địa chỉ (OpenStreetMap)').first();
    const addrInputBox = (await addrInput.boundingBox())!;
    expect(Math.abs(addrInputBox.width - labelInputBox.width)).toBeLessThanOrEqual(2);

    await addrInput.fill('Nguyễn Huệ Quận 1');
    await page.getByRole('button', { name: 'Tìm địa chỉ cho Điểm neo: Nhà' }).click();
    const resultBtn = page
      .getByRole('list', { name: 'Kết quả địa chỉ cho Điểm neo: Nhà' })
      .getByRole('button')
      .first();
    await expect(resultBtn).toContainText(longAddress);
    const hasLineClamp = await resultBtn.locator('span').first().evaluate((el) => {
      const style = window.getComputedStyle(el);
      return style.webkitLineClamp !== 'none' && style.overflow === 'hidden';
    });
    expect(hasLineClamp).toBe(false);

    // 6. /login email error renders directly below Email input
    await page.goto('/login', { waitUntil: 'networkidle' });
    const loginEmailInput = page.getByLabel('Địa chỉ email');
    await expect(loginEmailInput).toBeVisible();
    await loginEmailInput.fill('khong-hop-le');
    await page.getByTestId('magic-link-submit').click();
    const emailErr = page.getByTestId('email-error');
    await expect(emailErr).toBeVisible();
    await expect(loginEmailInput).toHaveAttribute('aria-invalid', 'true');
    const errId = await emailErr.getAttribute('id');
    expect(errId).toBeTruthy();
    await expect(loginEmailInput).toHaveAttribute('aria-describedby', errId!);
    const emailInputBox = (await loginEmailInput.boundingBox())!;
    const emailErrBox = (await emailErr.boundingBox())!;
    expect(emailErrBox.y).toBeGreaterThanOrEqual(emailInputBox.y + emailInputBox.height - 2);
    expect(emailErrBox.y - (emailInputBox.y + emailInputBox.height)).toBeLessThanOrEqual(24);
  });
});
