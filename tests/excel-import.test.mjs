// BOLT-03 엑셀 일괄 등록 (가이드 4.8, 원칙 3.3, 미결 Q3)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRows, summarize, applyImport, rowsFromSheet, COLUMNS } from '../app/js/core/excelImport.js';

const ctx = { products: [{ id: 'P1', casNo: '108-88-3', categoryCode: 'C-ORG' }], categoryCodes: new Set(['C-ORG', 'C-INO']) };
const row = (o = {}) => ({
  categoryCode: 'C-ORG', nameKo: '아세톤', nameEn: 'Acetone', casNo: '67-64-1', ecNo: '200-662-2', keNo: 'KE-00001',
  maxBand: 'TON_10_100', regType: '공동등록', simplified: 'N', csrIncluded: 'Y', leadRegistrant: '데모화학',
  cost_TON_1_10: '1000000', cost_TON_10_100: '3000000', cost_TON_100_1000: '', cost_TON_1000_PLUS: '',
  adminFee: '300000', currency: 'KRW', ...o,
});

test('AC1 정상 / 중복 / 오류 분류', () => {
  const res = validateRows([row(), row({ casNo: '108-88-3', nameKo: '톨루엔' }), row({ casNo: '108-88-4' })], ctx);
  assert.deepEqual(res.map((r) => r.status), ['OK', 'DUP', 'ERROR']);
  assert.equal(res[1].targetId, 'P1');
  assert.match(res[2].errors[0], /체크디지트/);
  assert.deepEqual(summarize(res), { total: 3, ok: 1, dup: 1, error: 1, applicable: 2 });
  assert.equal(res[0].rowNo, 2);
});

test('AC2 필수값 · 코드값 · 금액 형식 검사', () => {
  const [r] = validateRows([row({ nameKo: '', categoryCode: 'X', currency: 'JPY', simplified: '예' })], ctx);
  assert.equal(r.status, 'ERROR');
  const msg = r.errors.join(' / ');
  for (const k of ['물질명(국문) 누락', '없는 카테고리 코드', '통화는', '간소화 여부']) assert.ok(msg.includes(k), k);
});

test('AC3 최대톤수 초과 대역의 가격 · 허용 대역의 가격 누락은 오류', () => {
  const [a] = validateRows([row({ cost_TON_100_1000: '5000000' })], ctx);
  assert.match(a.errors.join(), /넘는 대역/);
  const [b] = validateRows([row({ cost_TON_10_100: '' })], ctx);
  assert.match(b.errors.join(), /자료비용 누락: TON_10_100/);
});

test('AC4 파일 안의 중복 행은 두 번째를 오류로', () => {
  const res = validateRows([row(), row()], ctx);
  assert.deepEqual(res.map((r) => r.status), ['OK', 'ERROR']);
  assert.match(res[1].errors[0], /2행/);
});

test('AC5 USD 소수 금액은 센트로 변환', () => {
  const [r] = validateRows([row({ currency: 'USD', adminFee: '250.5', cost_TON_1_10: '1150.75', cost_TON_10_100: '3900.1' })], ctx);
  assert.equal(r.status, 'OK');
  assert.equal(r.data.adminFee, 25050);
  assert.deepEqual(r.data.prices.map((p) => p.dataCost), [115075, 390010]);
});

test('AC6 반영: 정상은 신규, 중복은 갱신(이전 가격은 기간 종료), 오류는 제외', () => {
  const products = [{ id: 'P1', casNo: '108-88-3', categoryCode: 'C-ORG', nameKo: '톨루엔', prices: [{ band: 'TON_1_10', dataCost: 1, validFrom: '2026-01-01' }] }];
  const res = validateRows([row(), row({ casNo: '108-88-3', nameKo: '톨루엔(갱신)' }), row({ casNo: 'bad' })], ctx);
  let n = 0;
  const out = applyImport(products, res, { newId: () => `NEW${++n}`, today: '2026-12-09' });
  assert.equal(out.created, 1);
  assert.equal(out.updated, 1);
  assert.equal(out.products.length, 2);
  const p1 = out.products.find((p) => p.id === 'P1');
  assert.equal(p1.nameKo, '톨루엔(갱신)');
  assert.equal(p1.prices[0].validTo, '2026-12-08');
  assert.equal(p1.prices.at(-1).validFrom, '2026-12-09');
  assert.equal(products[0].nameKo, '톨루엔'); // 입력 불변
});

test('AC7 엑셀 헤더(한글) → 내부 키 변환', () => {
  const obj = Object.fromEntries(COLUMNS.map((c) => [c.header, c.key === 'casNo' ? ' 67-64-1 ' : 'x']));
  const [r] = rowsFromSheet([obj]);
  assert.equal(r.casNo, '67-64-1');
});
