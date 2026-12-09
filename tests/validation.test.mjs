// BOLT-03 입력 검증 (가이드 4.5, 4.8)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidCas, isValidBizNo, formatBizNo, isValidEmail, passwordProblem, isValidLoginId } from '../app/js/core/validate.js';
import { contractFields, canonicalText, sha256Hex } from '../app/js/core/contract.js';
import { docNo, addDays, daysBetween } from '../app/js/core/numbering.js';

test('AC1 CAS 체크디지트', () => {
  for (const ok of ['108-88-3', '67-64-1', '7732-18-5', '50-00-0', '1310-73-2', '7647-01-0']) assert.equal(isValidCas(ok), true, ok);
  for (const bad of ['108-88-4', '67641', '1-23-4', '12345678-12-1', '', null]) assert.equal(isValidCas(bad), false, String(bad));
});

test('AC2 사업자등록번호 체크섬', () => {
  assert.equal(isValidBizNo('124-81-00998'), true);
  assert.equal(isValidBizNo('1248100998'), true);
  assert.equal(isValidBizNo('124-81-00999'), false);
  assert.equal(isValidBizNo('123'), false);
  assert.equal(formatBizNo('1248100998'), '124-81-00998');
});

test('AC3 이메일 · 비밀번호 · 아이디', () => {
  assert.equal(isValidEmail('kim@example.co.kr'), true);
  assert.equal(isValidEmail('kim@ex'), false);
  assert.match(passwordProblem('abc123'), /8자/);
  assert.match(passwordProblem('abcdefgh'), /숫자/);
  assert.equal(passwordProblem('abcd1234'), null);
  assert.equal(isValidLoginId('buyer01'), true);
  assert.equal(isValidLoginId('1buyer'), false);
});

test('AC4 계약서 해시는 필드가 같으면 같고, 금액이 바뀌면 다름', async () => {
  const order = {
    orderNo: 'L-20261209-001', createdAt: '2026-12-09T10:00:00', orYn: false,
    buyer: { companyName: '가나화학', bizNo: '1248100998', name: '김담당', email: 'k@example.com' },
    priceSnapshot: { nameKo: '톨루엔', casNo: '108-88-3', bandLabel: '1 ~ 10 톤/년', dataCost: 1200000, adminFee: 330000, supply: 1530000, vat: 153000, total: 1683000, currency: 'KRW', templateVersion: 'CT-v1' },
  };
  const h1 = await sha256Hex(canonicalText(contractFields(order)));
  const h2 = await sha256Hex(canonicalText(contractFields(structuredClone(order))));
  const changed = structuredClone(order);
  changed.priceSnapshot.total = 1683001;
  const h3 = await sha256Hex(canonicalText(contractFields(changed)));
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.match(h1, /^[0-9a-f]{64}$/);
});

test('AC5 문서번호 · 날짜 계산', () => {
  assert.equal(docNo('Q', '2026-12-09', 3), 'Q-20261209-003');
  assert.equal(addDays('2026-12-25', 14), '2027-01-08');
  assert.equal(daysBetween('2026-11-01', '2026-12-09T09:00:00'), 38);
});
