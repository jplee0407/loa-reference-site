// 접근 권한 — 가이드 4.4 (IDOR 방지), 4.5 (본인 건만, 미결 Q2)
export const SHARE_WITHIN_COMPANY = false; // 미결 Q2

export function canViewOrder(user, order) {
  if (!user || !order) return false;
  if (user.kind === 'admin') return true; // OPERATOR · VIEWER 모두 조회 가능
  if (user.kind !== 'member') return false;
  if (order.memberId && order.memberId === user.id) return true;
  if (SHARE_WITHIN_COMPANY && order.companyId && order.companyId === user.companyId) return true;
  return false;
}

export function canManageOrders(user) {
  return user?.kind === 'admin' && user.role === 'OPERATOR';
}

export function canSeePrices(user) {
  return !!user; // 미결 Q1: 회원에게만
}

export function actorOf(user) {
  if (!user) return null;
  return user.kind === 'admin' ? { type: 'ADMIN', id: user.id, role: user.role } : { type: 'BUYER', id: user.id };
}
