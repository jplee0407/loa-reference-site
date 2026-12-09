---
name: incident-triage
description: LOA 사이트 장애 · 문의가 접수되면 긴급도(P1~P4)를 분류하고 맞는 플레이북으로 넘긴다. 장애 접수 직후 사용.
---
# 장애 1차 분류 (가이드 5.6.5 운영 단계, 가이드북 8장)

입력: 접수 내용(누가 · 언제 · 어떤 화면 · 무엇이 · 재현 여부). 개인정보는 마스킹된 것만 받는다.

| 긴급도 | 기준 | 다음 단계 |
|---|---|---|
| P1 | 견적 · 계약 금액 오류, 개인정보 노출(타 회원 건 조회 포함), 사이트 전체 중단 | 즉시 담당자 호출, `incident-amount-mismatch` 또는 접근 차단 조치 |
| P2 | 구매 신청 · 상태 변경 불가 (우회 없음) | 당일 처리, `docs/operations/runbook.md` 2장 |
| P3 | 메일 미발송, 엑셀 등록 실패 등 우회 가능 | `incident-mail-not-sent` 등 플레이북 |
| P4 | 개선 요청 · 문의 | 변경 요청으로 전환, `docs/inception/open-questions.md` 또는 이슈 등록 |

절차:
1. 위 표로 긴급도를 정하고 근거를 한 줄로 쓴다.
2. 재현 정보(계정 역할, 구매 건 번호, 상태, 시각)를 정리한다.
3. 해당 플레이북을 실행하거나 담당자에게 넘긴다.
4. 처리 후 `docs/incidents/INC-YYYYMMDD-nn.md`에 기록한다(템플릿: docs/incidents/TEMPLATE.md).
