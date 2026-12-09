// 입력 검증 — 가이드 4.5, 4.8

// CAS No.: 2~7자리-2자리-체크디지트. 체크디지트 = Σ(자리값 × 오른쪽부터 위치) mod 10
export function isValidCas(cas) {
  const m = /^(\d{2,7})-(\d{2})-(\d)$/.exec(String(cas || '').trim());
  if (!m) return false;
  const digits = (m[1] + m[2]).split('').reverse().map(Number);
  const sum = digits.reduce((acc, d, i) => acc + d * (i + 1), 0);
  return sum % 10 === Number(m[3]);
}

export function normalizeBizNo(s) {
  return String(s || '').replace(/[^0-9]/g, '');
}

export function formatBizNo(s) {
  const n = normalizeBizNo(s);
  return n.length === 10 ? `${n.slice(0, 3)}-${n.slice(3, 5)}-${n.slice(5)}` : s;
}

// 사업자등록번호 체크섬 (국세청 공개 산식)
export function isValidBizNo(s) {
  const n = normalizeBizNo(s);
  if (!/^\d{10}$/.test(n)) return false;
  const d = n.split('').map(Number);
  const w = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += d[i] * w[i];
  sum += Math.floor((d[8] * 5) / 10);
  return (10 - (sum % 10)) % 10 === d[9];
}

export function isValidEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim());
}

// 영문 · 숫자 포함 8자 이상
export function passwordProblem(pw) {
  const s = String(pw || '');
  if (s.length < 8) return '8자 이상이어야 합니다';
  if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return '영문과 숫자를 모두 포함해야 합니다';
  return null;
}

export function isValidLoginId(s) {
  return /^[a-z][a-z0-9_]{3,19}$/.test(String(s || ''));
}

export const LOGIN_LOCK_FAILS = 5;
