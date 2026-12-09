// 톤수 대역 — 가이드 1.1.3. 거래 단위는 "물질 × 톤수 대역".
export const BANDS = Object.freeze([
  { code: 'TON_1_10', label: '1 ~ 10 톤/년', rank: 1 },
  { code: 'TON_10_100', label: '10 ~ 100 톤/년', rank: 2 },
  { code: 'TON_100_1000', label: '100 ~ 1,000 톤/년', rank: 3 },
  { code: 'TON_1000_PLUS', label: '1,000 톤/년 이상', rank: 4 },
]);

const BY_CODE = new Map(BANDS.map((b) => [b.code, b]));

export function isBandCode(code) {
  return BY_CODE.has(code);
}

export function bandRank(code) {
  const b = BY_CODE.get(code);
  if (!b) throw new Error(`알 수 없는 톤수 대역: ${code}`);
  return b.rank;
}

export function bandLabel(code) {
  return BY_CODE.get(code)?.label ?? code;
}

// 상품의 최대 등록톤수를 넘는 대역은 판매할 수 없다.
export function isBandAllowed(band, maxBand) {
  return bandRank(band) <= bandRank(maxBand);
}

export function allowedBands(maxBand) {
  return BANDS.filter((b) => isBandAllowed(b.code, maxBand));
}
