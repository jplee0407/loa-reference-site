// 문서번호 · 날짜 도우미 (순수 함수)
export function ymd(date) {
  const d = new Date(date);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + days);
  return ymd(d);
}

export function daysBetween(fromIso, toIso) {
  const a = new Date(`${fromIso.slice(0, 10)}T00:00:00`);
  const b = new Date(`${toIso.slice(0, 10)}T00:00:00`);
  return Math.round((b - a) / 86400000);
}

// 예: docNo('Q', '2026-12-09', 3) → 'Q-20261209-003'
export function docNo(prefix, isoDate, seq) {
  if (!Number.isInteger(seq) || seq < 1) throw new Error('seq는 1 이상 정수');
  return `${prefix}-${isoDate.replace(/-/g, '')}-${String(seq).padStart(3, '0')}`;
}

export const QUOTE_VALID_DAYS = 30; // 미결 Q5
export const SIGNED_COPY_WAIT_DAYS = 30; // 미결 Q7
export const PAYMENT_DUE_DAYS = 14; // 미결 Q9
