/* global process, console */
import http from 'node:http';

const PORT = Number(process.env.MOCK_SUPABASE_PORT || 54399);

/**
 * Lightweight local mock Supabase Auth server for Playwright e2e verification.
 * Allows Next.js C2.1 middleware (`createServerClient().auth.getUser()`) to run
 * without cloud secrets:
 * - Requests with `Authorization: Bearer e2e-valid-token` return a valid user.
 * - Requests without a valid bearer token return 401 so middleware redirects to `/login`.
 */
const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');

  if (req.url?.startsWith('/auth/v1/user')) {
    const auth = req.headers.authorization || '';
    if (auth === 'Bearer e2e-valid-token') {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          id: '00000000-0000-4000-8000-000000000001',
          aud: 'authenticated',
          role: 'authenticated',
          email: 'ngoc@angiday.vn',
        }),
      );
      return;
    }
    res.writeHead(401);
    res.end(JSON.stringify({ message: 'Invalid JWT' }));
    return;
  }

  if (req.url?.startsWith('/auth/v1/otp') && req.method === 'POST') {
    res.writeHead(200);
    res.end(JSON.stringify({}));
    return;
  }

  if (req.url?.startsWith('/auth/v1/logout') && req.method === 'POST') {
    res.writeHead(204);
    res.end();
    return;
  }

  res.writeHead(200);
  res.end(JSON.stringify({ ok: true }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Mock Supabase Auth listening on http://127.0.0.1:${PORT}`);
});
