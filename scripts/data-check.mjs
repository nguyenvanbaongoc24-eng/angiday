/* global process, console */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const REQUIRED_COLUMNS = [
  'slug',
  'name',
  'district',
  'address',
  'lat',
  'lng',
  'angiday_rating',
  'review_note',
  'source_notes',
  'verified_at',
  'verified_by',
  'dish_ids',
  'price_range',
  'is_placeholder',
];

const HCMC_LAT_MIN = 10.3;
const HCMC_LAT_MAX = 11.2;
const HCMC_LNG_MIN = 106.3;
const HCMC_LNG_MAX = 107.1;
const MAX_VERIFIED_AGE_DAYS = 90;
const DUPLICATE_DISTANCE_METERS = 30;
const SLUG_RE = /^[a-z0-9-]+$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MIN_DECIMALS_RE = /^-?\d+\.\d{5,}$/;

/**
 * RFC-4180 compliant CSV parser preserving line numbers for Vietnamese error reporting.
 */
export function parseCsv(content) {
  const text = content.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let line = 1;
  let rowStartLine = 1;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        if (ch === '\n') line += 1;
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push({ line: rowStartLine, values: row });
      row = [];
      field = '';
      line += 1;
      rowStartLine = line;
      i += 1;
    } else if (ch === '\n') {
      row.push(field);
      rows.push({ line: rowStartLine, values: row });
      row = [];
      field = '';
      line += 1;
      rowStartLine = line;
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push({ line: rowStartLine, values: row });
  }

  // Filter trailing blank lines
  return rows.filter(
    (entry) =>
      entry.values.length > 1 || (entry.values[0] ?? '').trim().length > 0,
  );
}

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeKey(str) {
  return str.trim().toLowerCase().replace(/\s+/g, ' ');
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

export function loadValidDishIds(seedPath) {
  const raw = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  return new Set((raw.dishes ?? []).map((d) => d.id));
}

export function validateRestaurantsCsv(
  csvContent,
  validDishIds,
  now = new Date(),
) {
  const errors = [];
  const parsed = parseCsv(csvContent);

  if (parsed.length === 0) {
    return {
      ok: false,
      errors: ['Dòng 1: File CSV rỗng, thiếu dòng tiêu đề cột.'],
      records: [],
    };
  }

  const headerRow = parsed[0];
  const headers = headerRow.values.map((h) => h.trim());
  const missingCols = REQUIRED_COLUMNS.filter((col) => !headers.includes(col));
  if (missingCols.length > 0) {
    errors.push(
      `Dòng ${headerRow.line}: Thiếu các cột bắt buộc: ${missingCols.join(', ')}.`,
    );
    return { ok: false, errors, records: [] };
  }

  const colIndex = Object.fromEntries(headers.map((h, i) => [h, i]));
  const seenSlugs = new Map();
  const seenNameDistrict = new Map();
  const records = [];
  const todayUtcMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );

  for (let i = 1; i < parsed.length; i += 1) {
    const { line, values } = parsed[i];
    if (values.length !== headers.length) {
      errors.push(
        `Dòng ${line}: Số cột không khớp tiêu đề (có ${values.length}, cần ${headers.length}).`,
      );
      continue;
    }

    const get = (col) => (values[colIndex[col]] ?? '').trim();
    const slug = get('slug');
    const name = get('name');
    const district = get('district');
    const address = get('address');
    const latStr = get('lat');
    const lngStr = get('lng');
    const ratingStr = get('angiday_rating');
    const reviewNote = get('review_note');
    const sourceNotes = get('source_notes');
    const verifiedAtStr = get('verified_at');
    const verifiedBy = get('verified_by');
    const dishIdsStr = get('dish_ids');
    const priceRange = get('price_range');
    const isPlaceholderStr = get('is_placeholder');

    if (!slug || !SLUG_RE.test(slug)) {
      errors.push(
        `Dòng ${line}: Cột slug ("${slug}") không hợp lệ (chỉ dùng chữ thường không dấu, số và dấu "-").`,
      );
    } else if (seenSlugs.has(slug)) {
      errors.push(
        `Dòng ${line}: Trùng slug "${slug}" với dòng ${seenSlugs.get(slug)}.`,
      );
    } else {
      seenSlugs.set(slug, line);
    }

    if (!name) errors.push(`Dòng ${line}: Thiếu tên quán (name).`);
    if (!district) errors.push(`Dòng ${line}: Thiếu quận/huyện (district).`);
    if (!address) errors.push(`Dòng ${line}: Thiếu địa chỉ (address).`);
    if (!sourceNotes) {
      errors.push(`Dòng ${line}: Thiếu nguồn xác minh vị trí (source_notes).`);
    }
    if (!verifiedBy) {
      errors.push(`Dòng ${line}: Thiếu người xác minh (verified_by).`);
    }

    const lat = Number(latStr);
    const lng = Number(lngStr);
    let coordsValid = true;
    if (!MIN_DECIMALS_RE.test(latStr) || Number.isNaN(lat)) {
      errors.push(
        `Dòng ${line}: Vĩ độ lat ("${latStr}") phải là số có tối thiểu 5 chữ số thập phân.`,
      );
      coordsValid = false;
    } else if (lat < HCMC_LAT_MIN || lat > HCMC_LAT_MAX) {
      errors.push(
        `Dòng ${line}: Vĩ độ lat (${latStr}) nằm ngoài khung TP.HCM [${HCMC_LAT_MIN}, ${HCMC_LAT_MAX}].`,
      );
      coordsValid = false;
    }

    if (!MIN_DECIMALS_RE.test(lngStr) || Number.isNaN(lng)) {
      errors.push(
        `Dòng ${line}: Kinh độ lng ("${lngStr}") phải là số có tối thiểu 5 chữ số thập phân.`,
      );
      coordsValid = false;
    } else if (lng < HCMC_LNG_MIN || lng > HCMC_LNG_MAX) {
      errors.push(
        `Dòng ${line}: Kinh độ lng (${lngStr}) nằm ngoài khung TP.HCM [${HCMC_LNG_MIN}, ${HCMC_LNG_MAX}].`,
      );
      coordsValid = false;
    }

    const rating = Number(ratingStr);
    if (!ratingStr || Number.isNaN(rating) || rating < 1.0 || rating > 5.0) {
      errors.push(
        `Dòng ${line}: Điểm angiday_rating ("${ratingStr}") phải nằm trong khoảng 1.0–5.0.`,
      );
    }

    const verifiedDate = parseIsoDateUtc(verifiedAtStr);
    if (!verifiedDate) {
      errors.push(
        `Dòng ${line}: Ngày verified_at ("${verifiedAtStr}") không đúng định dạng YYYY-MM-DD.`,
      );
    } else {
      const ageDays = Math.floor(
        (todayUtcMs - verifiedDate.getTime()) / (24 * 60 * 60 * 1000),
      );
      if (ageDays > MAX_VERIFIED_AGE_DAYS) {
        errors.push(
          `Dòng ${line}: Ngày verified_at (${verifiedAtStr}) đã quá ${MAX_VERIFIED_AGE_DAYS} ngày (${ageDays} ngày), cần xác minh lại.`,
        );
      } else if (ageDays < -1) {
        errors.push(
          `Dòng ${line}: Ngày verified_at (${verifiedAtStr}) đang ở tương lai.`,
        );
      }
    }

    const dishIds = dishIdsStr
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    if (dishIds.length === 0) {
      errors.push(
        `Dòng ${line}: Thiếu dish_ids (cần ít nhất 1 mã món hợp lệ trong dishes.seed.json).`,
      );
    } else {
      for (const dishId of dishIds) {
        if (!validDishIds.has(dishId)) {
          errors.push(
            `Dòng ${line}: Mã món "${dishId}" không tồn tại trong data/dishes.seed.json.`,
          );
        }
      }
    }

    if (isPlaceholderStr !== 'true' && isPlaceholderStr !== 'false') {
      errors.push(
        `Dòng ${line}: Cột is_placeholder ("${isPlaceholderStr}") phải là "true" hoặc "false".`,
      );
    }

    // Duplicate detection: same name + district
    if (name && district) {
      const ndKey = `${normalizeKey(name)}|${normalizeKey(district)}`;
      if (seenNameDistrict.has(ndKey)) {
        errors.push(
          `Dòng ${line}: Trùng quán "${name}" tại "${district}" với dòng ${seenNameDistrict.get(ndKey)}.`,
        );
      } else {
        seenNameDistrict.set(ndKey, line);
      }
    }

    // Duplicate detection: distance < 30 m
    if (coordsValid) {
      for (const prev of records) {
        if (prev.lat !== null && prev.lng !== null) {
          const dist = haversineMeters(lat, lng, prev.lat, prev.lng);
          if (dist < DUPLICATE_DISTANCE_METERS) {
            errors.push(
              `Dòng ${line}: Quán "${name}" cách quán "${prev.name}" (dòng ${prev.line}) chỉ ${Math.round(dist)} m (< ${DUPLICATE_DISTANCE_METERS} m), nghi trùng vị trí.`,
            );
          }
        }
      }
    }

    records.push({
      line,
      slug,
      name,
      district,
      address,
      lat: coordsValid ? lat : null,
      lng: coordsValid ? lng : null,
      angiday_rating: rating,
      review_note: reviewNote,
      source_notes: sourceNotes,
      verified_at: verifiedAtStr,
      verified_by: verifiedBy,
      dish_ids: dishIds,
      price_range: priceRange,
      is_placeholder: isPlaceholderStr === 'true',
    });
  }

  return { ok: errors.length === 0, errors, records };
}

function runCli() {
  const root = process.cwd();
  const seedPath = path.join(root, 'data', 'dishes.seed.json');
  const validDishIds = loadValidDishIds(seedPath);

  const argFiles = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const filesToCheck =
    argFiles.length > 0
      ? argFiles.map((f) => path.resolve(root, f))
      : [
          path.join(root, 'data', 'restaurants.template.csv'),
          path.join(root, 'data', 'restaurants.csv'),
        ].filter((p) => fs.existsSync(p));

  if (filesToCheck.length === 0) {
    console.error('Không tìm thấy file CSV dữ liệu quán để kiểm tra.');
    process.exit(1);
  }

  let hasFailure = false;
  for (const filePath of filesToCheck) {
    const rel = path.relative(root, filePath);
    const content = fs.readFileSync(filePath, 'utf8');
    const result = validateRestaurantsCsv(content, validDishIds);

    if (!result.ok) {
      hasFailure = true;
      console.error(`\n[LỖI] ${rel} (${result.errors.length} lỗi):`);
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
    } else {
      console.log(`[ĐẠT] ${rel}: ${result.records.length} quán hợp lệ.`);
    }
  }

  if (hasFailure) {
    process.exit(1);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  runCli();
}
