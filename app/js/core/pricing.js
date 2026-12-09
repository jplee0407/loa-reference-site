// 금액 계산 — 가이드 4.6.1, ADR-003 (최소 화폐 단위 정수).
import { isBandAllowed, bandLabel } from './bands.js';

export const CURRENCIES = Object.freeze({
  KRW: { minor: 1, digits: 0, symbol: '₩', name: '원' },
  USD: { minor: 100, digits: 2, symbol: 'US$', name: 'USD' },
  EUR: { minor: 100, digits: 2, symbol: '€', name: 'EUR' },
});
export const VAT_RATE_PERCENT = 10; // 미결 Q4: 외화 부가세 처리

export class PricingError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// 표시용 금액(예: "1250.50")을 최소 단위 정수로 바꾼다.
export function toMinor(value, currency) {
  const c = CURRENCIES[currency];
  if (!c) throw new PricingError('CURRENCY', `지원하지 않는 통화: ${currency}`);
  const s = String(value).replace(/,/g, '').trim();
  if (!/^\d+(\.\d+)?$/.test(s)) throw new PricingError('FORMAT', `금액 형식 오류: ${value}`);
  const [int, frac = ''] = s.split('.');
  if (frac.length > c.digits) throw new PricingError('FORMAT', `${currency}는 소수 ${c.digits}자리까지: ${value}`);
  return Number(int) * c.minor + Number((frac + '00').slice(0, c.digits) || 0);
}

export function formatMoney(minorAmount, currency) {
  const c = CURRENCIES[currency];
  if (!c) return String(minorAmount);
  const neg = minorAmount < 0;
  const abs = Math.abs(minorAmount);
  const int = Math.floor(abs / c.minor);
  const frac = abs % c.minor;
  const intStr = int.toLocaleString('en-US');
  const body = c.digits ? `${intStr}.${String(frac).padStart(c.digits, '0')}` : intStr;
  return `${neg ? '-' : ''}${c.symbol} ${body}`;
}

// 반올림(half-up) 정수 나눗셈
function divRound(a, b) {
  return Math.floor((a * 2 + b) / (b * 2));
}

// 특정 날짜에 유효한 가격 행을 고른다 (product_price의 valid_from/valid_to).
export function priceFor(product, band, onDate) {
  const d = onDate;
  const rows = (product.prices || []).filter(
    (p) => p.band === band && (!p.validFrom || p.validFrom <= d) && (!p.validTo || d <= p.validTo),
  );
  return rows.length ? rows[rows.length - 1] : null;
}

/**
 * 견적 · 구매 금액 계산.
 * @returns {{band, bandLabel, currency, dataCost, adminFee, supply, vat, total}} 금액은 최소 단위 정수
 */
export function calcAmount(product, band, onDate) {
  if (!product) throw new PricingError('NO_PRODUCT', '상품이 없습니다');
  if (product.status !== 'ON_SALE') throw new PricingError('NOT_ON_SALE', '판매 중지된 상품입니다');
  if (product.negotiable) throw new PricingError('NEGOTIABLE', '별도 협의 상품입니다. 견적 요청으로 접수하세요');
  if (!isBandAllowed(band, product.maxBand)) {
    throw new PricingError('BAND_OVER_MAX', `최대 등록톤수를 넘는 대역입니다: ${bandLabel(band)}`);
  }
  const row = priceFor(product, band, onDate);
  if (!row) throw new PricingError('NO_PRICE', `${bandLabel(band)} 가격이 등록되지 않았습니다`);
  const currency = product.currency;
  if (!CURRENCIES[currency]) throw new PricingError('CURRENCY', `지원하지 않는 통화: ${currency}`);
  const dataCost = row.dataCost;
  const adminFee = product.adminFee || 0; // 미결 Q6: 대역 무관 고정액
  for (const v of [dataCost, adminFee]) {
    if (!Number.isInteger(v) || v < 0) throw new PricingError('FORMAT', '가격은 0 이상 정수(최소 단위)여야 합니다');
  }
  const supply = dataCost + adminFee;
  const vat = divRound(supply * VAT_RATE_PERCENT, 100);
  return { band, bandLabel: bandLabel(band), currency, dataCost, adminFee, supply, vat, total: supply + vat };
}

// 가격 스냅샷 — 가이드 3.4. 이후 상품 가격이 바뀌어도 이 값은 변하지 않는다.
export function priceSnapshot(product, band, onDate, templateVersion) {
  const a = calcAmount(product, band, onDate);
  return Object.freeze({ ...a, productId: product.id, casNo: product.casNo, nameKo: product.nameKo, templateVersion, pricedOn: onDate });
}
