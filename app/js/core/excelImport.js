// 엑셀 일괄 등록 — 가이드 4.8, 원칙 3.3. 행 검증 → 정상/중복/오류 분류 → 정상 · 중복만 반영.
import { BANDS, isBandCode, bandRank } from './bands.js';
import { toMinor, CURRENCIES } from './pricing.js';
import { isValidCas } from './validate.js';

export const COLUMNS = Object.freeze([
  { key: 'categoryCode', header: '카테고리 코드', required: true },
  { key: 'nameKo', header: '물질명(국문)', required: true },
  { key: 'nameEn', header: '물질명(영문)', required: true },
  { key: 'casNo', header: 'CAS No.', required: true },
  { key: 'ecNo', header: 'EC No.' },
  { key: 'keNo', header: 'KE No.' },
  { key: 'maxBand', header: '최대 등록톤수', required: true },
  { key: 'regType', header: '등록형태', required: true },
  { key: 'simplified', header: '간소화 여부', required: true },
  { key: 'csrIncluded', header: 'CSR 포함 여부', required: true },
  { key: 'leadRegistrant', header: '대표등록자', required: true },
  ...BANDS.map((b) => ({ key: `cost_${b.code}`, header: `자료비용 ${b.code}` })),
  { key: 'adminFee', header: '행정비용', required: true },
  { key: 'currency', header: '통화', required: true },
]);

const YN = new Set(['Y', 'N']);
const REG_TYPES = new Set(['공동등록', '개별등록']);

function str(v) {
  return v === undefined || v === null ? '' : String(v).trim();
}

// 헤더 행(한글 컬럼명) 기준 객체 배열 → 내부 키 객체 배열
export function rowsFromSheet(objects) {
  return objects.map((o) => Object.fromEntries(COLUMNS.map((c) => [c.key, str(o[c.header])])));
}

// 중복 판정 규칙 (미결 Q3): 같은 CAS No. + 같은 카테고리 코드
export function dupKey(casNo, categoryCode) {
  return `${str(casNo)}|${str(categoryCode)}`;
}

/**
 * @param rows 내부 키 객체 배열
 * @param ctx { products: [{id, casNo, categoryCode}], categoryCodes: Set<string> }
 * @returns [{ rowNo, status: 'OK'|'DUP'|'ERROR', errors: string[], data, targetId }]
 */
export function validateRows(rows, ctx) {
  const existing = new Map(ctx.products.map((p) => [dupKey(p.casNo, p.categoryCode), p.id]));
  const seen = new Map();
  return rows.map((raw, i) => {
    const rowNo = i + 2; // 엑셀 기준 (1행은 헤더)
    const errors = [];
    const r = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, str(v)]));
    for (const c of COLUMNS) if (c.required && !r[c.key]) errors.push(`${c.header} 누락`);
    if (r.categoryCode && !ctx.categoryCodes.has(r.categoryCode)) errors.push(`없는 카테고리 코드: ${r.categoryCode}`);
    if (r.casNo && !isValidCas(r.casNo)) errors.push(`CAS No. 형식 또는 체크디지트 오류: ${r.casNo}`);
    if (r.maxBand && !isBandCode(r.maxBand)) errors.push(`최대 등록톤수 코드 오류: ${r.maxBand}`);
    if (r.regType && !REG_TYPES.has(r.regType)) errors.push(`등록형태는 공동등록/개별등록: ${r.regType}`);
    for (const k of ['simplified', 'csrIncluded']) if (r[k] && !YN.has(r[k].toUpperCase())) errors.push(`${k === 'simplified' ? '간소화 여부' : 'CSR 포함 여부'}는 Y/N`);
    if (r.currency && !CURRENCIES[r.currency]) errors.push(`통화는 KRW/USD/EUR: ${r.currency}`);

    const prices = [];
    let adminFee = null;
    if (!errors.length) {
      try {
        adminFee = toMinor(r.adminFee, r.currency);
      } catch (e) {
        errors.push(`행정비용: ${e.message}`);
      }
      for (const b of BANDS) {
        const v = r[`cost_${b.code}`];
        const within = bandRank(b.code) <= bandRank(r.maxBand);
        if (!within && v) errors.push(`최대 등록톤수를 넘는 대역에 가격이 있음: ${b.code}`);
        if (within && !v) errors.push(`자료비용 누락: ${b.code}`);
        if (within && v) {
          try {
            prices.push({ band: b.code, dataCost: toMinor(v, r.currency) });
          } catch (e) {
            errors.push(`자료비용 ${b.code}: ${e.message}`);
          }
        }
      }
    }

    const key = dupKey(r.casNo, r.categoryCode);
    if (seen.has(key)) errors.push(`파일 안에서 중복 (${seen.get(key)}행과 같은 CAS · 카테고리)`);
    else seen.set(key, rowNo);

    if (errors.length) return { rowNo, status: 'ERROR', errors, data: r, targetId: null };
    const data = {
      categoryCode: r.categoryCode, nameKo: r.nameKo, nameEn: r.nameEn, casNo: r.casNo, ecNo: r.ecNo, keNo: r.keNo,
      maxBand: r.maxBand, regType: r.regType, simplified: r.simplified.toUpperCase() === 'Y',
      csrIncluded: r.csrIncluded.toUpperCase() === 'Y', leadRegistrant: r.leadRegistrant,
      currency: r.currency, adminFee, prices,
    };
    const targetId = existing.get(key) ?? null;
    return { rowNo, status: targetId ? 'DUP' : 'OK', errors: [], data, targetId };
  });
}

export function summarize(results) {
  const n = (s) => results.filter((r) => r.status === s).length;
  return { total: results.length, ok: n('OK'), dup: n('DUP'), error: n('ERROR'), applicable: n('OK') + n('DUP') };
}

/**
 * 정상 · 중복 건만 반영 (중복은 기존 상품 갱신). 입력 배열은 바꾸지 않는다.
 * @returns { products, created: number, updated: number }
 */
export function applyImport(products, results, { newId, today }) {
  const out = products.map((p) => ({ ...p }));
  let created = 0;
  let updated = 0;
  for (const r of results) {
    if (r.status === 'ERROR') continue;
    const prices = r.data.prices.map((p) => ({ ...p, validFrom: today }));
    if (r.status === 'DUP') {
      const i = out.findIndex((p) => p.id === r.targetId);
      if (i < 0) continue;
      const old = out[i];
      // 이전 가격은 어제까지 유효로 닫고 새 가격을 오늘부터 적용 (기간 관리 — 가이드 4.2)
      const closed = (old.prices || []).map((p) => (p.validTo ? p : { ...p, validTo: dayBefore(today) }));
      out[i] = { ...old, ...r.data, prices: [...closed, ...prices] };
      updated++;
    } else {
      out.push({ id: newId(), status: 'ON_SALE', negotiable: false, ...r.data, prices });
      created++;
    }
  }
  return { products: out, created, updated };
}

function dayBefore(iso) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() - 1);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
