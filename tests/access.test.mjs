// BOLT-02 권한 (가이드 4.4 IDOR, 8장 검증 기준 4)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canViewOrder, canManageOrders, canSeePrices, actorOf } from '../app/js/core/access.js';

const m1 = { kind: 'member', id: 'M1', companyId: 'C1' };
const m1b = { kind: 'member', id: 'M3', companyId: 'C1' }; // 같은 회사 다른 담당자
const m2 = { kind: 'member', id: 'M2', companyId: 'C2' };
const op = { kind: 'admin', id: 'A1', role: 'OPERATOR' };
const viewer = { kind: 'admin', id: 'A2', role: 'VIEWER' };
const order = { id: 'O1', memberId: 'M1', companyId: 'C1' };
const offline = { id: 'O9', memberId: null, companyId: null };

test('AC1 본인 건만 조회', () => {
  assert.equal(canViewOrder(m1, order), true);
  assert.equal(canViewOrder(m2, order), false);
  assert.equal(canViewOrder(null, order), false);
});

test('AC2 같은 회사 다른 담당자도 기본은 차단 (미결 Q2)', () => {
  assert.equal(canViewOrder(m1b, order), false);
});

test('AC3 비회원 오프라인 건은 관리자만', () => {
  assert.equal(canViewOrder(m1, offline), false);
  assert.equal(canViewOrder(op, offline), true);
  assert.equal(canViewOrder(viewer, offline), true);
});

test('AC4 관리 권한 · 가격 열람 · 주체 변환', () => {
  assert.equal(canManageOrders(op), true);
  assert.equal(canManageOrders(viewer), false);
  assert.equal(canManageOrders(m1), false);
  assert.equal(canSeePrices(null), false);
  assert.equal(canSeePrices(m1), true);
  assert.deepEqual(actorOf(viewer), { type: 'ADMIN', id: 'A2', role: 'VIEWER' });
  assert.deepEqual(actorOf(m1), { type: 'BUYER', id: 'M1' });
});
