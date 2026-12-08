import { expect, test } from '@playwright/test';
import { setMockSupabaseSession } from './auth-helper';

const K1_SESSION = {
  accessToken: 'e2e-push-g1-token',
  userId: '00000000-0000-4000-8000-000000000005',
  email: 'push-g1@angiday.vn',
};

test.describe('K1: Notification deep link /s/[id] full suggestion card', () => {
  test.use({ serviceWorkers: 'block' });

  test('renders dish art, dish name, reasons, restaurant, missing-map notice, and 👍/👎 feedback on /s/[id]', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context, K1_SESSION);
    await page.setViewportSize({ width: 390, height: 844 });

    // Seed user settings, anchor, meal_anchors, and a suggestion row via real APIs
    await page.request.put('/api/settings', {
      data: {
        settings: {
          avoid: [],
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
        ],
      },
    });
    await page.request.put('/api/meal-anchors', {
      data: { mappings: { sang: 'home', trua: 'home', toi: 'home' } },
    });

    // Trigger POST /api/suggestion/shuffle so a real suggestion row is persisted in mock Supabase
    const shuffleRes = await page.request.post('/api/suggestion/shuffle', {
      data: { meal: 'trua' },
    });
    expect(shuffleRes.status()).toBe(200);

    // Query mock Supabase for the persisted suggestion id
    const mockRes = await page.request.get(
      'http://127.0.0.1:54399/rest/v1/suggestions?meal=eq.trua',
      { headers: { Authorization: `Bearer ${K1_SESSION.accessToken}` } },
    );
    const rows = (await mockRes.json()) as Array<{ id: string }>;
    expect(rows.length).toBeGreaterThan(0);
    const suggestionId = rows[0]!.id;

    await page.goto(`/s/${suggestionId}`, { waitUntil: 'networkidle' });

    const card = page.getByTestId('suggestion-detail-card');
    await expect(card).toBeVisible();
    await expect(card.locator('svg[role="img"]')).toBeVisible();
    await expect(card.locator('h3, h1, [class*="font-display"]').first()).toBeVisible();
    await expect(card.getByTestId('detail-location-unverified')).toContainText(
      'Quán mẫu, chưa có bản đồ',
    );
    await expect(card.getByRole('link', { name: /Google Maps/ })).toHaveCount(0);

    const reasons = card.getByRole('list', { name: 'Lý do gợi ý món ăn' });
    await expect(reasons.getByRole('listitem').first()).toBeVisible();

    // 👍 feedback button calls real POST /api/feedback and persists aria-pressed
    const feedbackResPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/feedback') && res.request().method() === 'POST',
    );
    const upBtn = card.getByRole('button', { name: 'Hài lòng', exact: true });
    await upBtn.click();
    expect((await feedbackResPromise).status()).toBe(201);
    await expect(upBtn).toHaveAttribute('aria-pressed', 'true');

    // Verify opened_at was recorded by /s/[id]
    const afterRes = await page.request.get(
      `http://127.0.0.1:54399/rest/v1/suggestions?id=eq.${suggestionId}`,
      { headers: { Authorization: `Bearer ${K1_SESSION.accessToken}` } },
    );
    const afterRows = (await afterRes.json()) as Array<{ opened_at: string | null }>;
    expect(afterRows[0]?.opened_at).toBeTruthy();

    // Zero horizontal overflow at 390px
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  });
});
