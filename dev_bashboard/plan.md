# 개발 프로세스 대시보드 — 구현 계획 (Plan)

> 작성일: 2026-12-17 · 단계: 2단계 Plan · 다음 단계: 3단계 Implement
> 대상: 팀 공유용 Claude Artifact (더미데이터, 외부 연결 없음)

---

## 1. 확정된 결정 사항

| 항목 | 결정 | 근거 |
|---|---|---|
| 구현 방식 | 직접 작성한 HTML 페이지 (Artifact 타입 미사용) | 탭·칸반·필터 등 조작 UI가 필요 |
| 데이터 | JS 더미데이터, 외부 API·DB 연결 없음 | 1단계 유의사항 |
| 더미 주제 | **사내 AI 챗봇 도입** 프로젝트 | 사용자 선택 |
| 권한 | **전원 보기전용**. 페이지 안에서는 아무도 데이터를 바꿀 수 없음. 데이터 수정은 게시자가 Claude로 새 버전을 게시 | 사용자 선택. "게시자만 수정"을 Artifact 기본 권한으로 충족 |
| 테스트 | **로직만 자동 테스트** (Node 내장 `node:test`). UI는 테스트하지 않고 사용자가 직접 확인 | 사용자 선택 |
| 언어 | 한국어 | — |

### 권한 모델 상세
- **게시자(owner)**: Artifact 새 버전 게시 권한 = 유일한 데이터 수정 경로.
- **팀원(viewer)**: claude.ai에서 공유받아 보기만 함.
- 페이지 안에서 허용되는 조작은 **보기 상태만** 바꿈 (데이터는 안 바뀜):
  탭 이동, 필터·검색·정렬, 카드 상세 보기, 다크모드 전환.
- 칸반은 **드래그 없음**. 카드를 누르면 상세 패널(읽기 전용)이 열림.
- 페이지 상단에 `👁️ 보기 전용 · 데이터는 게시자가 업데이트합니다` 배지와 "최종 데이터 갱신일" 표시.
- 공유 범위 설정은 게시자가 claude.ai Artifact 페이지에서 직접 함 (Claude가 바꿀 수 없음).

---

## 2. 파일 구조

테스트를 위해 로직을 화면 코드와 분리하고, `publish_files`로 여러 파일을 한 번에 게시합니다.

```
LAB_1_artifact/
├─ plan.md              ← 이 문서
├─ index.html           ← 화면 구조 + CSS (Rail, 4개 화면 틀)
├─ data.js              ← 더미데이터 (window.DATA / module.exports 겸용)
├─ logic.js             ← 순수 함수: KPI 계산·필터·정렬·날짜 (브라우저/Node 겸용)
├─ app.js               ← 렌더링, 라우팅, 모션, 다크모드 (DOM 담당)
└─ tests/
   └─ logic.test.js     ← node --test 로 실행
```

- `data.js`, `logic.js`는 UMD 패턴으로 작성해서 브라우저(`<script src>`)와 Node(`require`) 양쪽에서 동작.
- 외부 라이브러리 없음 (차트는 HTML 막대 + 인라인 SVG로 직접 그림). 폰트만 Google Fonts.

---

## 3. 데이터 모델

```js
DATA = {
  project:    { name, startDate, endDate, updatedAt },
  members:    [{ id, name, role }],                         // 6명
  milestones: [{ id, title, start, end, status, owner }],   // 5개
  tasks:      [{ id, title, milestoneId, status, assignee, due }],   // 24개 (칸반)
  issues:     [{ id, title, severity, status, assignee, milestoneId, createdAt, resolvedAt }], // 25건
  docs:       [{ id, title, type, version, updatedAt, author, milestoneId }], // 10건
  snapshots:  [{ week, openIssues, doneTasks, progress }]   // 주간 기록 8주 (추이 차트·증감 계산용)
}
```

| 필드 | 값 |
|---|---|
| milestone.status | `done` / `active` / `planned` / `delayed` |
| task.status | `todo` / `doing` / `review` / `done` |
| issue.severity | `critical` / `high` / `medium` / `low` |
| issue.status | `open` / `in-progress` / `resolved` / `closed` |
| doc.type | `기획안` / `PRD` / `설계서` / `회의록` |

### 더미 시나리오: 사내 AI 챗봇 도입 (2026-10-01 ~ 2027-03-31)
기준일은 오늘(2026-12-17)이며, 날짜 계산은 항상 사용자 로컬 날짜로 합니다.

| ID | 마일스톤 | 기간 | 상태 |
|---|---|---|---|
| M1 | 기획·요구사항 정의 | 10/01 ~ 10/31 | ✅ done |
| M2 | PoC (모델 선정·RAG 검증) | 11/01 ~ 11/30 | ✅ done |
| M3 | 파일럿 구축 (사내 문서 연동·SSO) | 12/01 ~ 01/15 | 🔄 active |
| M4 | 파일럿 운영·평가 (2개 부서) | 01/16 ~ 02/28 | planned |
| M5 | 전사 확산·교육 | 03/01 ~ 03/31 | planned |

팀원 6명: PM, AI 엔지니어 2, 백엔드, 프론트엔드, 보안 담당.
이슈 예: "사내 문서 검색 시 권한 없는 문서 노출"(critical, M3), "응답 지연 5초 초과"(high, M3) 등.
화면 하단에 `※ 예시 데이터입니다` 문구를 한 번 표시합니다.

---

## 4. 화면 설계

### 4.1 레이아웃: Navigation Rail
```
┌────┬───────────────────────────────────────┐
│ ▣  │  사내 AI 챗봇 도입        👁️ 보기 전용 │
│개요│───────────────────────────────────────│
│ ▤  │                                       │
│일정│            (현재 화면)                 │
│ ⚠  │                                       │
│이슈│                                       │
│ ▢  │                                       │
│문서│                                       │
│    │                                       │
│ ◐  │  ※ 예시 데이터입니다                    │
└────┴───────────────────────────────────────┘
```
- 왼쪽 고정 Rail(폭 약 80px): 아이콘(인라인 SVG) + 라벨, 선택 항목은 남색 알약 모양 표시.
- Rail 맨 아래에 다크모드 전환 버튼.
- **폭 600px 이하**: Rail이 화면 아래 탭바로 바뀜 (같은 4개 항목 + 테마 버튼).
- 화면 주소: `#overview` · `#schedule` · `#issues` · `#docs`. 새로고침·링크 공유 시 같은 화면이 열림.

### 4.2 개요 (`#overview`)
- **KPI 카드 5개** (숫자 + 지난주 대비 증감 이모지)
  1. 전체 진행률 % (완료 작업 / 전체 작업)
  2. 열린 이슈 수
  3. Critical 이슈 수
  4. 다음 마일스톤까지 남은 일수 (D-day)
  5. 이번 주 완료 작업 수
- **마일스톤 진행 막대**: 5개 마일스톤별 진행률 막대 + 상태 이모지.
- **이슈 심각도 분포**: 가로 막대 4개 (critical/high/medium/low).
- **주간 추이 차트**: 8주간 열린 이슈 수 꺾은선 (SVG).
- 화면 제목은 핵심 결론으로 씀. 예: "파일럿 구축 62% — Critical 이슈 2건 해결 필요".

### 4.3 일정 (`#schedule`)
- **마일스톤 타임라인 (간트형)**: 월 눈금(10월~3월), 마일스톤별 기간 막대, 오늘 표시 세로선. 막대 안은 진행률만큼 진하게 칠함.
- **칸반 보드 (읽기 전용)**: 할 일 / 진행 중 / 리뷰 / 완료 4열, 열마다 카드 수 표시.
  - 상단에 마일스톤 필터 (전체 / M1~M5).
  - 카드: 제목, 담당자, 마감일, 마감 지남 표시.
  - 카드를 누르면 오른쪽 상세 패널(읽기 전용)이 열림. 모바일에서는 아래에서 올라오는 시트.
  - 모바일에서는 4열을 가로로 넘겨 봄 (scroll-snap).

### 4.4 이슈 (`#issues`)
- **필터 바**: 심각도 · 상태 · 담당자 · 마일스톤 드롭다운 + 제목 검색 + 초기화 버튼. 결과 건수 표시.
- **테이블 열**: ID · 제목 · 심각도 · 상태 · 담당자 · 연결 마일스톤 · 등록일.
- 열 제목을 누르면 정렬. 심각도는 critical→low 순서로 정렬.
- 연결 마일스톤 칸을 누르면 `#schedule`로 이동해 그 마일스톤을 강조.
- 모바일에서는 행이 카드형으로 쌓임 (`.stack`).
- 필터 상태는 각자 브라우저(localStorage)에 기억. 데이터가 아니라 보기 설정이라 권한과 무관.

### 4.5 문서 (`#docs`)
- 종류 탭: 전체 / 기획안 / PRD / 설계서 / 회의록.
- 목록 열: 문서명 · 종류 · 버전 · 최종 수정일 · 작성자 · 연결 마일스톤.
- 기본 정렬은 최종 수정일 최신순. 7일 안에 수정된 문서는 `🆕` 표시.

---

## 5. 디자인 시스템

### 5.1 색상
| 토큰 | 라이트 | 다크 | 용도 |
|---|---|---|---|
| `--brand` | `#1428A0` | `#6F86FF` | 메인 남색: Rail 선택, 버튼, 진행 막대 |
| `--bg` | `#FFFFFF` | `#0B1030` | 배경 |
| `--surface` | `#F3F5FC` | `#141B45` | 카드, 패널 |
| `--ink` | `#0F1533` | `#E8EBFA` | 본문 글자 |
| `--muted` | `#5A6286` | `#9AA3C9` | 보조 글자 |
| `--critical` | `#D92D20` | `#FF6B5E` | Critical·지연 |
| `--warn` | `#E08A00` | `#FFB547` | High·임박 |
| `--ok` | `#1E9E5A` | `#4CD38A` | 완료 |

- 다크모드에서 남색 `#1428A0`은 배경에 묻혀서, 같은 계열의 밝은 남색 `#6F86FF`로 바꿔 씀.
- 색만으로 상태를 구분하지 않음. 이모지와 글자를 함께 표시.

### 5.2 글꼴
- `Pretendard` (CDN: cdn.jsdelivr.net/npm) → 대체 글꼴 `Noto Sans KR`, `system-ui`.
- 화면 제목 32~40px, 본문 16px, 최소 13px. KPI 숫자는 크게(40px 이상) + 고정폭 숫자(`tabular-nums`)로 표시해 카운트업할 때 흔들리지 않게 함.

### 5.3 이모지 규칙 (가독성용)
| 의미 | 이모지 | 사용처 |
|---|---|---|
| O / X | ⭕ / ❌ | 예·아니오 값 (예: 마감 준수 여부) |
| 완료 체크 | ✅ | 완료 작업·마일스톤·해결된 이슈 |
| 진행 중 | 🔄 | active 마일스톤, doing 작업 |
| 지연·위험 | ⚠️ | delayed, 마감 지남 |
| 증가 / 감소 / 변화 없음 | 🔺 / 🔻 / ➖ | KPI 증감 |
| 방향 (다음 단계·이동) | ➡️ | "다음 마일스톤 ➡️", 링크 이동 |
| 신규 | 🆕 | 최근 수정 문서 |
| 보기 전용 | 👁️ | 권한 배지 |

- **좋고 나쁨은 색으로 구분**: 같은 🔺라도 "완료 작업 🔺"는 초록, "열린 이슈 🔺"는 빨강.
  KPI마다 `higherIsBetter` 값을 두고 로직에서 판정.
- Rail 메뉴 아이콘은 이모지 대신 인라인 SVG를 씀 (일관된 선 굵기).

### 5.4 다크모드
- Rail 하단의 테마 버튼으로 전환: 라이트 → 다크 → 시스템 설정 순서로 돌아감.
- 선택값은 localStorage에 저장. 저장값이 없으면 viewer의 `data-theme`나 OS 설정을 따름.
- CSS는 `light-dark()` 변수 하나로 관리하고, `:root[data-theme=dark|light]`로 강제 지정.
- 전환 시 배경·글자색이 200ms 동안 부드럽게 바뀜.

---

## 6. 모션 그래픽 (절제된 사용)

| 대상 | 효과 | 시간 | 실행 시점 |
|---|---|---|---|
| KPI 숫자 | 0 → 값 카운트업 (ease-out) | 700ms | 화면 처음 열 때 1회 |
| KPI 증감 이모지 | 살짝 떠오르며 나타남 | 300ms | 카운트업 끝난 뒤 |
| 진행률·심각도 막대 | 너비 0 → 값 (왼쪽에서 오른쪽) | 600ms, 항목마다 60ms 간격 | 화면 처음 열 때 |
| 꺾은선 차트 | 선이 왼쪽에서 오른쪽으로 그려짐 (stroke-dashoffset) | 800ms | 화면 처음 열 때 |
| 타임라인 막대 | 시작일에서 종료일 방향으로 늘어남 | 600ms | 화면 처음 열 때 |
| 오늘 표시선 | 페이드인 | 300ms | 타임라인 뒤 |
| 화면 전환 | 페이드 + 8px 위로 이동 | 150ms | 탭 이동 |
| 필터 결과 | 건수 숫자만 카운트 변화 | 300ms | 필터 변경 |
| 상세 패널 | 오른쪽에서 밀려 들어옴 | 200ms | 카드 클릭 |

**금지 규칙**
- 무한 반복 애니메이션 금지 (깜빡임, 맥박, 회전 로딩 등).
- 같은 화면에 다시 들어올 때는 애니메이션을 반복하지 않음 (세션당 1회).
- 바운스, 흔들림, 3D 뒤집기, 패럴랙스 금지.
- `prefers-reduced-motion: reduce`이면 모든 모션을 끄고 최종 값을 바로 표시.
- `transform`·`opacity`·`width`·`stroke-dashoffset`만 애니메이션 (레이아웃 흔들림 방지).

---

## 7. 로직 함수 (`logic.js`)와 테스트

### 7.1 함수 목록
| 함수 | 역할 |
|---|---|
| `progress(tasks)` | 완료 작업 비율 (%) |
| `milestoneProgress(milestoneId, tasks)` | 마일스톤별 진행률 |
| `openIssueCount(issues)` | open + in-progress 건수 |
| `countBySeverity(issues)` | 심각도별 건수 |
| `nextMilestone(milestones, today)` | 오늘 이후 가장 가까운 미완료 마일스톤 + 남은 일수 |
| `delta(curr, prev, higherIsBetter)` | 증감값 + 이모지(🔺/🔻/➖) + good/bad 판정 |
| `filterIssues(issues, {severity, status, assignee, milestoneId, q})` | 조건 AND 필터, 제목 검색은 대소문자 무시 |
| `sortIssues(issues, key, dir)` | 정렬 (심각도는 순위 기준) |
| `groupTasksByStatus(tasks, milestoneId?)` | 칸반 4열 그룹 |
| `timelinePos(date, start, end)` | 타임라인 위치 (%) |
| `daysBetween(a, b)` / `parseLocalDate(s)` | 로컬 날짜 기준 계산 (UTC로 하루 밀리는 문제 방지) |
| `isOverdue(task, today)` | 마감이 지났고 미완료면 true |
| `isRecent(doc, today, days=7)` | 🆕 표시 여부 |
| `validateData(DATA)` | 데이터 정합성 검사: 없는 milestoneId·assignee 참조, 시작일>종료일, 중복 ID |

### 7.2 테스트 (`tests/logic.test.js`, `node --test`)
- 각 함수마다 정상 동작 + 경계 사례 (빈 배열, 0으로 나누기, 같은 값 증감 ➖, 오늘이 마감일인 경우, 모든 마일스톤 완료 시 `nextMilestone`이 null).
- 필터 조합 (심각도+담당자+검색), 필터 없음 = 전체.
- 날짜: `'2026-12-17'`을 로컬 날짜로 해석하는지, 월말·연말을 넘기는 계산.
- **더미데이터 자체 검증**: `validateData(DATA)`가 오류 0건.
- UI·DOM은 테스트하지 않음 (사용자가 직접 확인).

---

## 8. 구현 순서 (3단계 Implement)

1. `data.js`: 사내 AI 챗봇 더미데이터 작성
2. `logic.js` + `tests/logic.test.js`: 함수 작성 → `node --test` 통과
3. `index.html`: Rail 레이아웃, 색상 변수, 다크모드, 반응형 (600px 기준)
4. `app.js`: 라우팅 → 개요 → 일정(타임라인·칸반) → 이슈 → 문서 순서로 렌더링
5. 모션 적용 + `prefers-reduced-motion` 처리
6. 테스트 재실행 → `publish_files`로 Artifact 게시 → 링크 전달
7. 사용자가 UI를 직접 확인 → 피드백 반영

## 9. Artifact 제약 체크리스트
- [ ] 외부 요청 없음 (fetch 금지). 폰트 CDN만 허용 목록 안에서 사용
- [ ] `<title>` + `<meta name="claude:search">` 포함
- [ ] alert/confirm 사용 안 함. 대화상자는 페이지 안에 직접 만듦
- [ ] localStorage는 try/catch로 감싸고, 없어도 정상 동작
- [ ] 폭 360px에서 가로 스크롤 생기지 않음
- [ ] 스크립트 오류 하나로 화면 전체가 비지 않도록 `<body>` 맨 끝에 스크립트 배치
- [ ] 게시 후 공유 범위는 게시자가 claude.ai에서 직접 설정

## 10. 범위 밖 (이번에 하지 않음)
- 페이지 안에서 데이터 편집, 칸반 드래그, 실시간 공유 (DB 연결 필요 → 이후 단계에서 검토)
- 실제 Jira·Notion 등 외부 도구 연동
- UI 자동 테스트
