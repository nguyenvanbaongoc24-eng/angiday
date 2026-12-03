export type PwaPlatform = 'ios' | 'android' | 'desktop';
export type PwaBrowser = 'safari' | 'ios-other' | 'chrome' | 'other';
export type PwaInstallState =
  | 'installed'
  | 'ios-safari'
  | 'ios-other-browser'
  | 'android-installable'
  | 'desktop';

export type NotificationPermissionState =
  | 'default'
  | 'granted'
  | 'denied'
  | 'unsupported';

export interface PwaEnvInput {
  userAgent: string;
  maxTouchPoints: number;
  displayModeStandalone: boolean;
  navigatorStandalone: boolean;
  hasNotificationApi: boolean;
  notificationPermission: NotificationPermissionState;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
}

export interface PwaEnvironment {
  platform: PwaPlatform;
  browser: PwaBrowser;
  isStandalone: boolean;
  iosVersion: number | null;
  installState: PwaInstallState;
  canRequestPushNow: boolean;
  notificationPermission: NotificationPermissionState;
}

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt: () => Promise<void>;
}

const IOS_UA_RE = /iPhone|iPad|iPod/i;
const MAC_UA_RE = /Macintosh/i;
const ANDROID_UA_RE = /Android/i;
const IOS_NON_SAFARI_RE = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|FBAN|FBAV|Instagram|Line\/|Zalo/i;
const SAFARI_RE = /Safari/i;
const CHROME_RE = /Chrome|Chromium/i;
const IOS_VERSION_RE = /OS (\d+)_(\d+)/i;

export function parseIosVersion(userAgent: string): number | null {
  const match = userAgent.match(IOS_VERSION_RE);
  if (!match) return null;
  const major = Number.parseInt(match[1] ?? '0', 10);
  const minor = Number.parseInt(match[2] ?? '0', 10);
  if (Number.isNaN(major) || Number.isNaN(minor)) return null;
  return major + minor / 10;
}

export function detectPwaEnvironment(input: PwaEnvInput): PwaEnvironment {
  const ua = input.userAgent;
  const isIpadOsDesktopUa = MAC_UA_RE.test(ua) && input.maxTouchPoints > 1;
  const isIos = IOS_UA_RE.test(ua) || isIpadOsDesktopUa;
  const isAndroid = !isIos && ANDROID_UA_RE.test(ua);
  const platform: PwaPlatform = isIos ? 'ios' : isAndroid ? 'android' : 'desktop';

  let browser: PwaBrowser = 'other';
  if (isIos) {
    if (IOS_NON_SAFARI_RE.test(ua)) {
      browser = 'ios-other';
    } else if (SAFARI_RE.test(ua)) {
      browser = 'safari';
    } else {
      browser = 'ios-other';
    }
  } else if (CHROME_RE.test(ua)) {
    browser = 'chrome';
  } else if (SAFARI_RE.test(ua)) {
    browser = 'safari';
  }

  const isStandalone = Boolean(
    input.displayModeStandalone || input.navigatorStandalone,
  );
  const iosVersion = isIos ? parseIosVersion(ua) : null;

  let installState: PwaInstallState;
  if (isStandalone) {
    installState = 'installed';
  } else if (isIos) {
    installState = browser === 'safari' ? 'ios-safari' : 'ios-other-browser';
  } else if (isAndroid) {
    installState = 'android-installable';
  } else {
    installState = 'desktop';
  }

  const supportsWebPushApis =
    input.hasNotificationApi && input.hasServiceWorker && input.hasPushManager;
  const iosPushEligible =
    !isIos || (isStandalone && (iosVersion === null || iosVersion >= 16.4));
  const canRequestPushNow = supportsWebPushApis && iosPushEligible;

  return {
    platform,
    browser,
    isStandalone,
    iosVersion,
    installState,
    canRequestPushNow,
    notificationPermission: input.hasNotificationApi
      ? input.notificationPermission
      : 'unsupported',
  };
}

export function readBrowserPwaEnv(): PwaEnvironment {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return detectPwaEnvironment({
      userAgent: '',
      maxTouchPoints: 0,
      displayModeStandalone: false,
      navigatorStandalone: false,
      hasNotificationApi: false,
      notificationPermission: 'unsupported',
      hasServiceWorker: false,
      hasPushManager: false,
    });
  }

  const displayModeStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const navWithStandalone = navigator as Navigator & { standalone?: boolean };
  const navigatorStandalone = Boolean(navWithStandalone.standalone);
  const hasNotificationApi = 'Notification' in window;
  const notificationPermission: NotificationPermissionState = hasNotificationApi
    ? window.Notification.permission
    : 'unsupported';

  return detectPwaEnvironment({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    displayModeStandalone,
    navigatorStandalone,
    hasNotificationApi,
    notificationPermission,
    hasServiceWorker: 'serviceWorker' in navigator,
    hasPushManager: 'PushManager' in window,
  });
}
