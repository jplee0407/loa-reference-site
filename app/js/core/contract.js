// 계약서 필드 · 해시 원문 — 가이드 4.6.2, 3.4. 해시는 표시 HTML이 아니라 필드 원문으로 계산한다.
import { formatMoney } from './pricing.js';
import { formatBizNo } from './validate.js';

export const SELLER = Object.freeze({
  name: '㈜티오이십일',
  bizNo: '000-00-00000 (데모)',
  ceo: '대표이사 (데모)',
  address: '서울특별시 (데모 주소)',
  email: 'loa@example.com',
});

export function contractFields(order) {
  const b = order.buyer;
  const s = order.priceSnapshot;
  return {
    문서번호: order.orderNo,
    계약일: order.createdAt.slice(0, 10),
    판매자: SELLER.name,
    구매업체명: b.companyName,
    사업자등록번호: formatBizNo(b.bizNo),
    대표자: b.ceoName || '',
    담당자: `${b.name} (${b.email})`,
    물질명: `${s.nameKo}`,
    'CAS No.': s.casNo,
    톤수대역: s.bandLabel,
    자료비용: formatMoney(s.dataCost, s.currency),
    행정비용: formatMoney(s.adminFee, s.currency),
    공급가액: formatMoney(s.supply, s.currency),
    부가세: formatMoney(s.vat, s.currency),
    합계: formatMoney(s.total, s.currency),
    통화: s.currency,
    'OR 여부': order.orYn ? 'Y' : 'N',
    해외제조사명: order.orYn ? order.foreignManufacturer : '-',
    양식버전: s.templateVersion,
  };
}

// 키 순서를 고정한 원문 → 같은 필드면 항상 같은 해시
export function canonicalText(fields) {
  return Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join('\n');
}

export async function sha256Hex(text) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
