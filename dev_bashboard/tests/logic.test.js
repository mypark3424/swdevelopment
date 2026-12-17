// 실행: node --test tests/logic.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');
const DATA = require('../data.js');

const TODAY = '2026-12-17';

test('parseLocalDate: 로컬 자정으로 해석 (UTC 밀림 없음)', () => {
  const d = L.parseLocalDate('2026-12-17');
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 11);
  assert.equal(d.getDate(), 17);
  assert.equal(d.getHours(), 0);
  assert.equal(L.parseLocalDate('2026-02-30'), null);
  assert.equal(L.parseLocalDate('bad'), null);
  assert.equal(L.parseLocalDate(null), null);
});

test('formatLocalDate: 왕복 변환', () => {
  assert.equal(L.formatLocalDate('2027-01-05'), '2027-01-05');
  assert.equal(L.formatLocalDate(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

test('daysBetween: 월말·연말·윤년 경계', () => {
  assert.equal(L.daysBetween('2026-12-17', '2026-12-17'), 0);
  assert.equal(L.daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(L.daysBetween('2026-12-17', '2027-01-15'), 29);
  assert.equal(L.daysBetween('2027-01-15', '2026-12-17'), -29);
  assert.equal(L.daysBetween('2028-02-28', '2028-03-01'), 2);
  assert.ok(Number.isNaN(L.daysBetween('x', '2026-12-17')));
});

test('progress / milestoneProgress: 비율과 빈 배열', () => {
  assert.equal(L.progress([]), 0);
  assert.equal(L.progress(undefined), 0);
  assert.equal(L.progress([{ status: 'done' }, { status: 'todo' }, { status: 'doing' }]), 33);
  assert.equal(L.progress(DATA.tasks), 50); // 24개 중 12개 완료
  assert.equal(L.milestoneProgress('M1', DATA.tasks), 100);
  assert.equal(L.milestoneProgress('M3', DATA.tasks), 38); // 8개 중 3개
  assert.equal(L.milestoneProgress('M5', DATA.tasks), 0);
  assert.equal(L.milestoneProgress('NONE', DATA.tasks), 0);
});

test('openIssueCount / countBySeverity', () => {
  assert.equal(L.openIssueCount(DATA.issues), 15);
  assert.equal(L.openIssueCount([]), 0);
  const all = L.countBySeverity(DATA.issues);
  assert.equal(all.critical + all.high + all.medium + all.low, DATA.issues.length);
  const open = L.countBySeverity(DATA.issues, true);
  assert.deepEqual(open, { critical: 2, high: 5, medium: 5, low: 3 });
  assert.deepEqual(L.countBySeverity([]), { critical: 0, high: 0, medium: 0, low: 0 });
});

test('nextMilestone: 가장 가까운 미완료 마일스톤과 남은 일수', () => {
  const n = L.nextMilestone(DATA.milestones, TODAY);
  assert.equal(n.milestone.id, 'M3');
  assert.equal(n.daysLeft, 29);
  // 마감일 당일은 D-0
  const same = L.nextMilestone([{ id: 'X', end: TODAY, status: 'active' }], TODAY);
  assert.equal(same.daysLeft, 0);
  // 모두 완료면 null
  assert.equal(L.nextMilestone(DATA.milestones.map(m => ({ ...m, status: 'done' })), TODAY), null);
  assert.equal(L.nextMilestone([], TODAY), null);
});

test('currentMilestone: 오늘이 기간 안인 마일스톤', () => {
  assert.equal(L.currentMilestone(DATA.milestones, TODAY).id, 'M3');
  assert.equal(L.currentMilestone(DATA.milestones, '2026-10-01').id, 'M1');
  assert.equal(L.currentMilestone(DATA.milestones, '2027-04-01'), null);
});

test('delta: 증감 이모지와 좋고 나쁨 판정', () => {
  assert.deepEqual(L.delta(10, 8, true), { diff: 2, emoji: '🔺', tone: 'good' });
  assert.deepEqual(L.delta(10, 8, false), { diff: 2, emoji: '🔺', tone: 'bad' });
  assert.deepEqual(L.delta(5, 8, false), { diff: -3, emoji: '🔻', tone: 'good' });
  assert.deepEqual(L.delta(5, 8, true), { diff: -3, emoji: '🔻', tone: 'bad' });
  assert.deepEqual(L.delta(4, 4), { diff: 0, emoji: '➖', tone: 'neutral' });
  assert.deepEqual(L.delta(4, undefined), { diff: 0, emoji: '➖', tone: 'neutral' });
});

test('filterIssues: 조건 없음 = 전체, AND 조합, 검색', () => {
  assert.equal(L.filterIssues(DATA.issues, {}).length, 25);
  assert.equal(L.filterIssues(DATA.issues, { severity: 'all', status: '', q: '  ' }).length, 25);
  assert.equal(L.filterIssues(DATA.issues, { severity: 'critical' }).length, 3);
  const r = L.filterIssues(DATA.issues, { severity: 'critical', assignee: 'u6' });
  assert.deepEqual(r.map(i => i.id), ['I-108', 'I-112']);
  const r2 = L.filterIssues(DATA.issues, { severity: 'critical', assignee: 'u6', status: 'open' });
  assert.deepEqual(r2.map(i => i.id), ['I-108']);
  assert.deepEqual(L.filterIssues(DATA.issues, { q: 'SSO' }).map(i => i.id), ['I-109']);
  assert.deepEqual(L.filterIssues(DATA.issues, { q: 'sso' }).map(i => i.id), ['I-109']); // 대소문자 무시
  assert.deepEqual(L.filterIssues(DATA.issues, { q: 'i-101' }).map(i => i.id), ['I-101']); // ID 검색
  assert.equal(L.filterIssues(DATA.issues, { milestoneId: 'M5' }).length, 2);
  assert.equal(L.filterIssues(DATA.issues, { q: '없는검색어' }).length, 0);
  assert.equal(L.filterIssues(undefined, {}).length, 0);
});

test('sortIssues: 심각도 순위, 방향, 원본 불변', () => {
  const src = DATA.issues.slice();
  const asc = L.sortIssues(DATA.issues, 'severity', 'asc');
  assert.equal(asc[0].severity, 'critical');
  assert.equal(asc[asc.length - 1].severity, 'low');
  const desc = L.sortIssues(DATA.issues, 'severity', 'desc');
  assert.equal(desc[0].severity, 'low');
  assert.deepEqual(DATA.issues, src);
  const byDate = L.sortIssues(DATA.issues, 'createdAt', 'desc');
  assert.equal(byDate[0].id, 'I-119');
  const byStatus = L.sortIssues(DATA.issues, 'status', 'asc');
  assert.equal(byStatus[0].status, 'open');
  assert.equal(byStatus[byStatus.length - 1].status, 'closed');
});

test('groupTasksByStatus: 칸반 4열, 마일스톤 필터', () => {
  const g = L.groupTasksByStatus(DATA.tasks);
  assert.deepEqual(Object.keys(g), ['todo', 'doing', 'review', 'done']);
  assert.equal(g.todo.length + g.doing.length + g.review.length + g.done.length, 24);
  assert.equal(g.done.length, 12);
  const m3 = L.groupTasksByStatus(DATA.tasks, 'M3');
  assert.deepEqual([m3.todo.length, m3.doing.length, m3.review.length, m3.done.length], [2, 2, 1, 3]);
  assert.equal(L.groupTasksByStatus(DATA.tasks, 'all').done.length, 12);
});

test('timelinePos / timelineBar / monthTicks', () => {
  const S = '2026-10-01', E = '2027-03-31';
  assert.equal(L.timelinePos(S, S, E), 0);
  assert.equal(L.timelinePos('2020-01-01', S, E), 0);
  assert.equal(L.timelinePos('2030-01-01', S, E), 100);
  const mid = L.timelinePos('2026-12-17', S, E);
  assert.ok(mid > 40 && mid < 45, `오늘 위치 ${mid}`);
  const bar = L.timelineBar({ start: S, end: E }, S, E);
  assert.equal(bar.left, 0);
  assert.equal(Math.round(bar.width), 100);
  const m1 = L.timelineBar(DATA.milestones[0], S, E);
  assert.ok(m1.width > 16 && m1.width < 18);
  const ticks = L.monthTicks(S, E);
  assert.deepEqual(ticks.map(t => t.label), ['10월', '11월', '12월', '1월', '2월', '3월']);
  assert.equal(ticks[0].pos, 0);
  assert.equal(L.timelinePos(S, S, '2026-09-01'), 0); // 잘못된 범위
});

test('isOverdue: 미완료이고 마감일이 지난 경우만', () => {
  assert.equal(L.isOverdue({ status: 'review', due: '2026-12-15' }, TODAY), true);
  assert.equal(L.isOverdue({ status: 'doing', due: TODAY }, TODAY), false); // 당일은 아님
  assert.equal(L.isOverdue({ status: 'done', due: '2026-12-01' }, TODAY), false);
  assert.deepEqual(DATA.tasks.filter(t => L.isOverdue(t, TODAY)).map(t => t.id), ['T12']);
});

test('isRecent / doneWithin: 최근 7일 (오늘 포함)', () => {
  assert.equal(L.isRecent({ updatedAt: TODAY }, TODAY), true);
  assert.equal(L.isRecent({ updatedAt: '2026-12-11' }, TODAY), true); // 6일 전
  assert.equal(L.isRecent({ updatedAt: '2026-12-10' }, TODAY), false); // 7일 전
  assert.equal(L.isRecent({ updatedAt: '2026-12-20' }, TODAY), false); // 미래
  assert.equal(DATA.docs.filter(d => L.isRecent(d, TODAY)).length, 5);
  assert.equal(L.doneWithin(DATA.tasks, TODAY, 7), 2);
  assert.equal(L.doneWithin([], TODAY, 7), 0);
});

test('validateData: 더미데이터 정합성 오류 0건', () => {
  assert.deepEqual(L.validateData(DATA), []);
});

test('validateData: 잘못된 데이터를 잡아냄', () => {
  const bad = JSON.parse(JSON.stringify(DATA));
  bad.issues[0].milestoneId = 'M9';
  bad.tasks[0].assignee = 'u99';
  bad.milestones[0].end = '2026-09-01';
  bad.docs[1].id = bad.docs[0].id;
  bad.docs[2].version = '2.0';
  bad.tasks[1].doneAt = null;
  const errs = L.validateData(bad);
  const has = s => assert.ok(errs.some(e => e.includes(s)), `"${s}" 오류 없음: ${errs.join(' | ')}`);
  has('없는 마일스톤 참조 (M9)');
  has('없는 담당자 참조 (u99)');
  has('시작일이 종료일보다 늦음');
  has('중복 ID');
  has('버전 형식 오류');
  has('doneAt 불일치');
  assert.deepEqual(L.validateData(null), ['데이터 없음']);
});

test('스냅샷: 주 단위 오름차순, 마지막은 지난주', () => {
  const w = DATA.snapshots.map(s => s.week);
  for (let i = 1; i < w.length; i++) assert.equal(L.daysBetween(w[i - 1], w[i]), 7);
  const lastGap = L.daysBetween(w[w.length - 1], TODAY);
  assert.ok(lastGap > 0 && lastGap <= 7);
});
