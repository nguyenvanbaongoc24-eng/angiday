/* global process, console */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadValidDishIds, parseCsv } from './data-check.mjs';

export const DEFAULT_TARGET_RESTAURANTS = 80;

const REQUIRED_ROW_FIELDS = [
  'slug',
  'name',
  'district',
  'address',
  'lat',
  'lng',
  'angiday_rating',
  'source_notes',
  'verified_at',
  'verified_by',
  'dish_ids',
  'is_placeholder',
];

const HCMC_LAT_MIN = 10.3;
const HCMC_LAT_MAX = 11.2;
const HCMC_LNG_MIN = 106.3;
const HCMC_LNG_MAX = 107.1;
const MAX_VERIFIED_AGE_DAYS = 90;
const MIN_DECIMALS_RE = /^-?\d+\.\d{5,}$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function normalizeKey(str) {
  return String(str ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function parseIsoDateUtc(raw) {
  const match = raw.match(DATE_RE);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

/**
 * Inspects a curated restaurants CSV (read-only, never auto-fills or calls external APIs)
 * and reports per-row missing fields, coordinate/duplicate/freshness warnings, and x/80 progress.
 */
export function analyzeRestaurantsProgress(
  csvContent,
  validDishIds,
  now = new Date(),
  targetCount = DEFAULT_TARGET_RESTAURANTS,
) {
  const parsed = parseCsv(csvContent);
  if (parsed.length <= 1) {
    return {
      targetCount,
      totalRows: 0,
      readyCount: 0,
      remainingCount: targetCount,
      issues: [],
    };
  }

  const headers = parsed[0].values.map((h) => h.trim());
  const colIndex = Object.fromEntries(headers.map((h, i) => [h, i]));
  const get = (values, col) => {
    const idx = colIndex[col];
    return idx === undefined ? '' : (values[idx] ?? '').trim();
  };

  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );

  const seenNameDistrict = new Map();
  const seenAddress = new Map();
  const issues = [];
  let readyCount = 0;

  for (let i = 1; i < parsed.length; i += 1) {
    const { line, values } = parsed[i];
    const missingFields = [];
    const warnings = [];

    for (const field of REQUIRED_ROW_FIELDS) {
      if (!get(values, field)) {
        missingFields.push(field);
      }
    }

    const slug = get(values, 'slug');
    const name = get(values, 'name');
    const district = get(values, 'district');
    const address = get(values, 'address');
    const latRaw = get(values, 'lat');
    const lngRaw = get(values, 'lng');
    const ratingRaw = get(values, 'angiday_rating');
    const verifiedAtRaw = get(values, 'verified_at');
    const dishIdsRaw = get(values, 'dish_ids');
    const placeholderRaw = get(values, 'is_placeholder').toLowerCase();

    if (latRaw) {
      const lat = Number(latRaw);
      if (!Number.isFinite(lat) || lat < HCMC_LAT_MIN || lat > HCMC_LAT_MAX) {
        warnings.push(`lat (${latRaw}) ngoài phạm vi TP.HCM [${HCMC_LAT_MIN}–${HCMC_LAT_MAX}]`);
      } else if (!MIN_DECIMALS_RE.test(latRaw)) {
        warnings.push(`lat (${latRaw}) chưa đủ 5 chữ số thập phân`);
      }
    }

    if (lngRaw) {
      const lng = Number(lngRaw);
      if (!Number.isFinite(lng) || lng < HCMC_LNG_MIN || lng > HCMC_LNG_MAX) {
        warnings.push(`lng (${lngRaw}) ngoài phạm vi TP.HCM [${HCMC_LNG_MIN}–${HCMC_LNG_MAX}]`);
      } else if (!MIN_DECIMALS_RE.test(lngRaw)) {
        warnings.push(`lng (${lngRaw}) chưa đủ 5 chữ số thập phân`);
      }
    }

    if (ratingRaw) {
      const rating = Number(ratingRaw);
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        warnings.push(`angiday_rating (${ratingRaw}) phải trong khoảng 1.0–5.0`);
      }
    }

    if (name && district) {
      const key = `${normalizeKey(name)}||${normalizeKey(district)}`;
      if (seenNameDistrict.has(key)) {
        warnings.push(`trùng tên + quận với dòng ${seenNameDistrict.get(key)}`);
      } else {
        seenNameDistrict.set(key, line);
      }
    }

    if (address) {
      const addrKey = normalizeKey(address);
      if (seenAddress.has(addrKey)) {
        warnings.push(`trùng địa chỉ với dòng ${seenAddress.get(addrKey)}`);
      } else {
        seenAddress.set(addrKey, line);
      }
    }

    if (verifiedAtRaw) {
      const dt = parseIsoDateUtc(verifiedAtRaw);
      if (!dt) {
        warnings.push(`verified_at (${verifiedAtRaw}) sai định dạng YYYY-MM-DD`);
      } else {
        const ageDays = Math.floor((todayUtc.getTime() - dt.getTime()) / 86_400_000);
        if (ageDays < 0) {
          warnings.push(`verified_at (${verifiedAtRaw}) nằm ở tương lai`);
        } else if (ageDays > MAX_VERIFIED_AGE_DAYS) {
          warnings.push(`verified_at (${verifiedAtRaw}) quá hạn ${ageDays} ngày (> ${MAX_VERIFIED_AGE_DAYS} ngày)`);
        }
      }
    }

    if (dishIdsRaw && validDishIds) {
      const ids = dishIdsRaw
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean);
      const unknown = ids.filter((id) => !validDishIds.has(id));
      if (unknown.length > 0) {
        warnings.push(`dish_ids không tồn tại: ${unknown.join(', ')}`);
      }
    }

    if (placeholderRaw && placeholderRaw !== 'false') {
      warnings.push(
        placeholderRaw === 'true'
          ? 'đang là quán mẫu (is_placeholder=true)'
          : `is_placeholder (${placeholderRaw}) phải là true hoặc false`,
      );
    }

    if (missingFields.length === 0 && warnings.length === 0) {
      readyCount += 1;
    } else {
      issues.push({ line, slug, name, missingFields, warnings });
    }
  }

  return {
    targetCount,
    totalRows: parsed.length - 1,
    readyCount,
    remainingCount: Math.max(0, targetCount - readyCount),
    issues,
  };
}

export function formatProgressReport(report, fileLabel) {
  const lines = [
    `=== ANGIDAY DATA:NEXT (M8) — ${fileLabel} ===`,
    `Tiến độ: ${report.readyCount}/${report.targetCount} quán thật hoàn chỉnh (tổng ${report.totalRows} dòng trong file, còn thiếu ${report.remainingCount} quán để đạt mục tiêu ${report.targetCount}).`,
    '',
  ];

  if (report.issues.length === 0) {
    lines.push(
      report.readyCount >= report.targetCount
        ? '[ĐẠT] Tất cả các dòng hiện có đều hoàn chỉnh và đã đạt mục tiêu!'
        : '[TỐT] Các dòng hiện có đều hợp lệ. Tiếp tục nhập thêm quán thật theo docs/DATA_CURATION.md (5 phút/quán).',
    );
    return lines.join('\n') + '\n';
  }

  lines.push(`Các dòng cần bổ sung / sửa (${report.issues.length} dòng):`);
  for (const item of report.issues) {
    const label = item.name || item.slug || '(chưa có tên)';
    const parts = [];
    if (item.missingFields.length > 0) {
      parts.push(`thiếu [${item.missingFields.join(', ')}]`);
    }
    if (item.warnings.length > 0) {
      parts.push(`cảnh báo: ${item.warnings.join('; ')}`);
    }
    lines.push(`- Dòng ${item.line} (${label}): ${parts.join(' | ')}`);
  }

  return lines.join('\n') + '\n';
}

function runCli() {
  const root = process.cwd();
  const args = Object.fromEntries(
    process.argv
      .slice(2)
      .filter((a) => a.startsWith('--'))
      .map((a) => {
        const [k, ...rest] = a.slice(2).split('=');
        return [k, rest.join('=')];
      }),
  );

  const inRel = args.in || 'data/restaurants.csv';
  const inPath = path.resolve(root, inRel);
  const target = args.target ? Number(args.target) : DEFAULT_TARGET_RESTAURANTS;
  const targetCount = Number.isInteger(target) && target > 0 ? target : DEFAULT_TARGET_RESTAURANTS;

  if (!fs.existsSync(inPath)) {
    console.log(
      `=== ANGIDAY DATA:NEXT (M8) — ${inRel} ===\n` +
        `Tiến độ: 0/${targetCount} quán thật hoàn chỉnh.\n` +
        `Chưa tìm thấy ${inRel}. Hãy sao chép data/restaurants.template.csv thành data/restaurants.csv và nhập từng quán theo quy trình 5 phút/quán trong docs/DATA_CURATION.md.`,
    );
    return;
  }

  const seedPath = path.join(root, 'data', 'dishes.seed.json');
  const validDishIds = fs.existsSync(seedPath) ? loadValidDishIds(seedPath) : new Set();
  const csvContent = fs.readFileSync(inPath, 'utf8');
  const report = analyzeRestaurantsProgress(csvContent, validDishIds, new Date(), targetCount);
  process.stdout.write(formatProgressReport(report, inRel));
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  runCli();
}
