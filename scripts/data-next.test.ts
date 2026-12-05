import { describe, expect, it } from 'vitest';
import {
  analyzeRestaurantsProgress,
  formatProgressReport,
} from './data-next.mjs';

const HEADER =
  'slug,name,district,address,lat,lng,angiday_rating,review_note,source_notes,verified_at,verified_by,dish_ids,price_range,is_placeholder';

const DISHES = new Set(['phobo', 'comtam']);
const NOW = new Date('2026-12-05T00:00:00Z');

describe('D5 data:next M8 curation progress helper', () => {
  it('reports x/80 progress, missing fields, out-of-HCMC coords, <5 decimals, duplicates, and expired verified_at', () => {
    const csv = [
      HEADER,
      // Row 2: completely valid real restaurant (counts as 1/80)
      'pho-that-q1,Phở Thật,Quận 1,"10 Lê Lợi, Q1",10.77689,106.70091,4.6,"Ngon","Khảo sát",2026-12-01,ngoc,phobo,55k,false',
      // Row 3: missing fields + <5 decimals + expired verified_at
      'quan-thieu,Quán Thiếu,Quận 3,"20 Võ Văn Tần, Q3",10.776,106.69,4.5,"",,2026-01-01,,phobo,50k,false',
      // Row 4: outside HCMC + duplicate address with row 2 + duplicate name+district with row 2
      'pho-trung,Phở Thật,Quận 1,"10 Lê Lợi, Q1",21.02851,105.85421,4.4,"","OSM",2026-12-02,ngoc,comtam,50k,false',
      // Row 5: placeholder does not count toward 80 real restaurants
      'pho-mau,Phở Mẫu,Quận 1,"99 Mẫu, Q1",10.77888,106.70111,4.5,"","Mẫu",2026-12-02,ngoc,phobo,50k,true',
    ].join('\n');

    const report = analyzeRestaurantsProgress(csv, DISHES, NOW, 80);
    expect(report.readyCount).toBe(1);
    expect(report.remainingCount).toBe(79);
    expect(report.totalRows).toBe(4);
    expect(report.issues).toHaveLength(3);

    const row3 = report.issues.find((x) => x.line === 3);
    expect(row3?.missingFields).toEqual(['source_notes', 'verified_by']);
    expect(row3?.warnings.join(' | ')).toContain('chưa đủ 5 chữ số thập phân');
    expect(row3?.warnings.join(' | ')).toContain('quá hạn');

    const row4 = report.issues.find((x) => x.line === 4);
    expect(row4?.warnings.join(' | ')).toContain('ngoài phạm vi TP.HCM');
    expect(row4?.warnings.join(' | ')).toContain('trùng tên + quận');
    expect(row4?.warnings.join(' | ')).toContain('trùng địa chỉ');

    const row5 = report.issues.find((x) => x.line === 5);
    expect(row5?.warnings.join(' | ')).toContain('is_placeholder=true');

    const formatted = formatProgressReport(report, 'data/restaurants.csv');
    expect(formatted).toContain('1/80');
    expect(formatted).toContain('Dòng 3');
    expect(formatted).toContain('Dòng 4');
  });
});
