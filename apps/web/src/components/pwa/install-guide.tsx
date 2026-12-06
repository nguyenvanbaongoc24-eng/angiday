'use client';

import * as React from 'react';
import {
  CheckCircle2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  PlusSquare,
  Share,
  Smartphone,
} from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle, Toast, useToast } from '../ui';
import {
  IosStepAddHomeArt,
  IosStepLaunchArt,
  IosStepShareArt,
} from './ios-install-illustrations';
import {
  type BeforeInstallPromptEvent,
  type PwaEnvironment,
  type PwaInstallState,
  readBrowserPwaEnv,
} from './pwa-detect';

export interface InstallGuideProps {
  /** Optional override for /design preview and deterministic e2e testing. */
  overrideState?: PwaInstallState;
  /** Optional override to simulate an active Android beforeinstallprompt event. */
  simulatePromptReady?: boolean;
  /** Callback invoked when the detected or overridden install state changes. */
  onStateDetected?: (env: PwaEnvironment) => void;
  className?: string;
}

const IOS_STEPS = [
  {
    step: 'Bước 1',
    title: 'Nhấn nút Chia sẻ ở thanh dưới Safari',
    detail: 'Biểu tượng hình vuông có mũi tên hướng lên ở giữa thanh công cụ.',
    icon: Share,
    Art: IosStepShareArt,
  },
  {
    step: 'Bước 2',
    title: 'Chọn "Thêm vào Màn hình chính"',
    detail: 'Cuộn xuống danh sách tùy chọn và nhấn vào mục có dấu cộng (+).',
    icon: PlusSquare,
    Art: IosStepAddHomeArt,
  },
  {
    step: 'Bước 3',
    title: 'Nhấn Thêm rồi mở từ Màn hình chính',
    detail: 'Từ lần sau, hãy mở biểu tượng Angiday ngoài Màn hình chính để nhận thông báo bữa ăn.',
    icon: Smartphone,
    Art: IosStepLaunchArt,
  },
] as const;

export function InstallGuide({
  overrideState,
  simulatePromptReady = false,
  onStateDetected,
  className,
}: InstallGuideProps) {
  const [env, setEnv] = React.useState<PwaEnvironment | null>(null);
  const [deferredPrompt, setDeferredPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const [installing, setInstalling] = React.useState(false);
  const [installedJustNow, setInstalledJustNow] = React.useState(false);
  const toast = useToast();
  const showToast = toast.show;

  React.useEffect(() => {
    const detected = readBrowserPwaEnv();
    setEnv(detected);
    onStateDetected?.(detected);

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalledJustNow(true);
      showToast('Đã cài đặt Angiday lên màn hình chính.', 'success');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt,
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [onStateDetected, showToast]);

  const effectiveState: PwaInstallState = installedJustNow
    ? 'installed'
    : (overrideState ?? env?.installState ?? 'desktop');

  const promptAvailable = Boolean(deferredPrompt) || simulatePromptReady;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setInstalledJustNow(true);
          toast.show('Đang hoàn tất cài đặt Angiday…', 'success');
        } else {
          toast.show('Bạn có thể cài đặt lại bất cứ lúc nào.', 'info');
        }
        setDeferredPrompt(null);
      } finally {
        setInstalling(false);
      }
      return;
    }

    if (simulatePromptReady) {
      toast.show(
        'Ở bản thật trên Android Chrome, hộp thoại cài đặt trình duyệt sẽ mở tại đây.',
        'info',
      );
    }
  };

  const handleCopyUrl = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.show('Đã sao chép liên kết. Hãy dán vào Safari.', 'success');
    } catch {
      toast.show('Không thể sao chép tự động. Hãy sao chép từ thanh địa chỉ.', 'warn');
    }
  };

  return (
    <Card className={className} data-pwa-state={effectiveState}>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              {effectiveState === 'installed' ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-good" aria-hidden="true" />
              ) : (
                <Smartphone className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              )}
              {effectiveState === 'installed'
                ? 'Đã cài trên Màn hình chính'
                : effectiveState === 'ios-safari'
                  ? 'Cài Angiday trên iPhone / iPad'
                  : effectiveState === 'ios-other-browser'
                    ? 'Mở bằng Safari để cài Angiday'
                    : 'Cài Angiday lên thiết bị'}
            </CardTitle>
            <p className="text-sm text-muted">
              {effectiveState === 'installed'
                ? 'Angiday đang chạy ở chế độ ứng dụng độc lập, sẵn sàng nhận thông báo gợi ý món đúng giờ.'
                : effectiveState === 'ios-safari'
                  ? 'Trên iOS 16.4+, Apple yêu cầu thêm ứng dụng vào Màn hình chính trước khi bật thông báo.'
                  : effectiveState === 'ios-other-browser'
                    ? 'Trình duyệt hiện tại trên iOS chưa hỗ trợ thêm trực tiếp ứng dụng web. Hãy mở liên kết này bằng Safari.'
                    : 'Cài Angiday để mở nhanh như ứng dụng gốc và nhận gợi ý món trước mỗi bữa theo giờ bạn chọn.'}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-muted">
            {effectiveState === 'installed'
              ? 'Standalone'
              : effectiveState === 'ios-safari'
                ? 'iOS Safari'
                : effectiveState === 'ios-other-browser'
                  ? 'iOS trình duyệt khác'
                  : effectiveState === 'android-installable'
                    ? 'Android'
                    : 'Trình duyệt'}
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {effectiveState === 'installed' && (
          <div className="rounded-xl border border-good/30 bg-good/10 p-3.5 text-sm text-fg">
            <p className="font-medium text-good">Trạng thái ứng dụng: Đã sẵn sàng</p>
            <p className="mt-1 text-muted">
              Bạn đang mở Angiday trực tiếp từ Màn hình chính. Bước tiếp theo là bật thông báo ở bên dưới để nhận gợi ý bữa ăn đúng giờ.
            </p>
          </div>
        )}

        {effectiveState === 'ios-safari' && (
          <ol className="grid gap-3 sm:grid-cols-3" aria-label="Hướng dẫn thêm vào Màn hình chính trên iOS">
            {IOS_STEPS.map(({ step, title, detail, icon: Icon, Art }) => (
              <li
                key={step}
                className="flex flex-col gap-2.5 rounded-xl border border-line bg-surface-2/60 p-3"
              >
                <Art className="h-auto w-full rounded-lg" />
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{step}</span>
                  </div>
                  <p className="text-sm font-semibold text-fg">{title}</p>
                  <p className="text-xs leading-relaxed text-muted">{detail}</p>
                </div>
              </li>
            ))}
          </ol>
        )}

        {effectiveState === 'ios-other-browser' && (
          <div className="space-y-3 rounded-xl border border-line bg-surface-2/60 p-4">
            <div className="flex items-start gap-3">
              <Compass className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <div className="space-y-1 text-sm">
                <p className="font-medium text-fg">
                  Sao chép liên kết và dán vào Safari
                </p>
                <p className="text-xs leading-relaxed text-muted">
                  Sau khi mở trong Safari, nhấn nút Chia sẻ và chọn &ldquo;Thêm vào Màn hình chính&rdquo; để nhận thông báo trên iOS.
                </p>
              </div>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={handleCopyUrl}>
              <Copy className="h-4 w-4" aria-hidden="true" />
              Sao chép liên kết
            </Button>
          </div>
        )}

        {(effectiveState === 'android-installable' ||
          effectiveState === 'desktop') && (
          <div className="space-y-3">
            {promptAvailable ? (
              <div className="flex flex-col gap-3 rounded-xl border border-accent/30 bg-accent/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-fg">
                    Cài nhanh chỉ với một chạm
                  </p>
                  <p className="text-xs text-muted">
                    Nhẹ, không tốn dung lượng kho ứng dụng, mở tức thì từ màn hình chính.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={handleInstallClick}
                  disabled={installing}
                  className="shrink-0"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {installing ? 'Đang mở…' : 'Cài ứng dụng Angiday'}
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-line bg-surface-2/60 p-4 text-sm">
                <div className="flex items-start gap-2.5">
                  <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-medium text-fg">
                      {effectiveState === 'android-installable'
                        ? 'Mở menu trình duyệt (⋮) → "Cài đặt ứng dụng"'
                        : 'Nhấn biểu tượng cài đặt trên thanh địa chỉ trình duyệt'}
                    </p>
                    <p className="text-xs leading-relaxed text-muted">
                      {effectiveState === 'android-installable'
                        ? 'Nếu nút cài nhanh chưa hiện, bạn vẫn có thể cài trực tiếp từ menu góc trên bên phải của Chrome.'
                        : 'Chrome và Edge hỗ trợ cài Angiday trực tiếp thành cửa sổ ứng dụng độc lập.'}
                    </p>
                  </div>
                </div>
              </div>
            )}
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
