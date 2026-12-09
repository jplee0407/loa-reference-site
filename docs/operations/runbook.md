# 운영 매뉴얼 (시제품)

## 1. 접속 · 배포

| 항목 | 내용 |
|---|---|
| 접속 주소 | https://jplee0407.github.io/loa-reference-site/ |
| 배포 | `main` 브랜치 push → GitHub Actions `pages.yml`이 `app/`을 Pages로 배포 |
| 점검 | push · PR마다 `ci.yml`이 `npm test` + `npm run e2e` 실행 |
| 로컬 실행 | `npm run serve` → http://localhost:8080 (빌드 불필요) |

## 2. 자주 쓰는 조치

| 상황 | 조치 |
|---|---|
| 화면이 이상하거나 데이터가 꼬임 | 상단 "데이터 초기화" (그 브라우저의 데이터만 초기화) |
| 로그인 5회 실패로 잠김 | 데이터 초기화, 또는 상단 계정 전환 사용 |
| 컨설턴트 메모를 모아야 함 | 각자 "논의 포인트 → 메모 엑셀로 내보내기" 후 취합 → `docs/inception/open-questions.md` 결정 칸 갱신 |
| 미결 질문이 결정됨 | `.claude/agents/impact-analyzer.md`로 영향 범위 확인 → core 상수 · 테스트 · CLAUDE.md 4장 · ADR 갱신 |

## 3. 장애 대응

`.claude/skills/incident-triage` → 긴급도 P1~P4 → 해당 플레이북 → `docs/incidents/` 기록.

| 플레이북 | 위치 |
|---|---|
| 1차 분류 | `.claude/skills/incident-triage/SKILL.md` |
| 금액 불일치 (P1) | `.claude/skills/incident-amount-mismatch/SKILL.md` |
| 메일 미발송 (P3) | `.claude/skills/incident-mail-not-sent/SKILL.md` |

## 4. 운영 지표 (가이드 5.6.5)

`docs/operations/metrics.md`
