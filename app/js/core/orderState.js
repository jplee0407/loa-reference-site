// 구매 건 상태 모델 — 가이드 4.3, ADR-004. 상태 규칙은 이 표 한 곳에서만 정의한다.
export const STATES = Object.freeze({
  REQUESTED: { label: '신청', step: 1 },
  APPROVED: { label: '승인', step: 2 },
  INVOICED: { label: '청구', step: 3 },
  PAID: { label: '입금 완료', step: 4 },
  ISSUED: { label: '발급 완료', step: 5 },
  CANCELED: { label: '취소', step: 0 },
});
export const FLOW = ['REQUESTED', 'APPROVED', 'INVOICED', 'PAID', 'ISSUED'];

// actor: { type: 'BUYER' | 'ADMIN', id, role?: 'OPERATOR' | 'VIEWER' }
export const TRANSITIONS = Object.freeze([
  {
    from: 'REQUESTED', to: 'APPROVED', by: ['ADMIN'], action: '승인',
    guard: (o) => (o.signedReceivedAt ? null : '날인본 수령 확인 후 승인할 수 있습니다'),
  },
  {
    from: 'APPROVED', to: 'INVOICED', by: ['ADMIN'], action: '청구 (세금계산서 발행 확인)',
    guard: (o) => (o.invoiceListedAt ? null : '경영지원실 발행 목록에 넘긴 뒤 청구로 바꿀 수 있습니다'),
  },
  { from: 'INVOICED', to: 'PAID', by: ['ADMIN'], action: '입금 확인' },
  {
    from: 'PAID', to: 'ISSUED', by: ['ADMIN'], action: '발급 완료',
    guard: (o) => (o.loaFile ? null : 'LOA 발급서를 먼저 등록해야 합니다'),
  },
  { from: 'REQUESTED', to: 'CANCELED', by: ['BUYER'], action: '신청 취소' },
  { from: 'REQUESTED', to: 'CANCELED', by: ['ADMIN'], action: '취소', reasonRequired: true },
  { from: 'APPROVED', to: 'CANCELED', by: ['ADMIN'], action: '취소', reasonRequired: true },
  { from: 'INVOICED', to: 'CANCELED', by: ['ADMIN'], action: '취소', reasonRequired: true },
]);

export function stateLabel(s) {
  return STATES[s]?.label ?? s;
}

function find(from, to, actor) {
  return TRANSITIONS.find((t) => t.from === from && t.to === to && t.by.includes(actor?.type));
}

/** @returns {{ok: true} | {ok: false, reason: string}} */
export function canTransition(order, to, actor, reason = '') {
  if (!STATES[to]) return { ok: false, reason: `알 수 없는 상태: ${to}` };
  if (actor?.type === 'ADMIN' && actor.role !== 'OPERATOR') {
    return { ok: false, reason: '조회 권한 관리자는 상태를 바꿀 수 없습니다' };
  }
  if (actor?.type === 'BUYER' && order.memberId !== actor.id) {
    return { ok: false, reason: '본인 구매 건만 처리할 수 있습니다' };
  }
  const t = find(order.status, to, actor);
  if (!t) return { ok: false, reason: `${stateLabel(order.status)} → ${stateLabel(to)} 전이는 허용되지 않습니다` };
  if (t.reasonRequired && !String(reason).trim()) return { ok: false, reason: '취소 사유를 입력해야 합니다' };
  const g = t.guard?.(order);
  if (g) return { ok: false, reason: g };
  return { ok: true };
}

/** 새 주문 객체와 이력 1건을 돌려준다 (입력은 바꾸지 않음). */
export function applyTransition(order, to, actor, at, reason = '') {
  const r = canTransition(order, to, actor, reason);
  if (!r.ok) throw new Error(r.reason);
  const history = { from: order.status, to, actorType: actor.type, actorId: actor.id, reason: String(reason).trim(), at };
  return { order: { ...order, status: to, updatedAt: at }, history };
}

/** 화면 버튼용: 이 주체가 지금 할 수 있는 전이 목록 (guard 불충족도 사유와 함께 포함) */
export function nextActions(order, actor) {
  if (actor?.type === 'ADMIN' && actor.role !== 'OPERATOR') return [];
  return TRANSITIONS.filter((t) => t.from === order.status && t.by.includes(actor?.type)).map((t) => ({
    to: t.to,
    action: t.action,
    reasonRequired: !!t.reasonRequired,
    blockedReason: t.guard?.(order) || null,
  }));
}

// 보완 요청: 신청 단계에서만, 상태는 유지 (미결 Q8)
export function canRequestRevision(order, actor) {
  if (actor?.type !== 'ADMIN' || actor.role !== 'OPERATOR') return false;
  return order.status === 'REQUESTED';
}
