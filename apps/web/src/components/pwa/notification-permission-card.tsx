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
  Send,
  ShieldCheck,
  XCircle,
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
  'Ứng dụng không tìm thấy khóa VAPID công khai (có thể do đang giữ bản cũ). Hãy cài lại ứng dụng; nếu vẫn lỗi thì thông báo đẩy trên máy chủ hiện chưa cấu hình, liên hệ quản trị.';

function formatPushErrorCopy(result: Extract<PushSyncResult, { ok: false }>): string {
  if (result.code === 'missing_vapid') {
    return MISSING_VAPID_COPY;
  }
  return result.errorMessage;
}

interface DiagnosticRow {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  remediation?: string;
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
  const [testBusy, setTestBusy] = React.useState(false);
  const [diagLoading, setDiagLoading] = React.useState(false);
  const [swReady, setSwReady] = React.useState(false);
  const [deviceSubscribed, setDeviceSubscribed] = React.useState(false);
  const [serverSubCount, setServerSubCount] = React.useState<number | null>(null);
  const [serverStatusError, setServerStatusError] = React.useState<string | null>(null);
  const [subscribed, setSubscribed] = React.useState(false);
  const [pushError, setPushError] = React.useState<string | null>(null);
  const [testFeedback, setTestFeedback] = React.useState<{
    tone: 'success' | 'warn';
    message: string;
  } | null>(null);
  const [deferred, setDeferred] = React.useState(false);
  const [mealTimes, setMealTimes] = React.useState(
    DEFAULT_SETTINGS_BUNDLE.settings.mealTimes,
  );
  const [leadMinutes, setLeadMinutes] = React.useState<LeadMinutes>(
    DEFAULT_SETTINGS_BUNDLE.settings.leadMinutes,
  );
  const [hasUserSchedule, setHasUserSchedule] = React.useState(false);
  const toast = useToast();

  const refreshDiagnostics = React.useCallback(
    async (options: { resync?: boolean } = {}) => {
      if (overridePermission) return;
      setDiagLoading(true);
      try {
        const detected = readBrowserPwaEnv();
        setEnv(detected);
        setPermission(detected.notificationPermission);

        const [ready, currentSub] = await Promise.all([
          pushService.isServiceWorkerReady
            ? pushService.isServiceWorkerReady().catch(() => false)
            : Promise.resolve(false),
          detected.notificationPermission === 'granted'
            ? pushService.getCurrentSubscription().catch(() => null)
            : Promise.resolve(null),
        ]);
        setSwReady(ready);
        const hasDeviceSub = Boolean(currentSub);
        setDeviceSubscribed(hasDeviceSub);

        if (options.resync && hasDeviceSub && isAuthenticated) {
          const sync = await pushService.resyncForCurrentUser().catch(() => ({
            ok: false as const,
            code: 'server_error' as const,
            errorMessage: 'Không thể đồng bộ đăng ký push với máy chủ.',
          }));
          if (sync.ok) {
            setSubscribed(sync.subscribed);
          } else {
            setSubscribed(false);
            setPushError(formatPushErrorCopy(sync));
          }
        }

        if (isAuthenticated && pushService.getServerStatus) {
          const status = await pushService.getServerStatus();
          if (status.ok) {
            setServerSubCount(status.subscriptionCount);
            setServerStatusError(null);
            if (!options.resync) {
              setSubscribed(hasDeviceSub && status.subscriptionCount > 0);
            } else if (status.subscriptionCount > 0 && hasDeviceSub) {
              setSubscribed(true);
            }
          } else {
            setServerSubCount(0);
            setServerStatusError(status.errorMessage);
            if (!options.resync) setSubscribed(false);
          }
        } else {
          setServerSubCount(0);
          setServerStatusError(null);
          setSubscribed(false);
        }
      } finally {
        setDiagLoading(false);
      }
    },
    [overridePermission, pushService, isAuthenticated],
  );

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
    if (overridePermission) return;
    void refreshDiagnostics({ resync: true });
  }, [overridePermission, refreshDiagnostics]);

  // Re-bind existing browser push subscription when user switches account on the same device.
  React.useEffect(() => {
    if (overridePermission) return;
    const handleAuthChange = () => {
      void refreshDiagnostics({ resync: true });
    };
    window.addEventListener('angiday-auth-change', handleAuthChange);
    return () => {
      window.removeEventListener('angiday-auth-change', handleAuthChange);
    };
  }, [overridePermission, refreshDiagnostics]);

  const effectivePermission = overridePermission ?? permission;
  const requiresIosInstall =
    overrideRequireIosInstall ??
    Boolean(env && env.platform === 'ios' && !env.isStandalone);
  const isIos = env?.platform === 'ios';

  const handleSubscribe = async () => {
    if (overridePermission) return;
    setPushBusy(true);
    setPushError(null);
    setTestFeedback(null);
    try {
      const result = await pushService.subscribe();
      if (result.ok) {
        setSubscribed(true);
        setDeviceSubscribed(true);
        toast.show('Đã đăng ký nhận thông báo đẩy cho tài khoản này.', 'success');
        await refreshDiagnostics({ resync: false });
      } else {
        const msg = formatPushErrorCopy(result);
        setPushError(msg);
        toast.show(msg, 'warn');
        await refreshDiagnostics({ resync: false });
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleUnsubscribe = async () => {
    if (overridePermission) return;
    setPushBusy(true);
    setPushError(null);
    setTestFeedback(null);
    try {
      const result = await pushService.unsubscribe();
      if (result.ok) {
        setSubscribed(false);
        setDeviceSubscribed(false);
        toast.show('Đã hủy đăng ký thông báo đẩy trên thiết bị này.', 'info');
        await refreshDiagnostics({ resync: false });
      } else {
        const remaining = await pushService.getCurrentSubscription();
        setDeviceSubscribed(Boolean(remaining));
        setSubscribed(Boolean(remaining));
        setPushError(result.errorMessage);
        toast.show(result.errorMessage, 'warn');
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    if (overridePermission) return;
    setTestBusy(true);
    setTestFeedback(null);
    setPushError(null);
    try {
      if (!pushService.sendTestNotification) {
        const msg = 'Chức năng gửi thông báo thử chưa khả dụng.';
        setTestFeedback({ tone: 'warn', message: msg });
        toast.show(msg, 'warn');
        return;
      }
      const result = await pushService.sendTestNotification();
      if (result.ok) {
        setTestFeedback({ tone: 'success', message: result.message });
        toast.show(result.message, 'success');
        if (result.expired > 0) {
          await refreshDiagnostics({ resync: false });
        }
      } else {
        setTestFeedback({ tone: 'warn', message: result.errorMessage });
        toast.show(result.errorMessage, 'warn');
        if (result.code === 'expired' || result.code === 'no_subscription') {
          setSubscribed(false);
          await refreshDiagnostics({ resync: false });
        }
      }
    } finally {
      setTestBusy(false);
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
    setTestFeedback(null);
    try {
      const result = await window.Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        const subResult = await pushService.subscribe();
        if (subResult.ok) {
          setSubscribed(true);
          setDeviceSubscribed(true);
          toast.show('Đã bật và đăng ký thông báo gợi ý bữa ăn.', 'success');
        } else {
          const msg = formatPushErrorCopy(subResult);
          setPushError(msg);
          toast.show(msg, 'warn');
        }
        await refreshDiagnostics({ resync: false });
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

  const canSendTestPush =
    !overridePermission &&
    isAuthenticated &&
    (subscribed || (serverSubCount ?? 0) > 0);

  const diagnosticRows = React.useMemo<DiagnosticRow[]>(() => {
    const permPassed = effectivePermission === 'granted';
    let permRemediation: string | undefined;
    if (!permPassed) {
      if (requiresIosInstall) {
        permRemediation =
          'Trên iOS: mở Angiday từ biểu tượng trên Màn hình chính (không mở trong tab Safari).';
      } else if (effectivePermission === 'denied') {
        permRemediation =
          'Mở Cài đặt trang web (biểu tượng ổ khóa trên thanh địa chỉ) → Thông báo → Cho phép, rồi tải lại trang.';
      } else if (effectivePermission === 'unsupported') {
        permRemediation = isIos
          ? 'Trên iOS 16.4+: thêm vào Màn hình chính rồi mở từ biểu tượng Màn hình chính; nếu vẫn lỗi hãy xóa và thêm lại ứng dụng.'
          : 'Dùng Chrome trên Android hoặc Safari (iOS 16.4+) từ Màn hình chính.';
      } else {
        permRemediation = 'Bấm nút "Bật thông báo gợi ý" bên dưới và chọn Cho phép.';
      }
    }

    const swRemediation = !swReady
      ? isIos
        ? 'Mở Angiday từ biểu tượng Màn hình chính; nếu vẫn chưa sẵn sàng hãy xóa và thêm lại ứng dụng.'
        : 'Hãy tải lại trang; nếu vẫn lỗi hãy đóng ứng dụng và cài lại ứng dụng.'
      : undefined;

    let deviceRemediation: string | undefined;
    if (!deviceSubscribed) {
      if (vapidMissing) {
        deviceRemediation =
          'Bản ứng dụng hiện thiếu khóa VAPID công khai. Hãy cài lại ứng dụng để tải bản mới nhất.';
      } else if (isIos) {
        deviceRemediation =
          'Mở từ biểu tượng Màn hình chính rồi bấm "Đăng ký nhận thông báo đẩy"; nếu vẫn lỗi hãy xóa và thêm lại ứng dụng.';
      } else if (!permPassed) {
        deviceRemediation = 'Cấp quyền thông báo ở bước 1 trước, sau đó đăng ký thiết bị.';
      } else {
        deviceRemediation =
          'Bấm nút "Đăng ký nhận thông báo đẩy" bên dưới để tạo đăng ký push cho thiết bị này.';
      }
    }

    const serverPassed = isAuthenticated && (serverSubCount ?? 0) > 0;
    let serverDetail = 'Chưa lưu thiết bị nào';
    let serverRemediation: string | undefined;
    if (!isAuthenticated) {
      serverDetail = 'Chưa đăng nhập';
      serverRemediation =
        'Hãy đăng nhập tài khoản Angiday trước, rồi bấm "Đăng ký nhận thông báo đẩy".';
    } else if (serverPassed) {
      serverDetail = `Đã lưu (${serverSubCount} thiết bị)`;
    } else if (serverStatusError) {
      serverDetail = 'Chưa kiểm tra được';
      serverRemediation = `${serverStatusError} Hãy bấm "Kiểm tra lại".`;
    } else {
      serverDetail = '0 thiết bị trên máy chủ';
      serverRemediation = deviceSubscribed
        ? 'Thiết bị đã có đăng ký cục bộ nhưng máy chủ chưa nhận. Hãy bấm "Đăng ký lại cho tài khoản này".'
        : 'Hoàn tất bước đăng ký ở trên để lưu thiết bị lên máy chủ.';
    }

    return [
      {
        id: 'permission',
        label: 'Quyền thông báo của trình duyệt',
        passed: permPassed,
        detail: permPassed
          ? 'Đã cho phép'
          : effectivePermission === 'denied'
            ? 'Đang bị chặn'
            : effectivePermission === 'unsupported'
              ? 'Chưa hỗ trợ'
              : 'Chưa cấp quyền',
        remediation: permRemediation,
      },
      {
        id: 'service-worker',
        label: 'Service worker đã sẵn sàng',
        passed: swReady,
        detail: swReady ? 'Đang hoạt động' : 'Chưa sẵn sàng',
        remediation: swRemediation,
      },
      {
        id: 'device-subscription',
        label: 'Đã có đăng ký push trên thiết bị này',
        passed: deviceSubscribed,
        detail: deviceSubscribed ? 'Đã đăng ký trên trình duyệt' : 'Chưa có đăng ký',
        remediation: deviceRemediation,
      },
      {
        id: 'server-subscription',
        label: 'Máy chủ đã lưu đăng ký',
        passed: serverPassed,
        detail: serverDetail,
        remediation: serverRemediation,
      },
    ];
  }, [
    effectivePermission,
    requiresIosInstall,
    isIos,
    swReady,
    deviceSubscribed,
    vapidMissing,
    isAuthenticated,
    serverSubCount,
    serverStatusError,
  ]);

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

  const allFourReady = overridePermission
    ? overridePermission === 'granted'
    : diagnosticRows.every((row) => row.passed);

  const statusBadge = allFourReady
    ? {
        label: 'Sẵn sàng nhận thông báo',
        className: 'border-good/40 bg-good/10 text-good',
      }
    : effectivePermission === 'granted'
      ? {
          label: 'Cần hoàn tất đăng ký',
          className: 'border-warn/40 bg-warn/10 text-warn',
        }
      : effectivePermission === 'denied'
        ? {
            label: 'Đang chặn',
            className: 'border-warn/40 bg-warn/10 text-warn',
          }
        : effectivePermission === 'unsupported'
          ? {
              label: 'Chưa hỗ trợ',
              className: 'border-line bg-surface-2 text-muted',
            }
          : {
              label: 'Chưa bật',
              className: 'border-line bg-surface-2 text-muted',
            };

  return (
    <Card className={className} data-notification-state={effectivePermission}>
      <CardHeader>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              data-testid="push-status-badge"
              className={`inline-flex w-fit max-w-full rounded-full border px-2.5 py-1 text-xs font-medium ${statusBadge.className}`}
            >
              {statusBadge.label}
            </span>
          </div>
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              {allFourReady ? (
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

        {!overridePermission ? (
          <section
            aria-label="Trạng thái thông báo"
            data-testid="push-status-checklist"
            className="space-y-2.5 rounded-xl border border-line bg-surface-2/50 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-fg">
                Trạng thái thông báo
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={diagLoading}
                onClick={() => void refreshDiagnostics({ resync: false })}
                data-testid="refresh-push-status-button"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${diagLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {diagLoading ? 'Đang kiểm tra…' : 'Kiểm tra lại'}
              </Button>
            </div>
            <ul className="space-y-2">
              {diagnosticRows.map((row) => (
                <li
                  key={row.id}
                  data-testid={`push-status-row-${row.id}`}
                  data-status={row.passed ? 'pass' : 'fail'}
                  className="rounded-lg border border-line/70 bg-surface p-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex items-start gap-2 font-medium text-fg">
                      {row.passed ? (
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-good"
                          aria-hidden="true"
                        />
                      ) : (
                        <XCircle
                          className="mt-0.5 h-4 w-4 shrink-0 text-warn"
                          aria-hidden="true"
                        />
                      )}
                      <span>{row.label}</span>
                    </span>
                    <span
                      className={`shrink-0 font-medium ${
                        row.passed ? 'text-good' : 'text-warn'
                      }`}
                    >
                      {row.passed ? 'Đạt' : 'Chưa đạt'}
                    </span>
                  </div>
                  <p className="mt-1 pl-6 text-muted">{row.detail}</p>
                  {row.remediation ? (
                    <p
                      data-testid={`push-status-help-${row.id}`}
                      className="mt-1 pl-6 leading-relaxed text-fg/90"
                    >
                      Hướng xử lý: {row.remediation}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {vapidMissing ? (
          <div
            data-testid="vapid-missing-notice"
            className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-xs leading-relaxed text-fg"
          >
            {MISSING_VAPID_COPY}
          </div>
        ) : null}

        {pushError ? (
          <div
            role="alert"
            data-testid="push-error-alert"
            className="rounded-xl border border-bad/40 bg-bad/10 p-3 text-xs font-medium leading-relaxed text-bad"
          >
            {pushError}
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

            {testFeedback ? (
              <p
                role="status"
                data-testid="push-test-feedback"
                className={`text-xs font-medium ${
                  testFeedback.tone === 'success' ? 'text-good' : 'text-warn'
                }`}
              >
                {testFeedback.message}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              {canSendTestPush ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={testBusy || pushBusy}
                  onClick={handleSendTestPush}
                  data-testid="send-test-push-button"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  {testBusy ? 'Đang gửi thử…' : 'Gửi thông báo thử cho thiết bị này'}
                </Button>
              ) : null}
              {subscribed ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={pushBusy || testBusy}
                    onClick={handleSubscribe}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Đăng ký lại cho tài khoản này
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={pushBusy || testBusy}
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
                  disabled={pushBusy || testBusy}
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

        {canSendTestPush && effectivePermission !== 'granted' ? (
          <div className="space-y-2 rounded-xl border border-line bg-surface-2/60 p-3.5 text-sm">
            <p className="text-xs text-muted">
              Tài khoản của bạn đã có thiết bị đăng ký trên máy chủ. Bạn có thể gửi thử thông báo ngay:
            </p>
            {testFeedback ? (
              <p
                role="status"
                data-testid="push-test-feedback"
                className={`text-xs font-medium ${
                  testFeedback.tone === 'success' ? 'text-good' : 'text-warn'
                }`}
              >
                {testFeedback.message}
              </p>
            ) : null}
            <Button
              type="button"
              size="sm"
              disabled={testBusy || pushBusy}
              onClick={handleSendTestPush}
              data-testid="send-test-push-button"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {testBusy ? 'Đang gửi thử…' : 'Gửi thông báo thử cho thiết bị này'}
            </Button>
          </div>
        ) : null}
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
