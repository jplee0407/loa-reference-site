// BOLT-01 인수조건 → 테스트 (가이드 1.1.3, 4.6.1, ADR-003)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcAmount, toMinor, formatMoney, priceSnapshot, PricingError } from '../app/js/core/pricing.js';
import { isBandAllowed, allowedBands, bandRank } from '../app/js/core/bands.js';

const krw = {
  id: 'P1', status: 'ON_SALE', maxBand: 'TON_100_1000', currency: 'KRW', adminFee: 330000, casNo: '108-88-3', nameKo: '톨루엔',
  prices: [
    { band: 'TON_1_10', dataCost: 1200000, validFrom: '2026-01-01' },
    { band: 'TON_10_100', dataCost: 4500000, validFrom: '2026-01-01' },
    { band: 'TON_100_1000', dataCost: 9800000, validFrom: '2026-01-01', validTo: '2026-12-31' },
    { band: 'TON_100_1000', dataCost: 10500000, validFrom: '2027-01-01' },
  ],
};
const usd = {
  id: 'P2', status: 'ON_SALE', maxBand: 'TON_10_100', currency: 'USD', adminFee: 25050, casNo: '67-64-1', nameKo: '아세톤',
  prices: [{ band: 'TON_1_10', dataCost: 115075 }, { band: 'TON_10_100', dataCost: 390010 }],
};

test('AC1 KRW: 자료비용 + 행정비용 = 공급가, 부가세 10%', () => {
  const a = calcAmount(krw, 'TON_10_100', '2026-12-09');
  assert.equal(a.supply, 4830000);
  assert.equal(a.vat, 483000);
  assert.equal(a.total, 5313000);
});

test('AC2 USD: 센트 정수로 계산, 부가세 반올림', () => {
  const a = calcAmount(usd, 'TON_1_10', '2026-12-09');
  assert.equal(a.supply, 140125); // 1,401.25
  assert.equal(a.vat, 14013); // 140.125 → 140.13 (half-up)
  assert.equal(a.total, 154138);
  assert.equal(formatMoney(a.total, 'USD'), 'US$ 1,541.38');
});

test('AC3 최대 등록톤수를 넘는 대역은 계산 거부', () => {
  assert.throws(() => calcAmount(krw, 'TON_1000_PLUS', '2026-12-09'), (e) => e instanceof PricingError && e.code === 'BAND_OVER_MAX');
  assert.equal(isBandAllowed('TON_100_1000', 'TON_100_1000'), true);
  assert.deepEqual(allowedBands('TON_10_100').map((b) => b.code), ['TON_1_10', 'TON_10_100']);
});

test('AC4 가격 유효기간: 기준일에 유효한 가격만 사용', () => {
  assert.equal(calcAmount(krw, 'TON_100_1000', '2026-12-31').dataCost, 9800000);
  assert.equal(calcAmount(krw, 'TON_100_1000', '2027-01-01').dataCost, 10500000);
});

test('AC5 판매중지 · 별도협의 · 가격 미등록은 거부', () => {
  assert.throws(() => calcAmount({ ...krw, status: 'STOPPED' }, 'TON_1_10', '2026-12-09'), /판매 중지/);
  assert.throws(() => calcAmount({ ...krw, negotiable: true }, 'TON_1_10', '2026-12-09'), (e) => e.code === 'NEGOTIABLE');
  assert.throws(() => calcAmount({ ...krw, prices: [] }, 'TON_1_10', '2026-12-09'), (e) => e.code === 'NO_PRICE');
});

test('AC6 스냅샷은 이후 상품 가격 변경의 영향을 받지 않음 (가이드 3.4)', () => {
  const p = structuredClone(krw);
  const snap = priceSnapshot(p, 'TON_1_10', '2026-12-09', 'CT-v1');
  p.prices[0].dataCost = 9999999;
  p.adminFee = 0;
  assert.equal(snap.dataCost, 1200000);
  assert.equal(snap.total, 1683000);
  assert.ok(Object.isFrozen(snap));
});

test('AC7 표시 금액 → 최소 단위 변환', () => {
  assert.equal(toMinor('1,250.5', 'USD'), 125050);
  assert.equal(toMinor('1200000', 'KRW'), 1200000);
  assert.throws(() => toMinor('10.5', 'KRW'), /소수 0자리/);
  assert.throws(() => toMinor('abc', 'EUR'), /형식/);
  assert.equal(formatMoney(5313000, 'KRW'), '₩ 5,313,000');
  assert.equal(bandRank('TON_1000_PLUS'), 4);
});
