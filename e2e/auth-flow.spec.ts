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
      if (msg.type() === 'error') {
        const text = msg.text();
        // Ignore expected Chromium network logs for our mocked 403 / 503 test cases
        if (
          !text.includes('status of 403 (Forbidden)') &&
          !text.includes('status of 503 (Service Unavailable)')
        ) {
          consoleErrors.push(text);
        }
      }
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

    // 3. Google button is primary CTA above secondary magic-link button
    const googleBtn = page.getByTestId('google-signin-primary');
    const magicBtn = page.getByTestId('magic-link-submit');
    await expect(googleBtn).toBeVisible();
    await expect(googleBtn).toHaveClass(/from-accent/);
    await expect(magicBtn).toBeVisible();
    await expect(magicBtn).not.toHaveClass(/from-accent/);

    // 3b. Magic link validation + SMTP failure suggests Google + live POST /api/auth/magic-link
    await page.getByLabel('Địa chỉ email').fill('sai-dinh-dang');
    await page.getByRole('button', { name: 'Gửi liên kết đăng nhập' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Email chưa hợp lệ' }),
    ).toBeVisible();

    let magicLinkCalls = 0;
    await page.route('**/api/auth/magic-link', async (route) => {
      magicLinkCalls += 1;
      if (magicLinkCalls === 1) {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Không thể gửi liên kết. Hãy thử lại.' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
    });

    await page.getByLabel('Địa chỉ email').fill('ngoc@angiday.vn');
    await page.getByRole('button', { name: 'Gửi liên kết đăng nhập' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Tiếp tục với Google' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Gửi liên kết đăng nhập' }).click();
    await expect(page.getByTestId('magic-link-sent')).toBeVisible();
    expect(magicLinkCalls).toBe(2);

    // 4. Authenticated session allows /settings; 403 reauth_required prompts re-login, then 200 confirms deletion
    await setMockSupabaseSession(context);
    let deleteAttempts = 0;
    await page.route('**/api/account', async (route) => {
      if (route.request().method() === 'DELETE') {
        deleteAttempts += 1;
        if (deleteAttempts === 1) {
          await route.fulfill({
            status: 403,
            contentType: 'application/json',
            body: JSON.stringify({
              code: 'reauth_required',
              error: 'Phiên đăng nhập đã quá 15 phút. Vui lòng đăng nhập lại.',
            }),
          });
          return;
        }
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
    await expect(page.getByTestId('reauth-required-banner')).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Đăng nhập lại để tiếp tục' }),
    ).toHaveAttribute('href', '/login?next=%2Fsettings%23delete-account');

    // Retry after reauth -> 200 confirmed
    await page.getByRole('button', { name: 'Xóa vĩnh viễn tài khoản' }).click();
    await expect(page.getByTestId('delete-account-confirmed')).toBeVisible();
    expect(deleteAttempts).toBe(2);

    expect(consoleErrors).toEqual([]);
  });
});
