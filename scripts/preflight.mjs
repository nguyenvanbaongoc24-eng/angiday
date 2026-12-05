/* global process, console, Buffer, URL */
import { createECDH } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateRestaurantsCsv } from './data-check.mjs';

export const REQUIRED_WEB_ENV = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_APP_URL',
  'NEXT_PUBLIC_VAPID_PUBLIC_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
];

export const REQUIRED_EDGE_ENV = [
  'VAPID_PRIVATE_KEY',
  'VAPID_SUBJECT',
  'ANGIDAY_CRON_SECRET',
];

export const TRACKED_LEGAL_FILES = new Set([
  'apps/web/src/app/privacy/page.tsx',
  'apps/web/src/app/terms/page.tsx',
  'apps/web/src/components/settings/settings-contract.ts',
]);

export const MIN_SUPABASE_CLI_MAJOR = 2;

function decodeBase64Url(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) {
    return null;
  }
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

/**
 * Checks presence and basic shape of required deployment env vars by name ONLY.
 * Never returns or logs secret values.
 */
export function checkEnvVars(env) {
  const required = [...REQUIRED_WEB_ENV, ...REQUIRED_EDGE_ENV];
  const missing = required.filter((name) => !env[name] || !String(env[name]).trim());
  const formatIssues = [];

  if (env.NEXT_PUBLIC_SUPABASE_URL) {
    try {
      const u = new URL(String(env.NEXT_PUBLIC_SUPABASE_URL).trim());
      if (u.protocol !== 'https:' && u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
        formatIssues.push('NEXT_PUBLIC_SUPABASE_URL phải dùng https://');
      }
    } catch {
      formatIssues.push('NEXT_PUBLIC_SUPABASE_URL không phải URL hợp lệ');
    }
  }

  if (env.NEXT_PUBLIC_APP_URL) {
    const raw = String(env.NEXT_PUBLIC_APP_URL).trim();
    if (raw.endsWith('/')) {
      formatIssues.push('NEXT_PUBLIC_APP_URL không được có dấu / ở cuối');
    }
    try {
      const u = new URL(raw);
      if (u.protocol !== 'https:' && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') {
        formatIssues.push('NEXT_PUBLIC_APP_URL phải dùng https:// cho môi trường cloud');
      }
    } catch {
      formatIssues.push('NEXT_PUBLIC_APP_URL không phải URL hợp lệ');
    }
  }

  if (env.ANGIDAY_CRON_SECRET && String(env.ANGIDAY_CRON_SECRET).trim().length < 32) {
    formatIssues.push('ANGIDAY_CRON_SECRET phải dài tối thiểu 32 ký tự');
  }

  if (missing.length > 0 || formatIssues.length > 0) {
    const details = [];
    if (missing.length > 0) details.push(`Thiếu biến: ${missing.join(', ')}`);
    if (formatIssues.length > 0) details.push(formatIssues.join('; '));
    return {
      name: 'Biến môi trường (chỉ kiểm tra tên & định dạng)',
      ok: false,
      detail: details.join('. '),
      fix: 'Đặt đủ các biến trong .env.local (hoặc env shell) theo docs/SETUP.md và docs/DEPLOY_RUNBOOK.md (không commit vào Git).',
    };
  }

  return {
    name: 'Biến môi trường (chỉ kiểm tra tên & định dạng)',
    ok: true,
    detail: `Đủ ${required.length}/${required.length} biến triển khai (không in giá trị).`,
  };
}

/**
 * Validates VAPID public/private key base64url formats (P-256) and verifies
 * cryptographically that the public key matches the private key, plus VAPID_SUBJECT.
 * Never echoes key material.
 */
export function checkVapidPair(publicKey, privateKey, subject) {
  const pubRaw = typeof publicKey === 'string' ? publicKey.trim() : '';
  const privRaw = typeof privateKey === 'string' ? privateKey.trim() : '';
  const subjRaw = typeof subject === 'string' ? subject.trim() : '';

  if (!pubRaw || !privRaw) {
    return {
      name: 'Cặp khóa VAPID (định dạng & khớp cặp)',
      ok: false,
      detail: 'Thiếu NEXT_PUBLIC_VAPID_PUBLIC_KEY hoặc VAPID_PRIVATE_KEY.',
      fix: 'Chạy `node apps/web/scripts/generate-vapid.mjs .vapid.local.env` và nạp cả 2 khóa vào môi trường.',
    };
  }

  const pubBuf = decodeBase64Url(pubRaw);
  const privBuf = decodeBase64Url(privRaw);

  if (!pubBuf || pubBuf.length !== 65 || pubBuf[0] !== 0x04) {
    return {
      name: 'Cặp khóa VAPID (định dạng & khớp cặp)',
      ok: false,
      detail: 'NEXT_PUBLIC_VAPID_PUBLIC_KEY không đúng định dạng P-256 uncompressed base64url (65 byte, tiền tố 0x04).',
      fix: 'Kiểm tra lại không thừa khoảng trắng/xuống dòng hoặc sinh lại cặp khóa bằng generate-vapid.mjs.',
    };
  }

  if (!privBuf || privBuf.length !== 32) {
    return {
      name: 'Cặp khóa VAPID (định dạng & khớp cặp)',
      ok: false,
      detail: 'VAPID_PRIVATE_KEY không đúng định dạng khóa riêng P-256 base64url (32 byte).',
      fix: 'Kiểm tra lại VAPID_PRIVATE_KEY hoặc sinh lại cặp khóa bằng generate-vapid.mjs.',
    };
  }

  try {
    const ecdh = createECDH('prime256v1');
    ecdh.setPrivateKey(privBuf);
    const derivedPub = ecdh.getPublicKey();
    if (Buffer.compare(derivedPub, pubBuf) !== 0) {
      return {
        name: 'Cặp khóa VAPID (định dạng & khớp cặp)',
        ok: false,
        detail: 'NEXT_PUBLIC_VAPID_PUBLIC_KEY và VAPID_PRIVATE_KEY không khớp cùng một cặp khóa P-256.',
        fix: 'Đảm bảo cả Vercel (NEXT_PUBLIC_VAPID_PUBLIC_KEY) và Supabase Edge Secrets (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY) dùng chung một cặp khóa.',
      };
    }
  } catch {
    return {
      name: 'Cặp khóa VAPID (định dạng & khớp cặp)',
      ok: false,
      detail: 'VAPID_PRIVATE_KEY không hợp lệ trên đường cong P-256.',
      fix: 'Sinh lại cặp khóa hợp lệ bằng `node apps/web/scripts/generate-vapid.mjs .vapid.local.env`.',
    };
  }

  if (subjRaw && !subjRaw.startsWith('mailto:') && !subjRaw.startsWith('https://')) {
    return {
      name: 'Cặp khóa VAPID (định dạng & khớp cặp)',
      ok: false,
      detail: 'VAPID_SUBJECT phải bắt đầu bằng mailto: hoặc https://.',
      fix: 'Đặt VAPID_SUBJECT=mailto:<email-của-bạn>.',
    };
  }

  return {
    name: 'Cặp khóa VAPID (định dạng & khớp cặp)',
    ok: true,
    detail: 'Định dạng P-256 hợp lệ và khóa công khai/bí mật khớp nhau.',
  };
}

/**
 * Verifies supabase/migrations/*.sql filenames follow YYYYMMDDHHMMSS_name.sql
 * in strictly ascending order with no duplicate timestamps.
 */
export function checkMigrations(migrationsDir) {
  if (!fs.existsSync(migrationsDir)) {
    return {
      name: 'Thứ tự Supabase migrations',
      ok: false,
      detail: `Không tìm thấy thư mục ${migrationsDir}.`,
      fix: 'Đảm bảo chạy `pnpm preflight` tại thư mục gốc repo angiday.',
    };
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  if (files.length === 0) {
    return {
      name: 'Thứ tự Supabase migrations',
      ok: false,
      detail: 'Không có file migration .sql nào.',
      fix: 'Kiểm tra lại thư mục supabase/migrations/.',
    };
  }

  const badNames = [];
  const timestamps = new Set();
  const duplicateTimestamps = [];

  for (const f of files) {
    const match = /^(\d{14})_[a-z0-9_]+\.sql$/.exec(f);
    if (!match) {
      badNames.push(f);
      continue;
    }
    const ts = match[1];
    if (timestamps.has(ts)) {
      duplicateTimestamps.push(ts);
    }
    timestamps.add(ts);
  }

  if (badNames.length > 0 || duplicateTimestamps.length > 0) {
    const parts = [];
    if (badNames.length > 0) parts.push(`Tên sai chuẩn: ${badNames.join(', ')}`);
    if (duplicateTimestamps.length > 0) parts.push(`Trùng timestamp: ${duplicateTimestamps.join(', ')}`);
    return {
      name: 'Thứ tự Supabase migrations',
      ok: false,
      detail: parts.join('; '),
      fix: 'Đổi tên migration theo chuẩn YYYYMMDDHHMMSS_ten_migration.sql với timestamp tăng dần duy nhất.',
    };
  }

  return {
    name: 'Thứ tự Supabase migrations',
    ok: true,
    detail: `${files.length} migration tăng dần hợp lệ, không trùng timestamp.`,
  };
}

/**
 * Checks that Supabase CLI is installed and meets minimum version >= 2.0.0.
 */
export function checkSupabaseCli(versionOutput) {
  let raw = versionOutput;
  if (raw === undefined) {
    try {
      raw = execFileSync('supabase', ['--version'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
    } catch {
      return {
        name: 'Phiên bản Supabase CLI',
        ok: false,
        detail: 'Không tìm thấy lệnh `supabase` trên PATH.',
        fix: `Cài đặt Supabase CLI >= ${MIN_SUPABASE_CLI_MAJOR}.0.0 (xem https://supabase.com/docs/guides/cli/getting-started).`,
      };
    }
  }

  const match = /(\d+)\.(\d+)\.(\d+)/.exec(String(raw ?? ''));
  if (!match) {
    return {
      name: 'Phiên bản Supabase CLI',
      ok: false,
      detail: `Không đọc được phiên bản từ đầu ra: ${String(raw ?? '').slice(0, 60)}.`,
      fix: `Cập nhật Supabase CLI lên bản >= ${MIN_SUPABASE_CLI_MAJOR}.0.0.`,
    };
  }

  const major = Number(match[1]);
  const version = `${match[1]}.${match[2]}.${match[3]}`;
  if (major < MIN_SUPABASE_CLI_MAJOR) {
    return {
      name: 'Phiên bản Supabase CLI',
      ok: false,
      detail: `Đang dùng Supabase CLI ${version} (yêu cầu >= ${MIN_SUPABASE_CLI_MAJOR}.0.0).`,
      fix: 'Nâng cấp Supabase CLI để hỗ trợ đầy đủ config.jsonc, db push và functions deploy.',
    };
  }

  return {
    name: 'Phiên bản Supabase CLI',
    ok: true,
    detail: `Supabase CLI ${version} (>= ${MIN_SUPABASE_CLI_MAJOR}.0.0).`,
  };
}

/**
 * Runs data:check validation on template CSV and data/restaurants.csv (if present).
 */
export function checkCuratedData(root) {
  const seedPath = path.join(root, 'data', 'dishes.seed.json');
  if (!fs.existsSync(seedPath)) {
    return {
      name: 'Dữ liệu quán (data:check)',
      ok: false,
      detail: 'Không tìm thấy data/dishes.seed.json.',
      fix: 'Kiểm tra lại thư mục data/ tại gốc repo.',
    };
  }

  const baseSeed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  const validDishIds = new Set((baseSeed.dishes ?? []).map((d) => d.id));
  const targets = ['data/restaurants.template.csv', 'data/restaurants.csv']
    .map((rel) => ({ rel, full: path.join(root, rel) }))
    .filter((t) => fs.existsSync(t.full));

  const errors = [];
  let totalRows = 0;

  for (const t of targets) {
    const content = fs.readFileSync(t.full, 'utf8');
    const result = validateRestaurantsCsv(content, validDishIds);
    if (!result.ok) {
      errors.push(`${t.rel}: ${result.errors[0]} (tổng ${result.errors.length} lỗi)`);
    } else {
      totalRows += result.records.length;
    }
  }

  if (errors.length > 0) {
    return {
      name: 'Dữ liệu quán (data:check)',
      ok: false,
      detail: errors.join('; '),
      fix: 'Chạy `pnpm data:check` để xem chi tiết từng dòng lỗi và sửa trong file CSV.',
    };
  }

  return {
    name: 'Dữ liệu quán (data:check)',
    ok: true,
    detail: `${targets.length} file CSV hợp lệ (${totalRows} quán).`,
  };
}

function walkSourceFiles(dir, root, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === 'dist') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(full, root, out);
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
      const rel = path.relative(root, full).replace(/\\/g, '/');
      out.push({ rel, full });
    }
  }
  return out;
}

/**
 * Ensures no TODO(legal) leaked into unmarked source files outside TRACKED_LEGAL_FILES.
 * With `strictLegal = true`, fails if ANY TODO(legal) remains anywhere.
 */
export function checkTodoLegal(root, { strictLegal = false } = {}) {
  const dirs = ['apps', 'packages', 'workers'].map((d) => path.join(root, d));
  const unmarked = [];
  const trackedHits = [];
  const pattern = /TODO\s*\(\s*legal\s*\)/i;

  for (const dir of dirs) {
    for (const file of walkSourceFiles(dir, root)) {
      const content = fs.readFileSync(file.full, 'utf8');
      if (pattern.test(content)) {
        if (TRACKED_LEGAL_FILES.has(file.rel)) {
          trackedHits.push(file.rel);
        } else {
          unmarked.push(file.rel);
        }
      }
    }
  }

  if (unmarked.length > 0) {
    return {
      name: 'Rà soát TODO(legal) trong mã nguồn',
      ok: false,
      detail: `Phát hiện TODO(legal) lọt vào file không đánh dấu: ${unmarked.join(', ')}.`,
      fix: 'Hoàn thiện nội dung pháp lý hoặc di chuyển vào đúng 3 file pháp lý đã đánh dấu trước khi triển khai.',
    };
  }

  if (strictLegal && trackedHits.length > 0) {
    return {
      name: 'Rà soát TODO(legal) trong mã nguồn',
      ok: false,
      detail: `Còn ${trackedHits.length} file chứa TODO(legal) (chế độ --strict-legal): ${trackedHits.join(', ')}.`,
      fix: 'Thay thế toàn bộ [TODO(legal)] bằng văn bản pháp lý chính thức trước khi mở công khai.',
    };
  }

  return {
    name: 'Rà soát TODO(legal) trong mã nguồn',
    ok: true,
    detail:
      trackedHits.length > 0
        ? `Không có TODO(legal) lọt ngoài vùng đánh dấu (còn ${trackedHits.length} file pháp lý đã đánh dấu cần hoàn thiện trước khi công khai).`
        : 'Không còn TODO(legal) nào trong mã nguồn.',
  };
}

function loadEnvFileIfPresent(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const result = {};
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

export function runPreflight(options = {}) {
  const root = options.root ?? process.cwd();
  const envFile = options.envFile ?? path.join(root, '.env.local');
  const fileEnv = options.env ? {} : loadEnvFileIfPresent(envFile);
  const env = options.env ?? { ...fileEnv, ...process.env };

  const checks = [
    checkEnvVars(env),
    checkVapidPair(
      env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
      env.VAPID_PRIVATE_KEY,
      env.VAPID_SUBJECT,
    ),
    checkMigrations(path.join(root, 'supabase', 'migrations')),
    checkSupabaseCli(options.supabaseVersion),
    checkCuratedData(root),
    checkTodoLegal(root, { strictLegal: Boolean(options.strictLegal) }),
  ];

  const passed = checks.filter((c) => c.ok).length;
  return {
    ok: passed === checks.length,
    passed,
    total: checks.length,
    checks,
  };
}

function runCli() {
  const args = process.argv.slice(2);
  const strictLegal = args.includes('--strict-legal');
  const envArg = args.find((a) => a.startsWith('--env-file='));
  const envFile = envArg ? path.resolve(process.cwd(), envArg.slice('--env-file='.length)) : undefined;

  const report = runPreflight({ strictLegal, envFile });
  console.log('=== ANGIDAY PREFLIGHT CHECK ===');
  for (const c of report.checks) {
    const tag = c.ok ? '[ĐẠT]' : '[KHÔNG ĐẠT]';
    console.log(`${tag} ${c.name}: ${c.detail}`);
    if (!c.ok && c.fix) {
      console.log(`      Cách sửa: ${c.fix}`);
    }
  }
  console.log(`\nKết quả: ${report.passed}/${report.total} hạng mục ĐẠT.`);
  process.exit(report.ok ? 0 : 1);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  runCli();
}
