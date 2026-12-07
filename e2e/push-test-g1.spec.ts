import { expect, test } from '@playwright/test';

const BASE_URL = 'http://localhost:3000';
const AUTH_COOKIE = {
  name: 'sb-127-auth-token',
  value: JSON.stringify({
    access_token: 'e2e-push-g1-token',
    refresh_token: 'e2e-refresh',
    token_type: 'bearer',
    expires_in: 3600,
  }),
  url: BASE_URL,
};

test.use({ serviceWorkers: 'block' });

test.describe('G1: Push status diagnostics & test notification', () => {
  test('unauthenticated /api/push/status and /api/push/test return 401 no-store', async ({
    request,
  }) => {
    const statusRes = await request.get(`${BASE_URL}/api/push/status`);
    expect(statusRes.status()).toBe(401);
    expect(statusRes.headers()['cache-control']).toBe('no-store');

    const testRes = await request.post(`${BASE_URL}/api/push/test`, {
      headers: { 'content-type': 'application/json', origin: BASE_URL },
      data: {},
    });
    expect(testRes.status()).toBe(401);
    expect(testRes.headers()['cache-control']).toBe('no-store');
  });

  test('/install renders 4-row diagnostic checklist and hides test button when unregistered', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await context.addCookies([AUTH_COOKIE]);

    await page.route('**/api/push/status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ subscriptionCount: 0 }),
      });
    });

    await page.goto('/install', { waitUntil: 'domcontentloaded' });

    const checklist = page.getByTestId('push-status-checklist');
    await expect(checklist).toBeVisible();
    await expect(checklist).toContainText('Trạng thái thông báo');
    await expect(page.getByTestId('push-status-badge')).not.toHaveText(
      'Sẵn sàng nhận thông báo',
    );

    const permRow = page.getByTestId('push-status-row-permission');
    const swRow = page.getByTestId('push-status-row-service-worker');
    const devRow = page.getByTestId('push-status-row-device-subscription');
    const srvRow = page.getByTestId('push-status-row-server-subscription');

    await expect(permRow).toContainText('Quyền thông báo của trình duyệt');
    await expect(swRow).toContainText('Service worker đã sẵn sàng');
    await expect(devRow).toContainText('Đã có đăng ký push trên thiết bị này');
    await expect(srvRow).toContainText('Máy chủ đã lưu đăng ký');
    await expect(srvRow).toHaveAttribute('data-status', 'fail');
    await expect(srvRow).toContainText('0 thiết bị trên máy chủ');

    // Stale bundle / missing VAPID guidance explicitly tells user to reinstall app
    const vapidNotice = page.getByTestId('vapid-missing-notice');
    await expect(vapidNotice).toContainText('Hãy cài lại ứng dụng');

    // Test push button must NOT be shown when unregistered
    await expect(page.getByTestId('send-test-push-button')).toHaveCount(0);
  });

  test('/install shows test push button when registered and handles 200 sent and 429 rate-limit', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      if ('Notification' in window) {
        Object.defineProperty(window.Notification, 'permission', {
          configurable: true,
          get: () => 'granted',
        });
      }
    });
    await context.addCookies([AUTH_COOKIE]);

    await page.route('**/api/push/status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ subscriptionCount: 1 }),
      });
    });

    let testCalls = 0;
    await page.route('**/api/push/test', async (route) => {
      testCalls += 1;
      if (testCalls === 1) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            status: 'sent',
            sent: 1,
            expired: 0,
            failed: 0,
            message: 'Đã gửi thông báo thử tới thiết bị của bạn.',
          }),
        });
      } else {
        await route.fulfill({
          status: 429,
          contentType: 'application/json',
          headers: { 'Retry-After': '300' },
          body: JSON.stringify({
            ok: false,
            status: 'rate_limited',
            retryAfterSeconds: 300,
            error: 'Bạn vừa gửi quá nhiều thông báo thử. Hãy đợi vài phút rồi thử lại.',
          }),
        });
      }
    });

    await page.goto('/install', { waitUntil: 'domcontentloaded' });

    const srvRow = page.getByTestId('push-status-row-server-subscription');
    await expect(srvRow).toHaveAttribute('data-status', 'pass');
    await expect(srvRow).toContainText('Đã lưu (1 thiết bị)');
    // Permission is granted & server has 1 sub, but SW/device rows fail -> must show Cần hoàn tất đăng ký
    await expect(page.getByTestId('push-status-badge')).toHaveText(
      'Cần hoàn tất đăng ký',
    );

    const testBtn = page.getByTestId('send-test-push-button');
    await expect(testBtn).toBeVisible();
    const box = await testBtn.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

    // 1st click: 200 sent
    await testBtn.click();
    await expect(page.getByTestId('push-test-feedback')).toContainText(
      'Đã gửi thông báo thử tới thiết bị của bạn.',
    );

    // 2nd click: 429 rate-limited
    await testBtn.click();
    await expect(page.getByTestId('push-test-feedback')).toContainText(
      'quá nhiều thông báo thử',
    );
  });
});
