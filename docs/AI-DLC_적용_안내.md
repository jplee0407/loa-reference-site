# 이 저장소에서 AI-DLC를 어떻게 적용했는가

> 사내 「AI 기반 소프트웨어 개발 가이드북」(AI-DLC)의 절차를 LOA 시제품에 그대로 적용한 기록이다. 컨설턴트 · 경영진 · 다음 개발자가 "무엇을 근거로, 어떤 순서로 만들었는가"를 저장소만 보고 따라갈 수 있게 하는 것이 목적이다.
> **검토 가정:** 이번에는 사람이 맡는 결정 · 리뷰 단계를 Claude가 수행한 것으로 가정했다. 운영 개발에서는 개발 리드가 직접 승인 · 서명한다.

## 1. 단계별 산출물 지도

| AI-DLC 단계 | 하는 일 | 이 저장소의 산출물 |
|---|---|---|
| **Inception** S1 Intent | 목표 · 사용자 · 완료 상태 1쪽 | [`docs/intent/INTENT-001`](intent/INTENT-001_LOA참조권_시제품.md) |
| S2 Mob Elaboration | 사용자 스토리 · 미결 질문 | [`user-stories.md`](inception/user-stories.md), [`open-questions.md`](inception/open-questions.md) |
| S3 시제품 | 동작하는 화면으로 요건 확정 | **이 사이트 자체** — 컨설턴트 논의 후 open-questions 결정 |
| S4 규칙 파일 | 구조 · 업무 규칙 · 금지 사항 | [`CLAUDE.md`](../CLAUDE.md), [`allowed-libs.md`](allowed-libs.md) |
| S5 Unit 분해 | 맥락 단위로 분해 · 순서 | [`units.md`](inception/units.md) (U1~U8) |
| **Construction** S6 Bolt | 인수조건 → 테스트 → 계획 → 생성 → 검증 → 리뷰 | [`bolts/`](construction/bolts) BOLT-01~08, [`reviews/`](construction/reviews), `tests/` |
| 결정 기록 | 결정과 이유 | [`decisions/`](decisions) ADR-001~004 |
| S7 통합 검증 | 전체 시나리오 | `tests/e2e/run.mjs`, BOLT-08 결과표 |
| **Operations** S8 배포 · 인계 | 배포, 운영 매뉴얼, 장애 대응 | `.github/workflows/`, [`operations/`](operations), `.claude/skills/`, `.claude/agents/`, [`incidents/TEMPLATE.md`](incidents/TEMPLATE.md) |

## 2. 커밋 이력으로 보는 Bolt

`git log --oneline`을 보면 Bolt마다 **테스트 커밋이 구현 커밋보다 먼저** 있다(테스트 먼저 원칙). 각 커밋 메시지는 Bolt 번호로 시작한다.

## 3. 운영관리를 위한 장치 (가이드 5.6.5)

| 운영 리스크 (가이드북 5.3) | 이 저장소의 예방 장치 |
|---|---|
| 이해 부채 | 리뷰 기록의 질의응답, BOLT 문서의 진행 기록 |
| 중복 · 불일치 | CLAUDE.md 3장 공통 모듈 표, 업무 규칙은 `app/js/core/` 한 곳 |
| 의도 유실 | INTENT · ADR · open-questions가 저장소에 있음 |
| 구조 편차 | CLAUDE.md 2장 계층 규칙, code-reviewer 서브에이전트 |
| 숨은 결함 · 의존성 | 단위 33개 + E2E 11개, CI, 승인 라이브러리 1종 고정 |

## 4. 시제품 → 운영 개발로 넘어갈 때

1. 컨설턴트 논의로 `open-questions.md`의 결정 칸을 채운다.
2. 결정마다 `impact-analyzer`로 영향 범위를 확인하고, core 상수 · 테스트 · CLAUDE.md를 고친다.
3. 운영 개발은 이 화면 코드를 옮기지 않는다. **`app/js/core/`와 `tests/`는 TypeScript로 옮겨 회귀 기준으로 재사용**하고, 화면 · 서버는 가이드 5.3 기술 스택으로 새로 Unit 분해한다(ADR-002).
4. 리뷰 후속 O1~O4(서버 권한 강제, 비밀번호 해시, PDF 생성, HTML 화이트리스트)를 첫 Unit으로 잡는다.
