'use client';

import { AlertTriangle, CheckCircle2, LogIn, Trash2 } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Toast,
  useToast,
} from '../ui';
import {
  defaultAccountService,
  type AccountService,
} from './account-service';

export interface DeleteAccountCardProps {
  service?: AccountService;
}

export function DeleteAccountCard({
  service = defaultAccountService,
}: DeleteAccountCardProps) {
  const [confirmText, setConfirmText] = React.useState('');
  const [deleting, setDeleting] = React.useState(false);
  const [deleted, setDeleted] = React.useState(false);
  const [reauthRequired, setReauthRequired] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const toast = useToast();
  const inputId = React.useId();

  const canDelete = confirmText.trim().toUpperCase() === 'XOA';

  const handleDelete = async () => {
    if (!canDelete || deleting) return;
    setDeleting(true);
    setError(null);
    setReauthRequired(false);

    const result = await service.deleteAccount();
    setDeleting(false);

    if (result.ok) {
      setDeleted(true);
      setConfirmText('');
      toast.show('Đã xóa tài khoản và toàn bộ dữ liệu cá nhân.', 'success');
    } else if (result.reauthRequired) {
      setReauthRequired(true);
      setError(
        result.errorMessage ??
          'Phiên đăng nhập đã quá 15 phút. Vui lòng đăng nhập lại trước khi xóa tài khoản.',
      );
      toast.show('Cần đăng nhập lại để xác nhận xóa tài khoản.', 'warn');
    } else {
      setError(result.errorMessage ?? 'Không thể xóa tài khoản lúc này.');
      toast.show('Xóa tài khoản thất bại. Vui lòng thử lại.', 'warn');
    }
  };

  return (
    <Card
      id="delete-account"
      className="border-bad/40"
      aria-labelledby="delete-account-heading"
    >
      <CardHeader>
        <CardTitle
          id="delete-account-heading"
          className="flex items-center gap-2 text-base text-bad"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          Xóa tài khoản và dữ liệu
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {deleted ? (
          <div
            role="status"
            data-testid="delete-account-confirmed"
            className="flex items-start gap-3 rounded-xl border border-good/35 bg-good/10 p-4 text-sm"
          >
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-good"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold text-good">
                Tài khoản và dữ liệu đã được xóa
              </p>
              <p className="text-xs leading-relaxed text-muted">
                Toàn bộ cài đặt, điểm neo vị trí, lịch sử bữa ăn và đăng ký thông báo gắn với tài khoản của bạn đã được gỡ bỏ.
              </p>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted">
              Hành động này không thể hoàn tác. Khi xác nhận, Angiday sẽ xóa vĩnh viễn:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-xs text-muted">
              <li>Hồ sơ tài khoản và email đăng nhập.</li>
              <li>Cài đặt giờ ăn, món kiêng và các điểm neo (Nhà, Công ty).</li>
              <li>Lịch sử món đã ăn, phản hồi quán và đăng ký thông báo đẩy.</li>
            </ul>

            <div className="space-y-2">
              <label
                htmlFor={inputId}
                className="block text-xs font-medium text-fg"
              >
                Nhập <strong className="font-mono text-bad">XOA</strong> để xác nhận xóa vĩnh viễn:
              </label>
              <input
                id={inputId}
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="Nhập XOA"
                autoComplete="off"
                className="min-h-[38px] w-full max-w-xs rounded-[10px] border border-line bg-bg-2 px-3 py-2 text-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              />
            </div>

            {reauthRequired ? (
              <div
                role="alert"
                data-testid="reauth-required-banner"
                className="space-y-2.5 rounded-xl border border-warn/45 bg-warn/10 p-3.5 text-xs text-fg"
              >
                <p className="font-semibold text-warn">
                  Cần xác thực lại phiên đăng nhập
                </p>
                <p className="leading-relaxed text-muted">{error}</p>
                <Link
                  href="/login?next=%2Fsettings%23delete-account"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-gradient-to-br from-accent to-accent-end px-3 py-1.5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Đăng nhập lại để tiếp tục
                </Link>
              </div>
            ) : error ? (
              <p role="alert" className="text-xs text-bad">
                {error}
              </p>
            ) : null}

            <Button
              type="button"
              variant="destructive"
              disabled={!canDelete || deleting}
              onClick={() => void handleDelete()}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {deleting ? 'Đang xóa…' : 'Xóa vĩnh viễn tài khoản'}
            </Button>
          </>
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
