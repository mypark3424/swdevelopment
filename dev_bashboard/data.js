/* 더미데이터: 사내 AI 챗봇 도입 프로젝트 (예시 데이터) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DATA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  return {
    project: {
      name: '사내 AI 챗봇 도입',
      startDate: '2026-10-01',
      endDate: '2027-03-31',
      updatedAt: '2026-12-17'
    },

    members: [
      { id: 'u1', name: '김서연', role: 'PM' },
      { id: 'u2', name: '이도윤', role: 'AI 엔지니어' },
      { id: 'u3', name: '박지호', role: 'AI 엔지니어' },
      { id: 'u4', name: '최유진', role: '백엔드' },
      { id: 'u5', name: '정민재', role: '프론트엔드' },
      { id: 'u6', name: '한수아', role: '보안' }
    ],

    milestones: [
      { id: 'M1', title: '기획·요구사항 정의', start: '2026-10-01', end: '2026-10-31', status: 'done', owner: 'u1' },
      { id: 'M2', title: 'PoC (모델 선정·RAG 검증)', start: '2026-11-01', end: '2026-11-30', status: 'done', owner: 'u2' },
      { id: 'M3', title: '파일럿 구축 (사내 문서 연동·SSO)', start: '2026-12-01', end: '2027-01-15', status: 'active', owner: 'u4' },
      { id: 'M4', title: '파일럿 운영·평가 (2개 부서)', start: '2027-01-16', end: '2027-02-28', status: 'planned', owner: 'u1' },
      { id: 'M5', title: '전사 확산·교육', start: '2027-03-01', end: '2027-03-31', status: 'planned', owner: 'u1' }
    ],

    tasks: [
      // M1 (4)
      { id: 'T01', title: '부서별 챗봇 수요 조사', milestoneId: 'M1', status: 'done', assignee: 'u1', due: '2026-10-10', doneAt: '2026-10-09' },
      { id: 'T02', title: '활용 시나리오 우선순위 선정', milestoneId: 'M1', status: 'done', assignee: 'u1', due: '2026-10-17', doneAt: '2026-10-16' },
      { id: 'T03', title: '보안·개인정보 요구사항 정리', milestoneId: 'M1', status: 'done', assignee: 'u6', due: '2026-10-24', doneAt: '2026-10-24' },
      { id: 'T04', title: '도입 기획안 최종 승인', milestoneId: 'M1', status: 'done', assignee: 'u1', due: '2026-10-31', doneAt: '2026-10-30' },
      // M2 (5)
      { id: 'T05', title: 'LLM 후보 3종 비교 평가', milestoneId: 'M2', status: 'done', assignee: 'u2', due: '2026-11-10', doneAt: '2026-11-11' },
      { id: 'T06', title: 'RAG 파이프라인 프로토타입', milestoneId: 'M2', status: 'done', assignee: 'u3', due: '2026-11-17', doneAt: '2026-11-17' },
      { id: 'T07', title: '사내 문서 샘플 500건 색인', milestoneId: 'M2', status: 'done', assignee: 'u3', due: '2026-11-20', doneAt: '2026-11-19' },
      { id: 'T08', title: '답변 정확도 평가셋 구축', milestoneId: 'M2', status: 'done', assignee: 'u2', due: '2026-11-25', doneAt: '2026-11-26' },
      { id: 'T09', title: 'PoC 결과 보고', milestoneId: 'M2', status: 'done', assignee: 'u1', due: '2026-11-30', doneAt: '2026-11-30' },
      // M3 (8)
      { id: 'T10', title: '그룹웨어 문서 커넥터 개발', milestoneId: 'M3', status: 'done', assignee: 'u4', due: '2026-12-08', doneAt: '2026-12-08' },
      { id: 'T11', title: 'SSO 로그인 연동', milestoneId: 'M3', status: 'done', assignee: 'u4', due: '2026-12-12', doneAt: '2026-12-11' },
      { id: 'T12', title: '문서 권한 필터링 적용', milestoneId: 'M3', status: 'review', assignee: 'u6', due: '2026-12-15', doneAt: null },
      { id: 'T13', title: '챗봇 웹 UI 1차 구현', milestoneId: 'M3', status: 'done', assignee: 'u5', due: '2026-12-16', doneAt: '2026-12-15' },
      { id: 'T14', title: '응답 속도 개선 (캐시)', milestoneId: 'M3', status: 'doing', assignee: 'u3', due: '2026-12-22', doneAt: null },
      { id: 'T15', title: '대화 로그 저장·마스킹', milestoneId: 'M3', status: 'doing', assignee: 'u4', due: '2026-12-26', doneAt: null },
      { id: 'T16', title: '피드백(👍/👎) 수집 기능', milestoneId: 'M3', status: 'todo', assignee: 'u5', due: '2027-01-08', doneAt: null },
      { id: 'T17', title: '파일럿 환경 배포·점검', milestoneId: 'M3', status: 'todo', assignee: 'u4', due: '2027-01-14', doneAt: null },
      // M4 (4)
      { id: 'T18', title: '파일럿 부서 사용자 교육', milestoneId: 'M4', status: 'todo', assignee: 'u1', due: '2027-01-20', doneAt: null },
      { id: 'T19', title: '사용 현황 대시보드 구성', milestoneId: 'M4', status: 'todo', assignee: 'u5', due: '2027-01-29', doneAt: null },
      { id: 'T20', title: '답변 품질 주간 리뷰', milestoneId: 'M4', status: 'todo', assignee: 'u2', due: '2027-02-19', doneAt: null },
      { id: 'T21', title: '파일럿 평가 보고서', milestoneId: 'M4', status: 'todo', assignee: 'u1', due: '2027-02-28', doneAt: null },
      // M5 (3)
      { id: 'T22', title: '전사 확산 계획 수립', milestoneId: 'M5', status: 'todo', assignee: 'u1', due: '2027-03-08', doneAt: null },
      { id: 'T23', title: '전사 사용자 교육 영상 제작', milestoneId: 'M5', status: 'todo', assignee: 'u5', due: '2027-03-19', doneAt: null },
      { id: 'T24', title: '운영 이관 및 SLA 정의', milestoneId: 'M5', status: 'todo', assignee: 'u4', due: '2027-03-31', doneAt: null }
    ],

    issues: [
      { id: 'I-101', title: '요구사항 문서에 부서별 KPI 누락', severity: 'low', status: 'closed', assignee: 'u1', milestoneId: 'M1', createdAt: '2026-10-12', resolvedAt: '2026-10-15' },
      { id: 'I-102', title: '개인정보 처리 범위 정의 불명확', severity: 'high', status: 'closed', assignee: 'u6', milestoneId: 'M1', createdAt: '2026-10-20', resolvedAt: '2026-10-27' },
      { id: 'I-103', title: '후보 모델 A 한국어 존댓말 오류', severity: 'medium', status: 'closed', assignee: 'u2', milestoneId: 'M2', createdAt: '2026-11-05', resolvedAt: '2026-11-12' },
      { id: 'I-104', title: 'PDF 표 파싱 시 내용 깨짐', severity: 'high', status: 'resolved', assignee: 'u3', milestoneId: 'M2', createdAt: '2026-11-09', resolvedAt: '2026-11-21' },
      { id: 'I-105', title: '색인 작업 메모리 부족으로 중단', severity: 'medium', status: 'closed', assignee: 'u3', milestoneId: 'M2', createdAt: '2026-11-14', resolvedAt: '2026-11-18' },
      { id: 'I-106', title: '평가셋 정답 라벨 일부 오류', severity: 'low', status: 'closed', assignee: 'u2', milestoneId: 'M2', createdAt: '2026-11-22', resolvedAt: '2026-11-25' },
      { id: 'I-107', title: '오래된 규정 문서를 근거로 답변', severity: 'high', status: 'in-progress', assignee: 'u3', milestoneId: 'M2', createdAt: '2026-11-26', resolvedAt: null },
      { id: 'I-108', title: '권한 없는 인사 문서가 검색 결과에 노출', severity: 'critical', status: 'open', assignee: 'u6', milestoneId: 'M3', createdAt: '2026-12-09', resolvedAt: null },
      { id: 'I-109', title: 'SSO 토큰 만료 후 재로그인 무한 반복', severity: 'critical', status: 'in-progress', assignee: 'u4', milestoneId: 'M3', createdAt: '2026-12-11', resolvedAt: null },
      { id: 'I-110', title: '응답 지연 5초 초과 (피크 시간)', severity: 'high', status: 'in-progress', assignee: 'u3', milestoneId: 'M3', createdAt: '2026-12-03', resolvedAt: null },
      { id: 'I-111', title: '그룹웨어 첨부파일 일부 미수집', severity: 'medium', status: 'resolved', assignee: 'u4', milestoneId: 'M3', createdAt: '2026-12-04', resolvedAt: '2026-12-10' },
      { id: 'I-112', title: '대화 로그에 주민번호 원문 저장', severity: 'critical', status: 'resolved', assignee: 'u6', milestoneId: 'M3', createdAt: '2026-12-05', resolvedAt: '2026-12-12' },
      { id: 'I-113', title: '모바일 화면에서 입력창 가려짐', severity: 'medium', status: 'open', assignee: 'u5', milestoneId: 'M3', createdAt: '2026-12-14', resolvedAt: null },
      { id: 'I-114', title: '출처 링크 클릭 시 404', severity: 'medium', status: 'open', assignee: 'u5', milestoneId: 'M3', createdAt: '2026-12-15', resolvedAt: null },
      { id: 'I-115', title: '다크모드에서 코드 블록 가독성 낮음', severity: 'low', status: 'open', assignee: 'u5', milestoneId: 'M3', createdAt: '2026-12-15', resolvedAt: null },
      { id: 'I-116', title: '긴 질문 입력 시 토큰 한도 초과 오류', severity: 'high', status: 'open', assignee: 'u2', milestoneId: 'M3', createdAt: '2026-12-16', resolvedAt: null },
      { id: 'I-117', title: '동일 질문에 답변 편차 큼', severity: 'medium', status: 'in-progress', assignee: 'u2', milestoneId: 'M3', createdAt: '2026-12-10', resolvedAt: null },
      { id: 'I-118', title: '관리자 페이지 접근 로그 미기록', severity: 'high', status: 'open', assignee: 'u6', milestoneId: 'M3', createdAt: '2026-12-16', resolvedAt: null },
      { id: 'I-119', title: '캐시 적중 시 오래된 답변 반환', severity: 'medium', status: 'open', assignee: 'u3', milestoneId: 'M3', createdAt: '2026-12-17', resolvedAt: null },
      { id: 'I-120', title: '문서 갱신 후 재색인 지연 (24시간)', severity: 'medium', status: 'resolved', assignee: 'u4', milestoneId: 'M3', createdAt: '2026-12-02', resolvedAt: '2026-12-09' },
      { id: 'I-121', title: '버튼 레이블 영문·국문 혼용', severity: 'low', status: 'closed', assignee: 'u5', milestoneId: 'M3', createdAt: '2026-12-08', resolvedAt: '2026-12-09' },
      { id: 'I-122', title: '파일럿 부서 교육 일정 미확정', severity: 'medium', status: 'open', assignee: 'u1', milestoneId: 'M4', createdAt: '2026-12-13', resolvedAt: null },
      { id: 'I-123', title: '만족도 설문 문항 검토 필요', severity: 'low', status: 'open', assignee: 'u1', milestoneId: 'M4', createdAt: '2026-12-16', resolvedAt: null },
      { id: 'I-124', title: '전사 확산 시 GPU 비용 추정 필요', severity: 'high', status: 'open', assignee: 'u4', milestoneId: 'M5', createdAt: '2026-12-11', resolvedAt: null },
      { id: 'I-125', title: '교육 자료 접근성(자막) 기준 미정', severity: 'low', status: 'open', assignee: 'u5', milestoneId: 'M5', createdAt: '2026-12-12', resolvedAt: null }
    ],

    docs: [
      { id: 'D01', title: '사내 AI 챗봇 도입 기획안', type: '기획안', version: 'v1.3', updatedAt: '2026-10-30', author: 'u1', milestoneId: 'M1' },
      { id: 'D02', title: '보안·개인정보 요구사항 정의서', type: '기획안', version: 'v1.1', updatedAt: '2026-10-24', author: 'u6', milestoneId: 'M1' },
      { id: 'D03', title: '챗봇 PRD (파일럿 범위)', type: 'PRD', version: 'v2.4', updatedAt: '2026-12-15', author: 'u1', milestoneId: 'M3' },
      { id: 'D04', title: '피드백 수집 기능 PRD', type: 'PRD', version: 'v1.0', updatedAt: '2026-12-12', author: 'u5', milestoneId: 'M3' },
      { id: 'D05', title: '관리자 콘솔 PRD', type: 'PRD', version: 'v0.9', updatedAt: '2026-12-16', author: 'u1', milestoneId: 'M4' },
      { id: 'D06', title: 'RAG 아키텍처 설계서', type: '설계서', version: 'v2.0', updatedAt: '2026-12-05', author: 'u3', milestoneId: 'M3' },
      { id: 'D07', title: 'SSO·권한 연동 설계서', type: '설계서', version: 'v1.2', updatedAt: '2026-12-11', author: 'u4', milestoneId: 'M3' },
      { id: 'D08', title: 'LLM 후보 비교 평가 결과', type: '설계서', version: 'v1.0', updatedAt: '2026-11-28', author: 'u2', milestoneId: 'M2' },
      { id: 'D09', title: '주간 회의록 (12월 2주차)', type: '회의록', version: 'v1.0', updatedAt: '2026-12-14', author: 'u1', milestoneId: 'M3' },
      { id: 'D10', title: 'PoC 결과 보고 회의록', type: '회의록', version: 'v1.1', updatedAt: '2026-12-01', author: 'u1', milestoneId: 'M2' }
    ],

    // 주간 기록 (각 주 금요일 기준). 마지막 항목 = 지난주, KPI 증감 비교 기준
    snapshots: [
      { week: '2026-10-23', progress: 8, openIssues: 2, critical: 0, doneTasks: 2 },
      { week: '2026-10-30', progress: 17, openIssues: 1, critical: 0, doneTasks: 2 },
      { week: '2026-11-06', progress: 17, openIssues: 1, critical: 0, doneTasks: 0 },
      { week: '2026-11-13', progress: 21, openIssues: 4, critical: 0, doneTasks: 1 },
      { week: '2026-11-20', progress: 29, openIssues: 3, critical: 0, doneTasks: 2 },
      { week: '2026-11-27', progress: 33, openIssues: 2, critical: 0, doneTasks: 1 },
      { week: '2026-12-04', progress: 38, openIssues: 4, critical: 0, doneTasks: 1 },
      { week: '2026-12-11', progress: 46, openIssues: 9, critical: 2, doneTasks: 2 }
    ]
  };
});
