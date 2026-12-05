export class BetaGateError extends Error {
  readonly code: 'beta_full' | 'beta_not_invited';
  constructor(code: 'beta_full' | 'beta_not_invited') {
    super(code);
    this.name = 'BetaGateError';
    this.code = code;
  }
}

export function detectBetaGateCode(message: string | null | undefined): 'beta_full' | 'beta_not_invited' | null {
  if (!message) return null;
  if (message.includes('beta_full')) return 'beta_full';
  if (message.includes('beta_not_invited')) return 'beta_not_invited';
  return null;
}

const BETA_ERROR_MESSAGES: Record<'beta_full' | 'beta_not_invited', string> = {
  beta_full: 'Bản thử nghiệm beta đã đủ số lượng người dùng. Hẹn gặp bạn ở đợt mở tiếp theo!',
  beta_not_invited: 'Email này chưa nằm trong danh sách mời beta. Vui lòng liên hệ quản trị viên để nhận lời mời.',
};

interface AuthAdapter {
  magic(email: string, callback: string): Promise<void>;
  google(callback: string): Promise<string>;
  exchange(code: string): Promise<void>;
  user(): Promise<{ id: string } | null>;
  signOut(): Promise<void>;
  takeMagicSlot(): Promise<boolean>;
  recentlyAuthenticated(): Promise<boolean>;
}
interface Dependencies { client(): Promise<AuthAdapter>; deleteUser(id: string): Promise<void>; appOrigin: string }
function json(value: unknown, status = 200): Response { return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } }); }
function redirect(url: URL): Response { return new Response(null, { status: 303, headers: { Location: url.toString(), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } }); }
function mutationCheck(request: Request, origin: string, allowBodylessDelete = false): Response | null {
  const source = request.headers.get('origin');
  if (source && source !== origin) return json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  if (allowBodylessDelete && request.method === 'DELETE' && !request.headers.has('content-type')) return null;
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') return json({ error: 'Yêu cầu phải dùng JSON.' }, 415);
  return null;
}
async function body(request: Request): Promise<Record<string, unknown> | null> {
  try { const data: unknown = await request.json(); return data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null; } catch { return null; }
}
export function safeNext(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || [...value].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) return '/';
  try { const url = new URL(value, 'https://local.invalid'); return url.origin === 'https://local.invalid' ? url.pathname + url.search + url.hash : '/'; } catch { return '/'; }
}
export function isProtectedPath(path: string): boolean { return ['/app', '/settings', '/onboarding', '/s'].some(prefix => path === prefix || path.startsWith(prefix + '/')); }
export function createAuthHandlers(deps: Dependencies) {
  const callback = `${deps.appOrigin}/api/auth/callback`;
  return {
    magic: async (request: Request): Promise<Response> => {
      const denied = mutationCheck(request, deps.appOrigin); if (denied) return denied;
      const value = (await body(request))?.email;
      if (typeof value !== 'string' || value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return json({ error: 'Email không hợp lệ.' }, 400);
      try { const auth = await deps.client(); if (!(await auth.takeMagicSlot())) return json({ error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.' }, 429); await auth.magic(value, callback); return json({ ok: true }); }
      catch (err) {
        if (err instanceof BetaGateError) return json({ error: BETA_ERROR_MESSAGES[err.code], code: err.code }, 403);
        return json({ error: 'Không thể gửi liên kết. Hãy thử lại.' }, 503);
      }
    },
    google: async (request: Request): Promise<Response> => {
      const denied = mutationCheck(request, deps.appOrigin); if (denied) return denied;
      try { return json({ url: await (await deps.client()).google(callback) }); } catch { return json({ error: 'Không thể đăng nhập Google. Hãy thử lại.' }, 503); }
    },
    callback: async (request: Request): Promise<Response> => {
      const url = new URL(request.url), code = url.searchParams.get('code');
      const queryGate = detectBetaGateCode(url.searchParams.get('error_description')) ?? detectBetaGateCode(url.searchParams.get('error'));
      if (queryGate) return redirect(new URL(`/login?error=${queryGate}`, deps.appOrigin));
      if (code) {
        try { await (await deps.client()).exchange(code); return redirect(new URL(safeNext(url.searchParams.get('next')), deps.appOrigin)); }
        catch (err) {
          if (err instanceof BetaGateError) return redirect(new URL(`/login?error=${err.code}`, deps.appOrigin));
          /* Redirect without exposing auth details. */
        }
      }
      return redirect(new URL('/login?error=auth', deps.appOrigin));
    },
    signOut: async (request: Request): Promise<Response> => {
      const denied = mutationCheck(request, deps.appOrigin); if (denied) return denied;
      try { const auth = await deps.client(); if (!(await auth.user())) return json({ error: 'Vui lòng đăng nhập.' }, 401); await auth.signOut(); return json({ ok: true }); } catch { return json({ error: 'Không thể đăng xuất. Hãy thử lại.' }, 503); }
    },
    deleteAccount: async (request: Request): Promise<Response> => {
      const denied = mutationCheck(request, deps.appOrigin, true); if (denied) return denied;
      try {
        const auth = await deps.client(), user = await auth.user();
        if (!user) return json({ error: 'Vui lòng đăng nhập.' }, 401);
        if (!(await auth.recentlyAuthenticated())) return json({ error: 'Vui lòng đăng nhập lại trước khi xóa tài khoản.', code: 'reauth_required' }, 403);
        await deps.deleteUser(user.id);
        try { await auth.signOut(); } catch { /* Deletion already succeeded; tokens will expire. */ }
        return json({ ok: true });
      } catch { return json({ error: 'Không thể xóa tài khoản. Hãy thử lại.' }, 503); }
    },
  };
}
