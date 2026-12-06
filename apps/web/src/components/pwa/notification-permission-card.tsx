'use client';

import * as React from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Clock3,
  Info,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS_BUNDLE,
  type LeadMinutes,
} from '../settings/settings-contract';
import { settingsRepository } from '../settings/settings-repository';
import { Button, Card, CardContent, CardHeader, CardTitle, Toast, useToast } from '../ui';
import {
  defaultPushSubscriptionService,
  type PushSubscriptionService,
  type PushSyncResult,
} from './push-subscription-service';
import {
  type NotificationPermissionState,
  type PwaEnvironment,
  readBrowserPwaEnv,
} from './pwa-detect';

export interface NotificationPermissionCardProps {
  /** Optional override for /design preview and deterministic e2e testing. */
  overridePermission?: NotificationPermissionState;
  /** Simulate iOS browser before installing to Home Screen. */
  overrideRequireIosInstall?: boolean;
  /** Optional callback after permission is granted (hook for C2.3 push subscribe). */
  onPermissionGranted?: () => void;
  /** Injectable Web Push subscription service behind interface (A4.3). */
  pushService?: PushSubscriptionService;
  /** Whether the visitor has an active session cookie (avoids unauthenticated 401 settings fetch). */
  isAuthenticated?: boolean;
  className?: string;
}

const MISSING_VAPID_COPY =
  'Thông báo đẩy trên máy chủ hiện chưa cấu hình, liên hệ quản trị để kích hoạt khóa VAPID công khai.';

function formatPushErrorCopy(result: Extract<PushSyncResult, { ok: false }>): string {
  if (result.code === 'missing_vapid') {
    return MISSING_VAPID_COPY;
  }
  return result.errorMessage;
}

export function NotificationPermissionCard({
  overridePermission,
  overrideRequireIosInstall,
  onPermissionGranted,
  pushService = defaultPushSubscriptionService,
  isAuthenticated = false,
  className,
}: NotificationPermissionCardProps) {
  const [env, setEnv] = React.useState<PwaEnvironment | null>(null);
  const [permission, setPermission] = React.useState<NotificationPermissionState>('default');
  const [requesting, setRequesting] = React.useState(false);
  const [pushBusy, setPushBusy] = React.useState(false);
  const [subscribed, setSubscribed] = React.useState(false);
  const [pushError, setPushError] = React.useState<string | null>(null);
  const [deferred, setDeferred] = React.useState(false);
  const [mealTimes, setMealTimes] = React.useState(
    DEFAULT_SETTINGS_BUNDLE.settings.mealTimes,
  );
  const [leadMinutes, setLeadMinutes] = React.useState<LeadMinutes>(
    DEFAULT_SETTINGS_BUNDLE.settings.leadMinutes,
  );
  const [hasUserSchedule, setHasUserSchedule] = React.useState(false);
  const toast = useToast();

  React.useEffect(() => {
    if (overridePermission || !isAuthenticated) return;
    let active = true;
    settingsRepository
      .loadAsync()
      .then((saved) => {
        if (!active) return;
        setMealTimes(saved.settings.mealTimes);
        setLeadMinutes(saved.settings.leadMinutes);
        setHasUserSchedule(true);
      })
      .catch(() => {
        // Keep defaults for unauthenticated visitors or transient errors.
      });
    return () => {
      active = false;
    };
  }, [overridePermission, isAuthenticated]);

  React.useEffect(() => {
    const detected = readBrowserPwaEnv();
    setEnv(detected);
    setPermission(detected.notificationPermission);

    if (detected.notificationPermission === 'granted' && !overridePermission) {
      pushService
        .getCurrentSubscription()
        .then(async (sub) => {
          if (!sub) {
            setSubscribed(false);
            return;
          }
          // Re-bind existing device subscription to current signed-in user on mount.
          const sync = await pushService.resyncForCurrentUser();
          setSubscribed(sync.ok ? sync.subscribed : false);
        })
        .catch(() => {
          setSubscribed(false);
        });
    }
  }, [overridePermission, pushService]);

  // Re-bind existing browser push subscription when user switches account on the same device.
  React.useEffect(() => {
    if (overridePermission) return;
    const handleAuthChange = () => {
      pushService
        .resyncForCurrentUser()
        .then((result) => {
          if (result.ok) setSubscribed(result.subscribed);
        })
        .catch(() => {
          // Non-fatal background resync.
        });
    };
    window.addEventListener('angiday-auth-change', handleAuthChange);
    return () => {
      window.removeEventListener('angiday-auth-change', handleAuthChange);
    };
  }, [overridePermission, pushService]);

  const effectivePermission = overridePermission ?? permission;
  const requiresIosInstall =
    overrideRequireIosInstall ??
    Boolean(env && env.platform === 'ios' && !env.isStandalone);

  const handleSubscribe = async () => {
    if (overridePermission) return;
    setPushBusy(true);
    setPushError(null);
    try {
      const result = await pushService.subscribe();
      if (result.ok) {
        setSubscribed(true);
        toast.show('Đã đăng ký nhận thông báo đẩy cho tài khoản này.', 'success');
      } else {
        const msg = formatPushErrorCopy(result);
        setPushError(msg);
        toast.show(msg, 'warn');
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleUnsubscribe = async () => {
    if (overridePermission) return;
    setPushBusy(true);
    setPushError(null);
    try {
      const result = await pushService.unsubscribe();
      if (result.ok) {
        setSubscribed(false);
        toast.show('Đã hủy đăng ký thông báo đẩy trên thiết bị này.', 'info');
      } else {
        const remaining = await pushService.getCurrentSubscription();
        setSubscribed(Boolean(remaining));
        setPushError(result.errorMessage);
        toast.show(result.errorMessage, 'warn');
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleRequestPermission = async () => {
    if (overridePermission) {
      toast.show(
        'Ở bản thật, trình duyệt sẽ hiện hộp thoại xin quyền thông báo ngay sau bước này.',
        'info',
      );
      return;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return;
    }

    setRequesting(true);
    setPushError(null);
    try {
      const result = await window.Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        const subResult = await pushService.subscribe();
        if (subResult.ok) {
          setSubscribed(true);
          toast.show('Đã bật và đăng ký thông báo gợi ý bữa ăn.', 'success');
        } else {
          const msg = formatPushErrorCopy(subResult);
          setPushError(msg);
          toast.show(msg, 'warn');
        }
        onPermissionGranted?.();
      } else if (result === 'denied') {
        toast.show('Bạn đã tắt quyền thông báo cho Angiday.', 'warn');
      }
    } finally {
      setRequesting(false);
    }
  };

  const vapidMissing =
    !overridePermission &&
    !(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '').trim();

  const benefits = React.useMemo(
    () => [
      {
        icon: Clock3,
        testId: 'install-schedule-summary',
        text: `Nhắc đúng giờ trước bữa ăn ${leadMinutes} phút (${mealTimes.sang}, ${mealTimes.trua}, ${mealTimes.toi}${hasUserSchedule ? ' theo cài đặt của bạn' : ' hoặc giờ bạn chọn'}).`,
      },
      {
        icon: MapPin,
        testId: undefined,
        text: 'Mỗi thông báo chỉ gồm 1 món cụ thể, 1 quán tốt ở gần và nút chỉ đường.',
      },
      {
        icon: ShieldCheck,
        testId: undefined,
        text: 'Không làm phiền: có chế độ yên lặng và tự tắt nhắc theo từng bữa.',
      },
    ],
    [leadMinutes, mealTimes, hasUserSchedule],
  );

  return (
    <Card className={className} data-notification-state={effectivePermission}>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              {effectivePermission === 'granted' ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-good" aria-hidden="true" />
              ) : effectivePermission === 'denied' ? (
                <BellOff className="h-5 w-5 shrink-0 text-warn" aria-hidden="true" />
              ) : (
                <Bell className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              )}
              Nhận gợi ý đúng giờ trước bữa ăn
            </CardTitle>
            <p className="text-sm text-muted">
              Angiday chỉ xin quyền thông báo sau khi bạn hiểu rõ giá trị nhận được.
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-muted">
            {effectivePermission === 'granted'
              ? 'Đã bật'
              : effectivePermission === 'denied'
                ? 'Đang chặn'
                : effectivePermission === 'unsupported'
                  ? 'Chưa hỗ trợ'
                  : 'Chưa bật'}
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <ul className="space-y-2.5" aria-label="Lợi ích khi bật thông báo">
          {benefits.map(({ icon: Icon, text, testId }) => (
            <li
              key={text}
              data-testid={testId}
              className="flex items-start gap-2.5 text-sm text-fg"
            >
              <Icon
                className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                aria-hidden="true"
              />
              <span>{text}</span>
            </li>
          ))}
        </ul>

        {vapidMissing ? (
          <div
            data-testid="vapid-missing-notice"
            className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-xs leading-relaxed text-fg"
          >
            {MISSING_VAPID_COPY}
          </div>
        ) : null}

        <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-2/60 p-3 text-xs leading-relaxed text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <p>
            Thông báo hệ thống hiển thị theo giao diện chuẩn của iOS và Android. Các chủ đề màn hình khóa trong Angiday chỉ dùng cho màn hình xem trước bên trong ứng dụng.
          </p>
        </div>

        {requiresIosInstall ? (
          <div className="rounded-xl border border-warn/35 bg-warn/10 p-3.5 text-sm">
            <p className="font-medium text-fg">
              Cần thêm vào Màn hình chính trước trên iOS
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Hãy hoàn tất 3 bước ở hướng dẫn phía trên, sau đó mở biểu tượng Angiday từ Màn hình chính để bật thông báo.
            </p>
          </div>
        ) : effectivePermission === 'granted' ? (
          <div className="space-y-3 rounded-xl border border-good/30 bg-good/10 p-3.5 text-sm">
            <div>
              <p className="font-medium text-good">
                {subscribed
                  ? 'Đã bật & đăng ký nhận thông báo đẩy'
                  : 'Thiết bị đã cấp quyền thông báo'}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {subscribed
                  ? 'Angiday sẽ gửi gợi ý theo khung giờ ăn bạn đã cài đặt. Nếu bạn đổi tài khoản trên cùng thiết bị, hãy bấm đăng ký lại để gán thiết bị cho tài khoản hiện tại.'
                  : 'Quyền trình duyệt đã bật nhưng thiết bị chưa đăng ký với máy chủ cho tài khoản hiện tại.'}
              </p>
            </div>

            {pushError ? (
              <p role="alert" className="text-xs font-medium text-bad">
                {pushError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              {subscribed ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={pushBusy}
                    onClick={handleSubscribe}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Đăng ký lại cho tài khoản này
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={pushBusy}
                    onClick={handleUnsubscribe}
                  >
                    <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Hủy đăng ký trên thiết bị
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={pushBusy}
                  onClick={handleSubscribe}
                >
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                  {pushBusy ? 'Đang đăng ký…' : 'Đăng ký nhận thông báo đẩy'}
                </Button>
              )}
            </div>
          </div>
        ) : effectivePermission === 'denied' ? (
          <div className="rounded-xl border border-warn/35 bg-warn/10 p-3.5 text-sm">
            <p className="font-medium text-fg">Trình duyệt đang chặn thông báo</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Để bật lại, hãy mở biểu tượng ổ khóa / Cài đặt trang web trên thanh địa chỉ, chuyển mục Thông báo sang &ldquo;Cho phép&rdquo; rồi tải lại trang.
            </p>
          </div>
        ) : effectivePermission === 'unsupported' ? (
          <div className="rounded-xl border border-line bg-surface-2/60 p-3.5 text-sm">
            <p className="font-medium text-fg">Trình duyệt chưa hỗ trợ Web Push</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Bạn vẫn có thể mở Angiday trực tiếp mỗi bữa ăn. Để nhận thông báo đẩy, hãy dùng Chrome trên Android hoặc Safari (iOS 16.4+) sau khi thêm vào Màn hình chính.
            </p>
          </div>
        ) : deferred ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/60 p-3.5 text-sm">
            <p className="text-xs text-muted">
              Đã tạm bỏ qua. Bạn có thể bật thông báo bất cứ lúc nào trong trang Cài đặt.
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setDeferred(false)}
            >
              Xem lại
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              onClick={handleRequestPermission}
              disabled={requesting}
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {requesting ? 'Đang xin quyền…' : 'Bật thông báo gợi ý'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeferred(true)}
            >
              Để sau
            </Button>
          </div>
        )}
      </CardContent>

      <Toast
        open={toast.open}
        message={toast.message}
        tone={toast.tone}
        onClose={toast.dismiss}
      />
    </Card>
  );
}
