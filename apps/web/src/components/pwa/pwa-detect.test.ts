import { describe, expect, it } from 'vitest';
import { detectPwaEnvironment, parseIosVersion } from './pwa-detect';

const BASE = {
  maxTouchPoints: 0,
  displayModeStandalone: false,
  navigatorStandalone: false,
  hasNotificationApi: true,
  notificationPermission: 'default' as const,
  hasServiceWorker: true,
  hasPushManager: true,
};

describe('detectPwaEnvironment', () => {
  it('detects iOS Safari browser (not installed) and blocks immediate push', () => {
    const env = detectPwaEnvironment({
      ...BASE,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
      maxTouchPoints: 5,
    });

    expect(env.platform).toBe('ios');
    expect(env.browser).toBe('safari');
    expect(env.isStandalone).toBe(false);
    expect(env.iosVersion).toBe(17.4);
    expect(env.installState).toBe('ios-safari');
    expect(env.canRequestPushNow).toBe(false);
  });

  it('detects iOS installed standalone PWA (iOS 16.4+) and allows push', () => {
    const env = detectPwaEnvironment({
      ...BASE,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
      maxTouchPoints: 5,
      navigatorStandalone: true,
    });

    expect(env.platform).toBe('ios');
    expect(env.isStandalone).toBe(true);
    expect(env.installState).toBe('installed');
    expect(env.canRequestPushNow).toBe(true);
  });

  it('detects iOS Chrome as ios-other-browser', () => {
    const env = detectPwaEnvironment({
      ...BASE,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1',
      maxTouchPoints: 5,
    });

    expect(env.platform).toBe('ios');
    expect(env.browser).toBe('ios-other');
    expect(env.installState).toBe('ios-other-browser');
    expect(env.canRequestPushNow).toBe(false);
  });

  it('detects iPadOS desktop-class Safari via maxTouchPoints', () => {
    const env = detectPwaEnvironment({
      ...BASE,
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      maxTouchPoints: 5,
    });

    expect(env.platform).toBe('ios');
    expect(env.installState).toBe('ios-safari');
  });

  it('detects Android Chrome as android-installable with push enabled', () => {
    const env = detectPwaEnvironment({
      ...BASE,
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
      maxTouchPoints: 5,
    });

    expect(env.platform).toBe('android');
    expect(env.browser).toBe('chrome');
    expect(env.installState).toBe('android-installable');
    expect(env.canRequestPushNow).toBe(true);
  });

  it('detects installed standalone mode via display-mode media query', () => {
    const env = detectPwaEnvironment({
      ...BASE,
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
      displayModeStandalone: true,
    });

    expect(env.isStandalone).toBe(true);
    expect(env.installState).toBe('installed');
  });

  it('returns unsupported when Notification API is absent', () => {
    const env = detectPwaEnvironment({
      ...BASE,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/125.0.0.0',
      hasNotificationApi: false,
    });

    expect(env.notificationPermission).toBe('unsupported');
    expect(env.canRequestPushNow).toBe(false);
  });

  it('parses iOS versions cleanly', () => {
    expect(parseIosVersion('iPhone OS 16_4 like Mac OS X')).toBe(16.4);
    expect(parseIosVersion('Android 14')).toBeNull();
  });
});
