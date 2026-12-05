/* global process, console */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const ON_TIME_WINDOW_MINUTES = 5;
export const TARGET_ON_TIME_PCT = 95;
export const MIN_PHYSICAL_SAMPLES = 20;

/**
 * Extracts read-only SQL blocks from `docs/OPERATIONS.md` sections 2.1 and 2.6
 * so SQL queries stay strictly synchronized with documentation.
 */
export function extractDeliverySqlFromOperations(operationsMarkdown) {
  const sections = ['### 2.1.', '### 2.6.'];
  const blocks = [];

  for (const heading of sections) {
    const start = operationsMarkdown.indexOf(heading);
    if (start === -1) {
      throw new Error(`Không tìm thấy mục "${heading}" trong docs/OPERATIONS.md.`);
    }
    const nextHeading = operationsMarkdown.indexOf('\n### ', start + heading.length);
    const nextH2 = operationsMarkdown.indexOf('\n## ', start + heading.length);
    const ends = [nextHeading, nextH2].filter((idx) => idx !== -1);
    const end = ends.length > 0 ? Math.min(...ends) : operationsMarkdown.length;
    const slice = operationsMarkdown.slice(start, end);

    const fenceRe = /```sql\r?\n([\s\S]*?)```/g;
    let match;
    while ((match = fenceRe.exec(slice)) !== null) {
      const sql = match[1].trim();
      if (sql) {
        const titleLine = slice.split(/\r?\n/, 1)[0].replace(/^#+\s*/, '').trim();
        blocks.push({ section: titleLine, sql });
      }
    }
  }

  if (blocks.length === 0) {
    throw new Error('Không trích xuất được khối SQL nào từ docs/OPERATIONS.md.');
  }

  return blocks;
}

/**
 * Summarizes physical M7 delivery samples (`scheduled` and `received` ISO timestamps
 * or Date values) against the MASTER_PLAN section 10 ±5-minute / >= 95% threshold.
 */
export function summarizeM7Samples(samples) {
  const total = samples.length;
  let onTime = 0;
  let maxAbsDiffMinutes = 0;

  for (const s of samples) {
    const scheduledMs = new Date(s.scheduled).getTime();
    const receivedMs = new Date(s.received).getTime();
    if (!Number.isFinite(scheduledMs) || !Number.isFinite(receivedMs)) {
      throw new Error('Mốc thời gian trong mẫu đo M7 không hợp lệ.');
    }
    const absDiffMinutes = Math.abs(receivedMs - scheduledMs) / 60_000;
    if (absDiffMinutes > maxAbsDiffMinutes) maxAbsDiffMinutes = absDiffMinutes;
    if (absDiffMinutes <= ON_TIME_WINDOW_MINUTES) onTime += 1;
  }

  const onTimePct = total === 0 ? 0 : Math.round((1000 * onTime) / total) / 10;
  const enoughSamples = total >= MIN_PHYSICAL_SAMPLES;
  const meetsThreshold = total > 0 && onTimePct >= TARGET_ON_TIME_PCT;

  return {
    total,
    onTime,
    onTimePct,
    maxAbsDiffMinutes: Math.round(maxAbsDiffMinutes * 100) / 100,
    enoughSamples,
    meetsThreshold,
    passed: enoughSamples && meetsThreshold,
  };
}

export function buildM7TemplateMarkdown() {
  return [
    '## Mẫu bảng ghi kiểm thử thực địa M7 (tối thiểu 20 lượt gửi thật)',
    '',
    '> Lưu ý quyền riêng tư: KHÔNG ghi email, endpoint push, khóa bí mật hay tọa độ chi tiết vào bảng này.',
    '',
    '| # | Thiết bị | Hệ điều hành / Trình duyệt | Giờ hẹn (`notify_at`) | Giờ nhận thực tế | Chênh lệch (phút) | Trong ±5 phút? | Ghi chú |',
    '|---|---|---|---|---|---|---|---|',
    '| 1 | Pixel / Samsung / iPhone ... | Android 14 / Chrome ... | 11:30 | 11:31 | +1.0 | ĐẠT | Mở `/s/{id}` OK |',
    '| 2 | iPhone ... | iOS 17.x / PWA Standalone | 11:30 | 11:32 | +2.0 | ĐẠT | Mở `/s/{id}` OK |',
    '| ... | | | | | | | |',
    '| 20 | | | | | | | |',
    '',
    '## Cách tính tỷ lệ ±5 phút & Ngưỡng đạt (`docs/MASTER_PLAN.md` mục 10)',
    '',
    '1. **Tỷ lệ gửi đúng giờ trong ±5 phút:**',
    '   - Với mỗi lượt gửi thật: `chênh lệch (phút) = |giờ nhận thực tế - giờ hẹn|`',
    '   - Lượt đạt khi `chênh lệch <= 5.0 phút`.',
    '   - Công thức: `Tỷ lệ đúng giờ (%) = (Số lượt đạt / Tổng số lượt gửi thật) × 100%`.',
    '   - **Ngưỡng đạt M7:** `>= 95%` trên **tối thiểu 20 lượt gửi thật** (ví dụ: ≥ 19/20 lượt nằm trong ±5 phút).',
    '2. **Các ngưỡng thành công Beta khác (mục 10 `MASTER_PLAN.md`):**',
    '   - Mở thông báo hoặc bấm chỉ đường (`engaged_rate_pct`): **>= 50%**',
    '   - Giữ chân tuần thứ 2 (`week2_retention_pct`, mở ≥ 3 lần/tuần ở ngày 7..13): **>= 60%**',
    '   - Tỷ lệ phản hồi 👎 (`thumbs_down_pct`): **< 20%**',
    '',
  ].join('\n');
}

export function buildMeasureDeliveryOutput(root, { sqlOnly = false, templateOnly = false } = {}) {
  const opsPath = path.join(root, 'docs', 'OPERATIONS.md');
  const opsContent = fs.readFileSync(opsPath, 'utf8');
  const blocks = extractDeliverySqlFromOperations(opsContent);

  const sqlText = [
    '-- Read-only delivery & beta metrics SQL (extracted from docs/OPERATIONS.md)',
    '-- Paste into Supabase Dashboard -> SQL Editor and share aggregate results.',
    '',
    ...blocks.flatMap((b) => [`-- === ${b.section} ===`, b.sql, '']),
  ].join('\n');

  if (sqlOnly) return sqlText;

  const template = buildM7TemplateMarkdown();
  if (templateOnly) return template;

  return [
    '=== ANGIDAY M7 DELIVERY MEASUREMENT (READ-ONLY) ===',
    '',
    '--- PHẦN 1: DÁN CÁC TRUY VẤN SQL SAU VÀO SUPABASE SQL EDITOR ---',
    '',
    sqlText,
    '--- PHẦN 2: BẢNG GHI M7 & NGƯỠNG ĐẠT MASTER_PLAN MỤC 10 ---',
    '',
    template,
  ].join('\n');
}

function runCli() {
  const args = process.argv.slice(2);
  const sqlOnly = args.includes('--sql-only');
  const templateOnly = args.includes('--template-only');

  try {
    const out = buildMeasureDeliveryOutput(process.cwd(), { sqlOnly, templateOnly });
    process.stdout.write(out);
  } catch (err) {
    console.error(`[LỖI] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  runCli();
}
