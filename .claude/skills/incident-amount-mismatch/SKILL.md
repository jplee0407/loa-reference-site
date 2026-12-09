---
name: incident-amount-mismatch
description: 견적서 · 계약서 금액이 원장 가격과 다르다는 신고(P1)를 조사할 때 사용.
---
# 금액 불일치 조사

1. 구매 건/견적 번호로 `priceSnapshot`을 확인한다. 스냅샷과 화면 표시가 다르면 → 표시 버그(`formatMoney`).
2. 스냅샷과 **당시** 원장 가격이 다르면 → 상품 가격 변경 이력(감사 로그 `PRODUCT_UPDATE`, `PRODUCT_IMPORT`) 시각과 견적 시각을 비교한다. 견적 후 가격이 바뀐 것은 정상(가이드 3.4 스냅샷 원칙).
3. 계산 자체가 틀리면 → `tests/pricing.test.mjs`에 해당 사례를 **실패하는 테스트로 먼저 추가**하고 `core/pricing.js`를 고친다.
4. 이미 발송된 견적 · 계약서가 있으면 화학규제본부 담당자에게 보고하고, 정정 여부는 사람이 결정한다.
5. 원인과 재발 방지책을 INC 기록과 CLAUDE.md "배운 점"에 남긴다.
