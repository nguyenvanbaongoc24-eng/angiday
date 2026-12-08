import { expect, test } from '@playwright/test';
import { setMockSupabaseSession } from './auth-helper';

const VERIFIED_SUGGESTION = {
  suggestion: {
    id: '550e8400-e29b-41d4-a716-446655440000',
    dish: { id: 'phobo', name: 'Phở bò tái nạm' },
    restaurant: {
      id: '20000000-0000-4000-8000-000000000001',
      name: 'Phở Hòa Pasteur',
      rating: 4.6,
      reviewCount: 520,
      distanceM: 420,
      is_placeholder: false,
    },
    reasons: [
      'Trời mưa 24°C, ưu tiên món nóng ấm bụng',
      'Quán đạt 4.6★ với 520 đánh giá',
    ],
    directions: {
      google: 'https://www.google.com/maps/dir/?api=1&destination=10.78,106.69',
      apple: 'https://maps.apple.com/?daddr=10.78,106.69',
    },
    maps: {
      google: 'https://www.google.com/maps/dir/?api=1&destination=10.78,106.69',
      apple: 'https://maps.apple.com/?daddr=10.78,106.69',
    },
  },
  weather: { category: 'mua', temperatureC: 24, fallback: false },
};

const PLACEHOLDER_SHUFFLE_SUGGESTION = {
  suggestion: {
    dish: { id: 'comtam', name: 'Cơm tấm sườn bì chả' },
    restaurant: {
      id: '20000000-0000-4000-8000-000000000002',
      name: 'Quán minh họa: Cơm tấm Ba Ghiền',
      rating: 4.4,
      reviewCount: 310,
      distanceM: null,
      is_placeholder: true,
    },
    reasons: ['Chưa ăn món này trong 7 ngày qua', 'Chưa rõ khoảng cách từ điểm neo'],
    directions: null,
    maps: null,
  },
  weather: { category: 'mat', temperatureC: 28, fallback: false },
};

const REPLACEMENT_SUGGESTION = {
  suggestion: {
    dish: { id: 'bunbo', name: 'Bún bò Huế' },
    restaurant: {
      id: '20000000-0000-4000-8000-000000000003',
      name: 'Quán minh họa: Bún bò Đông Ba',
      rating: 4.5,
      reviewCount: 280,
      distanceM: null,
      is_placeholder: true,
    },
    reasons: ['Đã đổi quán sau khi bạn ẩn quán trước đó'],
    directions: null,
    maps: null,
  },
  weather: { category: 'mat', temperatureC: 28, fallback: false },
};

const HOME_API_SESSION = {
  accessToken: 'e2e-home-api-token',
  userId: '00000000-0000-4000-8000-000000000002',
  email: 'home-api@angiday.vn',
};

const COMPLETED_SETTINGS_PAYLOAD = {
  settings: {
    avoid: ['noitang'],
    mealTimes: { sang: '07:30', trua: '12:00', toi: '19:00' },
    leadMinutes: 30,
    repeatWindowDays: 7,
    minRating: 4.0,
    locationConsentGranted: true,
    locationConsentUpdatedAt: '2026-12-06T00:00:00.000Z',
    onboardingCompleted: true,
  },
};

test.describe('F2 Home screen connected to real suggestion APIs', () => {
  test.use({ serviceWorkers: 'block' });

  test('unauthenticated visitor sees preview banner and real GET /api/suggestion returns 401', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const banner = page.getByTestId('demo-mode-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Bản xem thử, đăng nhập để dùng thật');
    await expect(banner.getByRole('link', { name: /Đăng nhập/ })).toHaveAttribute(
      'href',
      '/login',
    );

    const apiRes = await request.get('/api/suggestion?meal=trua');
    expect(apiRes.status()).toBe(401);
  });

  test('authenticated session receiving 401 from /api/settings & /api/suggestion falls back to preview banner', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context, HOME_API_SESSION);
    await page.setViewportSize({ width: 390, height: 844 });
    let settingsCalls = 0;
    await page.route('**/api/settings', async (route) => {
      settingsCalls += 1;
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Vui lòng đăng nhập.' }),
      });
    });
    await page.route('**/api/suggestion?*', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Vui lòng đăng nhập.' }),
      });
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('demo-mode-banner')).toContainText(
      'Bản xem thử, đăng nhập để dùng thật',
    );
    await expect(page.getByTestId('current-suggestion')).toBeVisible();
    expect(settingsCalls).toBe(1);
  });

  test('mocked live API flow: loading, verified directions & /s/{id}, shuffle -> placeholder, history, feedback block reload, meal switch', async ({
    page,
    context,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-07T05:00:00Z')); // 12:00 VN -> trua
    await setMockSupabaseSession(context, HOME_API_SESSION);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(COMPLETED_SETTINGS_PAYLOAD),
      });
    });

    let getCount = 0;
    const requestedMeals: string[] = [];
    let historyPayload: unknown = null;
    let feedbackPayload: unknown = null;
    let releaseFirstFetch!: () => void;
    const firstFetchGate = new Promise<void>((resolve) => {
      releaseFirstFetch = resolve;
    });

    await page.route('**/api/suggestion?*', async (route) => {
      getCount += 1;
      const meal = new URL(route.request().url()).searchParams.get('meal') ?? '';
      requestedMeals.push(meal);
      if (getCount === 1) {
        await firstFetchGate;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(VERIFIED_SUGGESTION),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(REPLACEMENT_SUGGESTION),
      });
    });

    await page.route('**/api/suggestion/shuffle', async (route) => {
      const body = route.request().postDataJSON();
      expect(body).toEqual({ meal: 'trua' });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(PLACEHOLDER_SHUFFLE_SUGGESTION),
      });
    });

    await page.route('**/api/history', async (route) => {
      historyPayload = route.request().postDataJSON();
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
    });

    await page.route('**/api/feedback', async (route) => {
      feedbackPayload = route.request().postDataJSON();
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, blocked: true, negativeCount: 2 }),
      });
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('suggestion-loading')).toBeVisible();
    releaseFirstFetch();

    const card = page.getByTestId('current-suggestion');
    await expect(card).toBeVisible();
    await expect(card.locator('h3')).toHaveText('Phở bò tái nạm');
    await expect(card).toContainText('Phở Hòa Pasteur');
    await expect(card).toContainText('420 m');
    await expect(page.getByTestId('live-weather-badge')).toContainText('Mưa · 24°C');
    await expect(page.getByTestId('placeholder-badge')).toHaveCount(0);
    await expect(card.getByRole('link', { name: /Google Maps/ })).toHaveAttribute(
      'href',
      VERIFIED_SUGGESTION.suggestion.directions.google,
    );
    await expect(card.getByRole('link', { name: /Apple Maps/ })).toHaveAttribute(
      'href',
      VERIFIED_SUGGESTION.suggestion.directions.apple,
    );
    await expect(page.getByTestId('suggestion-detail-link')).toHaveAttribute(
      'href',
      '/s/550e8400-e29b-41d4-a716-446655440000',
    );

    // Shuffle -> placeholder restaurant hides maps and shows placeholder badge
    await page.getByRole('button', { name: 'Đổi món khác' }).first().click();
    await expect(card.locator('h3')).toHaveText('Cơm tấm sườn bì chả');
    await expect(page.getByTestId('placeholder-badge')).toHaveText('Quán mẫu xem thử');
    await expect(page.getByTestId('location-unverified')).toContainText(
      'Chưa có bản đồ quán (dữ liệu mẫu)',
    );
    await expect(card.getByRole('link', { name: /Google Maps/ })).toHaveCount(0);
    await expect(page.getByTestId('suggestion-detail-link')).toHaveCount(0);

    // Eat -> POST /api/history
    await page.getByRole('button', { name: 'Tôi chọn món này' }).click();
    await expect(page.getByTestId('dish-eaten-badge')).toBeVisible();
    expect(historyPayload).toEqual({ dishId: 'comtam' });

    // Negative feedback blocked -> POST /api/feedback + auto reload GET /api/suggestion
    await page.getByRole('button', { name: 'Không hài lòng' }).click();
    await expect(card.locator('h3')).toHaveText('Bún bò Huế');
    expect(feedbackPayload).toEqual({
      restaurantId: '20000000-0000-4000-8000-000000000002',
      positive: false,
    });

    // Switch meal to Tối -> calls GET /api/suggestion?meal=toi
    await page.getByRole('button', { name: 'Tối', exact: true }).click();
    await expect.poll(() => requestedMeals).toContain('toi');
  });

  test('handles 409 anchor_missing, 503 error with retry, and empty suggestion = null', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context, HOME_API_SESSION);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(COMPLETED_SETTINGS_PAYLOAD),
      });
    });

    let step = 0;
    await page.route('**/api/suggestion?*', async (route) => {
      step += 1;
      if (step === 1) {
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 'anchor_missing',
            error: 'Hãy chọn điểm neo cho bữa ăn.',
          }),
        });
        return;
      }
      if (step === 2) {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            error: 'Không thể xử lý yêu cầu. Hãy thử lại.',
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          suggestion: null,
          weather: { category: 'mat', temperatureC: null, fallback: true },
        }),
      });
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    const anchorMissing = page.getByTestId('suggestion-anchor-missing');
    await expect(anchorMissing).toBeVisible();
    await expect(
      anchorMissing.getByRole('link', { name: 'Thiết lập điểm neo' }),
    ).toHaveAttribute('href', '/onboarding');

    // Retry -> 503 error state
    await anchorMissing.getByRole('button', { name: 'Thử lại' }).click();
    const errorBox = page.getByTestId('suggestion-error');
    await expect(errorBox).toBeVisible();
    await expect(errorBox).toContainText('Thử lại');

    // Retry -> empty suggestion = null
    await errorBox.getByRole('button', { name: 'Thử lại' }).click();
    const emptyBox = page.getByTestId('suggestion-empty');
    await expect(emptyBox).toBeVisible();
    await expect(emptyBox).toContainText('Không còn món phù hợp');
    await expect(
      emptyBox.getByRole('link', { name: /Điều chỉnh trong Cài đặt/ }),
    ).toHaveAttribute('href', '/settings');
  });

  test('real Next.js API endpoints work end-to-end with authenticated session (no route mocking)', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context, HOME_API_SESSION);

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

    const getRes = await page.request.get('/api/suggestion?meal=trua');
    expect(getRes.status()).toBe(200);
    const getBody = await getRes.json();
    expect(getBody.suggestion).toBeTruthy();
    expect(getBody.suggestion.restaurant.is_placeholder).toBe(true);
    expect(Array.isArray(getBody.suggestion.reasons)).toBe(true);

    const shuffleRes = await page.request.post('/api/suggestion/shuffle', {
      data: { meal: 'trua' },
    });
    expect(shuffleRes.status()).toBe(200);
    const shuffleBody = await shuffleRes.json();
    expect(shuffleBody.suggestion).toBeTruthy();
    expect(shuffleBody.suggestion.dish.id).not.toBe(getBody.suggestion.dish.id);

    const historyRes = await page.request.post('/api/history', {
      data: { dishId: shuffleBody.suggestion.dish.id },
    });
    expect(historyRes.status()).toBe(201);

    const feedbackRes = await page.request.post('/api/feedback', {
      data: {
        restaurantId: shuffleBody.suggestion.restaurant.id,
        positive: true,
      },
    });
    expect(feedbackRes.status()).toBe(201);
  });

  test('F3: redirects authenticated user with null settings or onboardingCompleted=false to /onboarding', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context, HOME_API_SESSION);
    await page.setViewportSize({ width: 390, height: 844 });

    // Case 1: brand-new user (GET /api/settings returns { settings: null })
    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ settings: null }),
      });
    });
    await page.goto('/');
    await page.waitForURL('**/onboarding');

    // Case 2: onboardingCompleted explicitly false
    await page.unroute('**/api/settings');
    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          settings: {
            ...COMPLETED_SETTINGS_PAYLOAD.settings,
            onboardingCompleted: false,
          },
        }),
      });
    });
    await page.goto('/');
    await page.waitForURL('**/onboarding');

    // Case 3: onboardingCompleted true -> stays on /
    await page.unroute('**/api/settings');
    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(COMPLETED_SETTINGS_PAYLOAD),
      });
    });
    await page.route('**/api/suggestion?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(VERIFIED_SUGGESTION),
      });
    });
    await page.goto('/');
    await expect(page.getByTestId('current-suggestion')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });

  test('F5: Home header shows account link & sign-out when logged in (calls POST /api/auth/signout) and login link when signed out', async ({
    page,
    context,
  }) => {
    // 1. Unauthenticated: shows Đăng nhập, hides Tài khoản & Đăng xuất
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('header-login-link')).toBeVisible();
    await expect(page.getByTestId('header-account-link')).toHaveCount(0);
    await expect(page.getByTestId('header-signout-button')).toHaveCount(0);

    // 2. Authenticated: hides Đăng nhập, shows Tài khoản (/settings) & Đăng xuất
    await setMockSupabaseSession(context, HOME_API_SESSION);
    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(COMPLETED_SETTINGS_PAYLOAD),
      });
    });
    await page.route('**/api/suggestion?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(VERIFIED_SUGGESTION),
      });
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('current-suggestion')).toBeVisible();
    await expect(page.getByTestId('header-login-link')).toHaveCount(0);
    await expect(page.getByTestId('header-account-link')).toHaveAttribute(
      'href',
      '/settings',
    );
    const signOutBtn = page.getByTestId('header-signout-button');
    await expect(signOutBtn).toBeVisible();

    // 3. Clicking Đăng xuất calls real POST /api/auth/signout and switches header back to Đăng nhập
    const signOutResPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/auth/signout') &&
        res.request().method() === 'POST',
    );
    await signOutBtn.click();
    const signOutRes = await signOutResPromise;
    expect(signOutRes.status()).toBe(200);

    await expect(page.getByTestId('header-login-link')).toBeVisible();
    await expect(page.getByTestId('header-signout-button')).toHaveCount(0);
    await expect(page.getByTestId('demo-mode-banner')).toBeVisible();
  });

  test('I6: distinguishes missing map copy for real restaurant without coords vs placeholder sample', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context, HOME_API_SESSION);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(COMPLETED_SETTINGS_PAYLOAD),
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
              id: '20000000-0000-4000-8000-000000000009',
              name: 'Phở Thật Chưa Có Tọa Độ',
              rating: 4.5,
              reviewCount: 210,
              distanceM: null,
              is_placeholder: false,
            },
            reasons: ['Phù hợp khẩu vị của bạn'],
            directions: null,
            maps: null,
          },
          weather: { category: 'mat', temperatureC: 28, fallback: false },
        }),
      });
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('current-suggestion')).toBeVisible();
    await expect(page.getByTestId('placeholder-badge')).toHaveCount(0);
    await expect(page.getByTestId('location-unverified')).toContainText(
      'Quán chưa có tọa độ bản đồ',
    );
  });

  test('K2: renders app-styled placeholder for null/hotlink/404 and renders safe /dishes/ image', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context, HOME_API_SESSION);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(COMPLETED_SETTINGS_PAYLOAD),
      });
    });

    const externalImageRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('random-web.example')) {
        externalImageRequests.push(req.url());
      }
    });

    // 1. Null imageUrl -> styled placeholder
    await page.route('**/api/suggestion?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          suggestion: {
            ...VERIFIED_SUGGESTION.suggestion,
            dish: { id: 'phobo', name: 'Phở bò tái nạm', imageUrl: null },
          },
          weather: VERIFIED_SUGGESTION.weather,
        }),
      });
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    const card = page.getByTestId('current-suggestion');
    await expect(card.getByTestId('dish-visual-placeholder')).toBeVisible();
    await expect(card.getByTestId('dish-visual-photo')).toHaveCount(0);

    // 2. Untrusted external hotlink -> blocked with zero outbound requests
    await page.unroute('**/api/suggestion?*');
    await page.route('**/api/suggestion?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          suggestion: {
            ...VERIFIED_SUGGESTION.suggestion,
            dish: {
              id: 'phobo',
              name: 'Phở bò tái nạm',
              imageUrl: 'https://random-web.example/hotlink.jpg',
            },
          },
          weather: VERIFIED_SUGGESTION.weather,
        }),
      });
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(card.getByTestId('dish-visual-placeholder')).toBeVisible();
    await expect(card.getByTestId('dish-visual-photo')).toHaveCount(0);
    expect(externalImageRequests).toEqual([]);

    // 3. Safe local /dishes/ path renders <img> with proper alt and decoded image
    await page.route('**/dishes/phobo.webp', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
          'base64',
        ),
      });
    });
    await page.unroute('**/api/suggestion?*');
    await page.route('**/api/suggestion?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          suggestion: {
            ...VERIFIED_SUGGESTION.suggestion,
            dish: {
              id: 'phobo',
              name: 'Phở bò tái nạm',
              imageUrl: '/dishes/phobo.webp',
            },
          },
          weather: VERIFIED_SUGGESTION.weather,
        }),
      });
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    const photoBox = card.getByTestId('dish-visual-photo');
    await expect(photoBox).toBeVisible();
    const img = photoBox.locator('img');
    await expect(img).toHaveAttribute('src', '/dishes/phobo.webp');
    await expect(img).toHaveAttribute('alt', 'Ảnh món Phở bò tái nạm');
    expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

    // 4. Missing local image (404) falls back cleanly via onError to placeholder
    await page.route('**/dishes/missing.webp', async (route) => {
      await route.fulfill({ status: 404, body: 'Not found' });
    });
    await page.unroute('**/api/suggestion?*');
    await page.route('**/api/suggestion?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          suggestion: {
            ...VERIFIED_SUGGESTION.suggestion,
            dish: {
              id: 'phobo',
              name: 'Phở bò tái nạm',
              imageUrl: '/dishes/missing.webp',
            },
          },
          weather: VERIFIED_SUGGESTION.weather,
        }),
      });
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(card.getByTestId('dish-visual-placeholder')).toBeVisible();
    await expect(card.getByTestId('dish-visual-photo')).toHaveCount(0);
  });

  test('L3: displays transparent weather source in suggestion card and hides it when weather is unavailable', async ({
    page,
    context,
  }) => {
    await setMockSupabaseSession(context);
    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(COMPLETED_SETTINGS_PAYLOAD),
      });
    });

    await page.route('**/api/suggestion?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          suggestion: VERIFIED_SUGGESTION.suggestion,
          weather: {
            category: 'mat',
            temperatureC: 30,
            fallback: false,
            condition: 'nang',
            label: 'Nắng',
            anchorName: 'Nhà',
            observedAt: '17:00',
            source: 'current',
          },
        }),
      });
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    const card = page.getByTestId('current-suggestion');
    await expect(card.getByTestId('suggestion-weather-source')).toHaveText(
      'Thời tiết tại Nhà lúc 17:00: Nắng, 30°C',
    );
    await expect(page.getByTestId('live-weather-badge')).toContainText('Nắng · 30°C');

    // Weather unavailable -> omit weather source & badge instead of guessing
    await page.unroute('**/api/suggestion?*');
    await page.route('**/api/suggestion?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          suggestion: {
            ...VERIFIED_SUGGESTION.suggestion,
            reasons: ['Ngày thường: không có kiêng kỵ theo ngày âm lịch.'],
          },
          weather: {
            category: 'mat',
            temperatureC: null,
            fallback: true,
            condition: null,
            label: null,
            anchorName: 'Nhà',
            observedAt: null,
            source: 'fallback',
          },
        }),
      });
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(card.getByTestId('suggestion-weather-source')).toHaveCount(0);
    await expect(page.getByTestId('live-weather-badge')).toHaveCount(0);
  });
});
