import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const IOS_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36';

test.describe('A2.2 PWA shell, manifest, and install guidance', () => {
  test('serves valid PWA manifest, icons, meta tags, and registers service worker', async ({
    page,
    request,
  }) => {
    await page.goto('/install', { waitUntil: 'networkidle' });

    // Head metadata required for PWA installability
    await expect(
      page.locator('link[rel="manifest"][href="/manifest.webmanifest"]'),
    ).toHaveCount(1);
    await expect(
      page.locator('link[rel="apple-touch-icon"]'),
    ).toHaveCount(1);
    expect(await page.locator('meta[name="theme-color"]').count()).toBeGreaterThanOrEqual(1);

    // Manifest JSON validation
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.short_name).toBe('Angiday');
    expect(manifest.start_url).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(
      manifest.icons.some(
        (icon: { sizes: string }) => icon.sizes === '192x192',
      ),
    ).toBe(true);
    expect(
      manifest.icons.some(
        (icon: { sizes: string; purpose?: string }) =>
          icon.sizes === '512x512' && icon.purpose === 'maskable',
      ),
    ).toBe(true);

    // All icon assets and sw.js are reachable
    for (const icon of manifest.icons as Array<{ src: string }>) {
      const iconRes = await request.get(icon.src);
      expect(iconRes.status(), icon.src).toBe(200);
      expect((await iconRes.body()).byteLength).toBeGreaterThan(100);
    }
    const appleRes = await request.get('/icons/apple-touch-icon.png');
    expect(appleRes.status()).toBe(200);

    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);

    // Service worker registers cleanly
    const swRegistered = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const reg = await navigator.serviceWorker.ready;
      return Boolean(reg && reg.active);
    });
    expect(swRegistered).toBe(true);
  });

  test('detects iOS Safari browser vs iOS installed standalone mode on /install', async ({
    browser,
  }) => {
    // 1. iOS Safari (not installed)
    const iosContext = await browser.newContext({
      userAgent: IOS_SAFARI_UA,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    const iosPage = await iosContext.newPage();
    await iosPage.goto('/install', { waitUntil: 'networkidle' });

    const iosCard = iosPage.locator('[data-pwa-state="ios-safari"]');
    await expect(iosCard).toBeVisible();
    await expect(
      iosCard.getByText('Cài Angiday trên iPhone / iPad'),
    ).toBeVisible();
    await expect(
      iosCard.getByText(/Thêm vào Màn hình chính/),
    ).toBeVisible();
    await expect(
      iosPage.getByText('Cần thêm vào Màn hình chính trước trên iOS'),
    ).toBeVisible();
    await iosContext.close();

    // 2. iOS Installed Standalone PWA
    const standaloneContext = await browser.newContext({
      userAgent: IOS_SAFARI_UA,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    await standaloneContext.addInitScript(() => {
      Object.defineProperty(window.navigator, 'standalone', {
        value: true,
        configurable: true,
      });
      if ('Notification' in window) {
        Object.defineProperty(window.Notification, 'permission', {
          value: 'default',
          configurable: true,
        });
      }
    });
    const standalonePage = await standaloneContext.newPage();
    await standalonePage.goto('/install', { waitUntil: 'networkidle' });

    const installedCard = standalonePage.locator('[data-pwa-state="installed"]');
    await expect(installedCard).toBeVisible();
    await expect(
      installedCard.getByText('Đã cài trên Màn hình chính'),
    ).toBeVisible();
    await expect(
      standalonePage.getByRole('button', { name: 'Bật thông báo gợi ý' }),
    ).toBeVisible();
    await standaloneContext.close();
  });

  test('detects Android Chrome on /install', async ({ browser }) => {
    const androidContext = await browser.newContext({
      userAgent: ANDROID_CHROME_UA,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    await androidContext.addInitScript(() => {
      if ('Notification' in window) {
        Object.defineProperty(window.Notification, 'permission', {
          value: 'default',
          configurable: true,
        });
      }
    });
    const page = await androidContext.newPage();
    await page.goto('/install', { waitUntil: 'networkidle' });

    await expect(
      page.locator('[data-pwa-state="android-installable"]'),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Bật thông báo gợi ý' }),
    ).toBeVisible();
    await androidContext.close();
  });

  test('passes axe-core and zero horizontal overflow at 360px and 1280px in dark & light', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });

    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 860 });
      await page.goto('/install', { waitUntil: 'networkidle' });

      for (const theme of ['dark', 'light'] as const) {
        await page.evaluate((t) => {
          document.documentElement.setAttribute('data-theme', t);
        }, theme);

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflow, `overflow at ${width}px ${theme}`).toBe(false);

        const axe = await new AxeBuilder({ page }).analyze();
        const blocking = axe.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical',
        );
        expect(blocking, `axe violations at ${width}px ${theme}`).toEqual([]);
      }
    }
  });
});

test.describe('A5.2 Landing / Welcome page (/welcome)', () => {
  test('renders honest copy, zero data-collection forms, key links, and passes axe at 360/390/768/1280px in dark & light', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    await page.emulateMedia({ reducedMotion: 'reduce' });

    for (const width of [360, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 860 });
      await page.goto('/welcome', { waitUntil: 'networkidle' });

      if (width === 390) {
        await expect(
          page.getByRole('heading', { level: 1 }),
        ).toContainText('hôm nay ăn gì');
        await expect(page.locator('form')).toHaveCount(0);
        await expect(page.locator('input')).toHaveCount(0);
        await expect(
          page.getByRole('link', { name: /Đăng nhập \/ Tạo tài khoản/i }),
        ).toHaveAttribute('href', '/login');
        await expect(
          page.getByRole('link', { name: /Xem hướng dẫn cài PWA/i }),
        ).toHaveAttribute('href', '/install');
        await expect(
          page.getByText(/thông báo tiêu chuẩn của hệ điều hành/i),
        ).toBeVisible();
      }

      for (const theme of ['dark', 'light'] as const) {
        await page.evaluate((t) => {
          document.documentElement.setAttribute('data-theme', t);
        }, theme);

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflow, `/welcome overflow at ${width}px ${theme}`).toBe(
          false,
        );

        const axe = await new AxeBuilder({ page }).analyze();
        const blocking = axe.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical',
        );
        expect(
          blocking,
          `/welcome axe violations at ${width}px ${theme}`,
        ).toEqual([]);
      }
    }

    expect(consoleErrors, 'zero console/page errors on /welcome').toEqual([]);
  });
});
