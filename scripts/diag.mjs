/* global process, console, URL */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  REQUIRED_EDGE_ENV,
  REQUIRED_WEB_ENV,
  runPreflight,
} from './preflight.mjs';
import { runSmokeChecks } from './smoke-deployed.mjs';

function safeExec(bin, args, cwd) {
  try {
    return execFileSync(bin, args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return null;
  }
}

function loadEnvFileIfPresent(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const result = Object.create(null);
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key) result[key] = val;
  }
  return result;
}

/**
 * Redacts emails, JWTs, bearer tokens, provider API keys, long hex secrets,
 * and any known secret values from diagnostic output before printing.
 */
export function redactSensitiveText(input, knownSecrets = []) {
  let out = String(input ?? '');

  // 1. Exact known secret values first (longest first to avoid partial leftovers)
  const secrets = [...new Set(knownSecrets)]
    .filter((s) => typeof s === 'string' && s.trim().length >= 6)
    .sort((a, b) => b.length - a.length);
  for (const secret of secrets) {
    out = out.split(secret).join('[REDACTED]');
  }

  // 2. Pattern-based scrubbing (URL credentials, emails, JWTs, bearer tokens, provider keys, long hex)
  out = out.replace(
    /([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+:[^/\s@]+)@/gi,
    '$1[REDACTED_CREDENTIALS]@',
  );
  out = out.replace(
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    '[REDACTED_EMAIL]',
  );
  out = out.replace(
    /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    '[REDACTED_JWT]',
  );
  out = out.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED_TOKEN]');
  out = out.replace(
    /\b(?:sb_secret_|sb_publishable_|sbp_|re_|xkeysib-|xsmtpsib-|sk_live_|sk_test_)[A-Za-z0-9_-]{8,}\b/g,
    '[REDACTED_KEY]',
  );
  out = out.replace(/\b[0-9a-f]{32,}\b/gi, '[REDACTED_HEX]');

  return out;
}

/**
 * Builds a strictly read-only, secret-redacted diagnostic report suitable for
 * pasting into chat when troubleshooting deployment issues.
 */
export async function buildDiagnosticsReport(options = {}) {
  const root = options.root ?? process.cwd();
  const envFile = options.envFile ?? path.join(root, '.env.local');
  const fileEnv = options.env ? {} : loadEnvFileIfPresent(envFile);
  const env = options.env ?? { ...fileEnv, ...process.env };

  const nodeVersion = options.nodeVersion ?? process.version;
  const pnpmVersion =
    options.pnpmVersion ??
    safeExec('pnpm', ['--version'], root) ??
    safeExec('corepack', ['pnpm', '--version'], root) ??
    'không xác định';
  const supabaseVersion =
    options.supabaseVersion ??
    safeExec('supabase', ['--version'], root) ??
    'chưa cài đặt';

  const commit =
    options.commit ?? safeExec('git', ['rev-parse', '--short', 'HEAD'], root) ?? 'không xác định';
  const branch =
    options.branch ??
    safeExec('git', ['rev-parse', '--abbrev-ref', 'HEAD'], root) ??
    'không xác định';
  const dirtyStatus =
    options.dirty !== undefined
      ? options.dirty
      : Boolean(safeExec('git', ['status', '--porcelain'], root));

  const envNames = [...REQUIRED_WEB_ENV, ...REQUIRED_EDGE_ENV];
  const envLines = envNames.map((name) => {
    const present = Boolean(env[name] && String(env[name]).trim());
    return `- ${name}: ${present ? 'CÓ' : 'KHÔNG'}`;
  });

  const preflight = runPreflight({
    root,
    env,
    supabaseVersion: supabaseVersion === 'chưa cài đặt' ? '' : supabaseVersion,
  });

  const lines = [
    '=== ANGIDAY DIAGNOSTIC REPORT (READ-ONLY / REDACTED) ===',
    `Commit: ${commit} (branch: ${branch}, working tree: ${dirtyStatus ? 'có thay đổi chưa commit' : 'sạch'})`,
    `Node: ${nodeVersion} | pnpm: ${pnpmVersion} | Supabase CLI: ${supabaseVersion}`,
    '',
    '--- 1. Trạng thái biến môi trường (CHỈ tên & CÓ/KHÔNG, không in giá trị) ---',
    ...envLines,
    '',
    `--- 2. Kết quả Preflight (${preflight.passed}/${preflight.total} ĐẠT) ---`,
    ...preflight.checks.map(
      (c) => `${c.ok ? '[ĐẠT]' : '[KHÔNG ĐẠT]'} ${c.name}: ${c.detail}`,
    ),
  ];

  if (options.url) {
    let safeOrigin = null;
    try {
      const parsed = new URL(options.url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        safeOrigin = parsed.origin;
      }
    } catch {
      safeOrigin = null;
    }

    if (!safeOrigin) {
      lines.push(
        '',
        '--- 3. Kết quả Smoke Deployed ---',
        '[LỖI] URL không hợp lệ (chỉ chấp nhận http:// hoặc https://).',
      );
    } else {
      lines.push('', `--- 3. Kết quả Smoke Deployed (${safeOrigin}) ---`);
      try {
        const smoke = await runSmokeChecks(safeOrigin, options.fetchImpl);
        for (const item of smoke.results) {
          lines.push(`${item.ok ? '[ĐẠT]' : '[LỖI]'} ${item.label}: ${item.detail}`);
        }
        lines.push(`Tổng kết smoke: ${smoke.passed}/${smoke.total} đạt.`);
      } catch (err) {
        lines.push(
          `[LỖI] Không chạy được smoke: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  } else {
    lines.push(
      '',
      '--- 3. Smoke Deployed ---',
      '(Chưa cung cấp URL — chạy `pnpm diag https://<APP_DOMAIN>` để kiểm tra thêm bản đã deploy.)',
    );
  }

  // Collect all non-empty secret env values so they can never leak even via error strings
  const knownSecrets = [
    env.SUPABASE_SERVICE_ROLE_KEY,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    env.VAPID_PRIVATE_KEY,
    env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    env.VAPID_SUBJECT,
    env.ANGIDAY_CRON_SECRET,
  ].filter(Boolean);

  return redactSensitiveText(lines.join('\n') + '\n', knownSecrets);
}

async function runCli() {
  const args = process.argv.slice(2).filter((a) => a !== '--');
  const urlArg =
    args.find((a) => a.startsWith('--url='))?.slice('--url='.length) ??
    args.find((a) => /^https?:\/\//i.test(a));

  const report = await buildDiagnosticsReport({ url: urlArg });
  process.stdout.write(report);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  runCli().catch((err) => {
    const msg = redactSensitiveText(err instanceof Error ? err.message : String(err));
    console.error(`[LỖI] ${msg}`);
    process.exit(1);
  });
}
