import { expect, test } from '@playwright/test';

test.describe('A2.3 Auth UI (/login) & protected route redirect', () => {
  test('supports magic link flow, signed-in state, sign-out, Google login, and protected redirect', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 900 });

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // 1. Protected route redirects unauthenticated user to /login?next=/settings
    await page.goto('/settings?requireAuth=1', { waitUntil: 'networkidle' });
    await page.waitForURL('**/login?next=%2Fsettings');
    await expect(page.getByText(/Vui lòng đăng nhập để tiếp tục truy cập/)).toBeVisible();

    // 2. Magic link validation + sign-in redirects back to /settings
    await page.getByLabel('Địa chỉ email').fill('sai-dinh-dang');
    await page.getByRole('button', { name: 'Gửi liên kết đăng nhập' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Email chưa hợp lệ' }),
    ).toBeVisible();

    await page.getByLabel('Địa chỉ email').fill('ngoc@angiday.vn');
    await page.getByRole('button', { name: 'Gửi liên kết đăng nhập' }).click();
    await expect(page.getByTestId('magic-link-sent')).toBeVisible();
    await page
      .getByRole('button', { name: 'Xác nhận đăng nhập (chế độ thử nghiệm)' })
      .click();
    await page.waitForURL('**/settings');

    // 3. Visit /login while signed in -> shows signed-in summary -> sign out
    await page.goto('/login', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('signed-in-summary')).toContainText(
      'ngoc@angiday.vn',
    );
    await page.getByRole('button', { name: 'Đăng xuất' }).click();
    await expect(
      page.getByRole('button', { name: 'Tiếp tục với Google' }),
    ).toBeVisible();

    // 4. Google OAuth stub sign-in
    await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
    await expect(page.getByTestId('signed-in-summary')).toContainText(
      'nguoidung.google@angiday.local',
    );

    // 5. Privacy page discloses OpenStreetMap Nominatim
    await page.goto('/privacy', { waitUntil: 'networkidle' });
    await expect(
      page.getByText(/OpenStreetMap Nominatim/).first(),
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
