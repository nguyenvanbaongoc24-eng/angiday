import { expect, test } from '@playwright/test';
import { setMockSupabaseSession } from './auth-helper';

const SETTINGS_F4_SESSION = {
  accessToken: 'e2e-settings-f4-token',
  userId: '00000000-0000-4000-8000-000000000003',
  email: 'settings-f4@angiday.vn',
};

test.describe('F4 Settings: quietMode & Lockscreen themePrefs', () => {
  test('toggles quietMode and updates lockscreen themePrefs via PUT /api/settings and persists after reload', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context, SETTINGS_F4_SESSION);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto('/settings', { waitUntil: 'networkidle' });

    const quietToggle = page.getByTestId('quiet-mode-toggle');
    await expect(quietToggle).toBeVisible();
    await expect(quietToggle).toHaveAttribute('aria-checked', 'false');

    await quietToggle.click();
    await expect(quietToggle).toHaveAttribute('aria-checked', 'true');

    // Select Neon Tím (violet) theme and Gọn (compact) layout
    const violetBtn = page.getByRole('button', { name: 'Neon Tím' });
    await violetBtn.click();
    await expect(violetBtn).toHaveAttribute('aria-pressed', 'true');

    const compactBtn = page.getByRole('button', { name: 'Gọn', exact: true });
    await compactBtn.click();
    await expect(compactBtn).toHaveAttribute('aria-pressed', 'true');

    const putPromise = page.waitForRequest(
      (req) => req.url().includes('/api/settings') && req.method() === 'PUT',
    );
    await page.getByRole('button', { name: 'Lưu cài đặt' }).click();
    const putReq = await putPromise;
    const putJson = putReq.postDataJSON() as {
      settings: {
        quietMode?: boolean;
        themePrefs?: { themeId: string; layout: string };
      };
    };
    expect(putJson.settings.quietMode).toBe(true);
    expect(putJson.settings.themePrefs?.themeId).toBe('violet');
    expect(putJson.settings.themePrefs?.layout).toBe('compact');

    await expect(
      page.getByRole('status').filter({ hasText: 'Đã lưu cài đặt cá nhân.' }),
    ).toBeVisible();

    // Reload and confirm persistence from GET /api/settings
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByTestId('quiet-mode-toggle')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(
      page.getByRole('button', { name: 'Neon Tím' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.getByRole('button', { name: 'Gọn', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
  });
});
