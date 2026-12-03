import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isProtectedPath } from './lib/server/auth-handlers';

export async function middleware(request: NextRequest) {
  if (!isProtectedPath(request.nextUrl.pathname)) return NextResponse.next();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!url || !key || !appUrl) return new NextResponse('Dịch vụ đăng nhập chưa sẵn sàng.', { status: 503 });
  let response = NextResponse.next({ request });
  const client = createServerClient(url, key, { cookies: {
    getAll: () => request.cookies.getAll(),
    setAll: values => {
      for (const { name, value } of values) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of values) response.cookies.set(name, value, options);
    },
  } });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) {
    const login = new URL('/login', appUrl); login.searchParams.set('next', request.nextUrl.pathname);
    const redirect = NextResponse.redirect(login);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }
  return response;
}
export const config = { matcher: ['/app/:path*', '/settings/:path*', '/onboarding/:path*', '/s/:path*'] };
