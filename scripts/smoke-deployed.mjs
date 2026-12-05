/* global process, console, fetch, URL, AbortSignal */
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REQUIRED_HEADERS = [
  { name: 'content-security-policy-report-only', contains: "frame-ancestors 'none'" },
  { name: 'x-content-type-options', contains: 'nosniff' },
  { name: 'referrer-policy', contains: 'strict-origin-when-cross-origin' },
  { name: 'permissions-policy', contains: 'geolocation=()' },
];

export async function runSmokeChecks(rawBaseUrl, fetchImpl = fetch) {
  let baseUrl;
  try {
    const parsed = new URL(rawBaseUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Invalid protocol');
    }
    baseUrl = parsed.origin;
  } catch {
    throw new Error(`URL không hợp lệ: ${rawBaseUrl}`);
  }

  const results = [];

  const checkEndpoint = async (label, reqPath, method, expectedStatus, extraHeaders = {}) => {
    const url = `${baseUrl}${reqPath}`;
    try {
      const res = await fetchImpl(url, {
        method,
        redirect: 'manual',
        headers: extraHeaders,
        signal: AbortSignal.timeout(15_000),
      });
      const ok = res.status === expectedStatus;
      results.push({
        label,
        ok,
        detail: `HTTP ${res.status} (kỳ vọng ${expectedStatus})`,
        headers: res.headers,
      });
      return res;
    } catch (err) {
      results.push({
        label,
        ok: false,
        detail: `Lỗi kết nối: ${err instanceof Error ? err.message : String(err)}`,
        headers: null,
      });
      return null;
    }
  };

  // 1. Public pages & PWA assets -> 200
  const welcomeRes = await checkEndpoint('GET /welcome', '/welcome', 'GET', 200);
  await checkEndpoint('GET /login', '/login', 'GET', 200);
  await checkEndpoint('GET /manifest.webmanifest', '/manifest.webmanifest', 'GET', 200);
  await checkEndpoint('GET /sw.js', '/sw.js', 'GET', 200);

  // 2. Protected APIs without session -> 401
  await checkEndpoint('GET /api/suggestion (unauth)', '/api/suggestion?meal=trua', 'GET', 401);
  await checkEndpoint('GET /api/settings (unauth)', '/api/settings', 'GET', 401);
  await checkEndpoint('DELETE /api/account (unauth)', '/api/account', 'DELETE', 401, {
    Origin: baseUrl,
  });

  // 3. Security headers on /welcome
  for (const h of REQUIRED_HEADERS) {
    const actual = welcomeRes?.headers?.get(h.name) ?? null;
    const ok = Boolean(actual && actual.toLowerCase().includes(h.contains.toLowerCase()));
    results.push({
      label: `Header ${h.name}`,
      ok,
      detail: actual ? `có mặt (${actual.slice(0, 60)}${actual.length > 60 ? '…' : ''})` : 'THIẾU',
      headers: null,
    });
  }

  const passed = results.filter((r) => r.ok).length;
  return {
    ok: passed === results.length,
    passed,
    total: results.length,
    results: results.map(({ label, ok, detail }) => ({ label, ok, detail })),
  };
}

async function runCli() {
  const baseUrl = process.argv[2];
  if (!baseUrl) {
    console.error('Cách dùng: pnpm smoke:deployed <baseUrl> (ví dụ: pnpm smoke:deployed https://angiday.vercel.app)');
    process.exit(1);
  }

  const report = await runSmokeChecks(baseUrl);
  for (const item of report.results) {
    console.log(`${item.ok ? '[ĐẠT]' : '[LỖI]'} ${item.label}: ${item.detail}`);
  }
  console.log(`\nTổng kết: ${report.passed}/${report.total} kiểm tra đạt.`);
  if (!report.ok) process.exit(1);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  runCli().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
