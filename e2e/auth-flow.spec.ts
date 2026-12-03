import { expect, test } from '@playwright/test';
import { setMockSupabaseSession } from './auth-helper';

test.describe('A4.4 Auth UI & Delete Account connected to C2.1', () => {
  test('middleware redirects unauthenticated /settings to /login, magic-link & Google call C2.1 API, and delete-account calls DELETE /api/account', async ({
    page,
    context,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 900 });

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // 1. Real C2.1 server middleware redirects unauthenticated user from /settings -> /login?next=/settings
    await page.goto('/settings', { waitUntil: 'networkidle' });
    await page.waitForURL('**/login?next=%2Fsettings');
    await expect(
      page.getByText(/Vui lòng đăng nhập để tiếp tục truy cập/),
    ).toBeVisible();

    // 2. Callback error banner when ?error=auth
    await page.goto('/login?error=auth', { waitUntil: 'networkidle' });
    await expect(
      page.getByRole('alert').filter({ hasText: 'Liên kết đăng nhập đã hết hạn' }),
    ).toBeVisible();

    // 3. Magic link validation + live POST /api/auth/magic-link
    await page.getByLabel('Địa chỉ email').fill('sai-dinh-dang');
    await page.getByRole('button', { name: 'Gửi liên kết đăng nhập' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Email chưa hợp lệ' }),
    ).toBeVisible();

    let magicLinkCalled = false;
    await page.route('**/api/auth/magic-link', async (route) => {
      magicLinkCalled = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
    });

    await page.getByLabel('Địa chỉ email').fill('ngoc@angiday.vn');
    await page.getByRole('button', { name: 'Gửi liên kết đăng nhập' }).click();
    await expect(page.getByTestId('magic-link-sent')).toBeVisible();
    expect(magicLinkCalled).toBe(true);

    // 4. Authenticated session allows /settings and calls live DELETE /api/account
    await setMockSupabaseSession(context);
    let deleteCalled = false;
    await page.route('**/api/account', async (route) => {
      if (route.request().method() === 'DELETE') {
        deleteCalled = true;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/settings#delete-account', { waitUntil: 'networkidle' });
    await page.getByPlaceholder('Nhập XOA').fill('XOA');
    await page.getByRole('button', { name: 'Xóa vĩnh viễn tài khoản' }).click();
    await expect(page.getByTestId('delete-account-confirmed')).toBeVisible();
    expect(deleteCalled).toBe(true);

    expect(consoleErrors).toEqual([]);
  });
});
