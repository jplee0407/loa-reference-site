// BOLT-02 인수조건 → 테스트 (가이드 4.3, 3.5, ADR-004)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTransition, applyTransition, nextActions, canRequestRevision, TRANSITIONS, STATES } from '../app/js/core/orderState.js';

const OP = { type: 'ADMIN', id: 'A1', role: 'OPERATOR' };
const VIEWER = { type: 'ADMIN', id: 'A2', role: 'VIEWER' };
const ME = { type: 'BUYER', id: 'M1' };
const OTHER = { type: 'BUYER', id: 'M2' };
const base = { id: 'O1', memberId: 'M1', status: 'REQUESTED' };
const at = '2026-12-09T10:00:00';

test('AC1 정상 흐름: 신청 → 승인 → 청구 → 입금 → 발급', () => {
  let o = { ...base, signedReceivedAt: at };
  const steps = [
    ['APPROVED', (x) => ({ ...x, invoiceListedAt: at })],
    ['INVOICED', (x) => x],
    ['PAID', (x) => ({ ...x, loaFile: { name: 'loa.pdf' } })],
    ['ISSUED', (x) => x],
  ];
  const hist = [];
  for (const [to, prep] of steps) {
    const r = applyTransition(o, to, OP, at);
    hist.push(r.history);
    o = prep(r.order);
  }
  assert.equal(o.status, 'ISSUED');
  assert.deepEqual(hist.map((h) => `${h.from}>${h.to}`), ['REQUESTED>APPROVED', 'APPROVED>INVOICED', 'INVOICED>PAID', 'PAID>ISSUED']);
});

test('AC2 날인본 수령 확인 전에는 승인 불가', () => {
  const r = canTransition(base, 'APPROVED', OP);
  assert.equal(r.ok, false);
  assert.match(r.reason, /날인본/);
});

test('AC3 발행 목록 전달 전에는 청구 불가, 발급서 없이 발급 불가', () => {
  assert.match(canTransition({ ...base, status: 'APPROVED' }, 'INVOICED', OP).reason, /발행 목록/);
  assert.match(canTransition({ ...base, status: 'PAID' }, 'ISSUED', OP).reason, /발급서/);
});

test('AC4 단계 건너뛰기 · 되돌리기 불가', () => {
  assert.equal(canTransition({ ...base, signedReceivedAt: at }, 'PAID', OP).ok, false);
  assert.equal(canTransition({ ...base, status: 'PAID' }, 'APPROVED', OP).ok, false);
  assert.equal(canTransition({ ...base, status: 'ISSUED' }, 'CANCELED', OP).ok, false);
});

test('AC5 구매자는 본인 건을 신청 단계에서만 취소', () => {
  assert.equal(canTransition(base, 'CANCELED', ME).ok, true);
  assert.equal(canTransition({ ...base, status: 'APPROVED' }, 'CANCELED', ME).ok, false);
  assert.match(canTransition(base, 'CANCELED', OTHER).reason, /본인/);
  assert.equal(canTransition({ ...base, signedReceivedAt: at }, 'APPROVED', ME).ok, false);
});

test('AC6 관리자 취소는 사유 필수', () => {
  assert.match(canTransition(base, 'CANCELED', OP).reason, /사유/);
  assert.equal(canTransition(base, 'CANCELED', OP, '구매자 요청').ok, true);
  const r = applyTransition({ ...base, status: 'INVOICED' }, 'CANCELED', OP, at, ' 계약 철회 ');
  assert.equal(r.history.reason, '계약 철회');
});

test('AC7 조회 권한 관리자는 어떤 전이도 불가, 버튼도 없음', () => {
  assert.match(canTransition({ ...base, signedReceivedAt: at }, 'APPROVED', VIEWER).reason, /조회 권한/);
  assert.deepEqual(nextActions(base, VIEWER), []);
  assert.equal(canRequestRevision(base, VIEWER), false);
});

test('AC8 nextActions는 표에서만 나오고 막힌 사유를 함께 준다', () => {
  const acts = nextActions(base, OP);
  assert.deepEqual(acts.map((a) => a.to).sort(), ['APPROVED', 'CANCELED']);
  assert.match(acts.find((a) => a.to === 'APPROVED').blockedReason, /날인본/);
  assert.equal(acts.find((a) => a.to === 'CANCELED').reasonRequired, true);
});

test('AC9 보완 요청은 신청 단계 · 운영 관리자만', () => {
  assert.equal(canRequestRevision(base, OP), true);
  assert.equal(canRequestRevision({ ...base, status: 'APPROVED' }, OP), false);
  assert.equal(canRequestRevision(base, ME), false);
});

test('AC10 applyTransition은 입력 주문을 바꾸지 않음 · 표의 모든 상태는 정의됨', () => {
  const o = { ...base, signedReceivedAt: at };
  applyTransition(o, 'APPROVED', OP, at);
  assert.equal(o.status, 'REQUESTED');
  for (const t of TRANSITIONS) assert.ok(STATES[t.from] && STATES[t.to]);
});
