// 실행: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');
const DATA = require('../data.js');

const TODAY = DATA.updatedAt; // '2026-12-17'
const S26 = L.scope(DATA, 'S26');
const project = id => DATA.projects.find(p => p.id === id);
const sampleTask = over => Object.assign({
  id: 'S26-T999', projectId: 'S26', module: 'AE', title: '새 할 일', status: 'todo',
  assignee: 'u4', due: '2026-12-31', milestoneId: 'S26-M4', detail: '', doneAt: null
}, over);
const sampleIssue = over => Object.assign({
  id: 'S26-I999', projectId: 'S26', module: 'UTM', title: '새 이슈', severity: 'high', status: 'open',
  assignee: 'u8', milestoneId: 'S26-M4', taskId: null, detail: '', createdAt: TODAY, resolvedAt: null
}, over);

test('날짜: 로컬 자정 해석, 잘못된 날짜 거부, 경계 계산', () => {
  const d = L.parseLocalDate('2026-12-17');
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()], [2026, 11, 17, 0]);
  assert.equal(L.parseLocalDate('2026-02-30'), null);
  assert.equal(L.parseLocalDate(''), null);
  assert.equal(L.formatLocalDate(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.addDays('bad', 1), '');
  assert.equal(L.daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(L.daysBetween('2028-02-28', '2028-03-01'), 2);
  assert.ok(Number.isNaN(L.daysBetween('x', TODAY)));
});

test('progress / scope / moduleProgress', () => {
  assert.equal(L.progress([]), 0);
  assert.equal(L.progress([{ status: 'done' }, { status: 'doing' }, { status: 'todo' }]), 33);
  assert.equal(S26.tasks.length, 28);
  assert.equal(L.progress(S26.tasks), 68);
  assert.equal(S26.milestones.length, 5);
  assert.equal(L.scope(DATA, 'S26', 'UTM').tasks.length, 5);
  assert.equal(L.scope(DATA, 'S26', 'all').tasks.length, 28);
  assert.equal(L.scope(DATA, 'NONE').project, null);
  assert.equal(L.moduleProgress(DATA.tasks, 'S26', 'UTM'), 60);
  assert.equal(L.moduleProgress(DATA.tasks, 'S25', 'HAL'), 100);
  assert.equal(L.moduleProgress(DATA.tasks, 'S26', 'NONE'), 0);
});

test('compareMatrix: 과제 4 × 항목 5', () => {
  const m = L.compareMatrix(DATA);
  assert.deepEqual(m.map(r => r.project.id), ['S25', 'Fold8', 'S26', 'Fold9']);
  m.forEach(r => assert.deepEqual(r.cells.map(c => c.module), ['HAL', 'AE', 'AWB', 'Solution', 'UTM']));
  assert.ok(m[0].cells.every(c => c.progress === 100));
  const s26 = m[2];
  assert.deepEqual(s26.cells.map(c => `${c.done}/${c.total}`), ['4/6', '5/6', '4/5', '3/6', '3/5']);
  assert.equal(s26.progress, 68);
  assert.deepEqual(L.compareMatrix({ projects: [], modules: [], tasks: [] }), []);
});

test('이슈 집계: 열린 이슈 = 열림 + 진행중', () => {
  assert.equal(L.openIssueCount(S26.issues), 12);
  assert.deepEqual(L.countBySeverity(S26.issues, true), { critical: 2, high: 4, medium: 4, low: 2 });
  const all = L.countBySeverity(S26.issues);
  assert.equal(all.critical + all.high + all.medium + all.low, S26.issues.length);
  assert.equal(L.openIssueCount(L.scope(DATA, 'S25').issues), 0);
});

test('nextMilestone / currentMilestone', () => {
  const n = L.nextMilestone(S26.milestones, TODAY);
  assert.equal(n.milestone.id, 'S26-M4');
  assert.equal(n.daysLeft, 30);
  assert.equal(L.currentMilestone(S26.milestones, TODAY).id, 'S26-M4');
  assert.equal(L.nextMilestone(L.scope(DATA, 'S25').milestones, TODAY), null); // 모두 완료
  assert.equal(L.nextMilestone([{ id: 'X', end: TODAY, status: 'active' }], TODAY).daysLeft, 0);
  assert.equal(L.currentMilestone(L.scope(DATA, 'S25').milestones, TODAY), null);
});

test('delta: 증감 이모지와 좋고 나쁨', () => {
  assert.deepEqual(L.delta(10, 8, true), { diff: 2, emoji: '🔺', tone: 'good' });
  assert.deepEqual(L.delta(10, 8, false), { diff: 2, emoji: '🔺', tone: 'bad' });
  assert.deepEqual(L.delta(5, 8, false), { diff: -3, emoji: '🔻', tone: 'good' });
  assert.deepEqual(L.delta(5, 8, true), { diff: -3, emoji: '🔻', tone: 'bad' });
  assert.deepEqual(L.delta(4, 4), { diff: 0, emoji: '➖', tone: 'neutral' });
  assert.deepEqual(L.delta(4, undefined), { diff: 0, emoji: '➖', tone: 'neutral' });
});

test('filterIssues: 조건 없음 = 전체, AND 조합, 항목·검색', () => {
  assert.equal(L.filterIssues(S26.issues, {}).length, S26.issues.length);
  assert.equal(L.filterIssues(S26.issues, { severity: 'all', module: '', q: '  ' }).length, S26.issues.length);
  const crit = L.filterIssues(S26.issues, { severity: 'critical', status: 'open' });
  assert.deepEqual(crit.map(i => i.title), ['프리뷰와 캡처 톤 차이']);
  assert.equal(L.filterIssues(S26.issues, { module: 'UTM' }).length, 5);
  assert.equal(L.filterIssues(S26.issues, { module: 'UTM', status: 'doing' }).length, 2);
  assert.equal(L.filterIssues(S26.issues, { assignee: 'u8', module: 'HAL' }).length, 0);
  assert.equal(L.filterIssues(S26.issues, { q: '톤' }).length, 3);
  assert.deepEqual(L.filterIssues(S26.issues, { q: 's26-i019' }).map(i => i.id), ['S26-I019']);
  assert.equal(L.filterIssues(S26.issues, { milestoneId: 'S26-M4' }).every(i => i.milestoneId === 'S26-M4'), true);
  assert.equal(L.filterIssues(undefined, {}).length, 0);
});

test('sortIssues: 심각도 순위, 방향, 원본 불변', () => {
  const src = JSON.stringify(S26.issues);
  const asc = L.sortIssues(S26.issues, 'severity', 'asc');
  assert.equal(asc[0].severity, 'critical');
  assert.equal(asc.at(-1).severity, 'low');
  assert.equal(L.sortIssues(S26.issues, 'severity', 'desc')[0].severity, 'low');
  const st = L.sortIssues(S26.issues, 'status', 'asc');
  assert.equal(st[0].status, 'open');
  assert.equal(st.at(-1).status, 'done');
  assert.equal(JSON.stringify(S26.issues), src);
});

test('groupTasksByStatus / sortChecklist', () => {
  const g = L.groupTasksByStatus(S26.tasks);
  assert.deepEqual(Object.keys(g), ['todo', 'doing', 'done']);
  assert.equal(g.todo.length + g.doing.length + g.done.length, 28);
  assert.equal(g.done.length, 19);
  const utm = L.groupTasksByStatus(S26.tasks, { module: 'UTM' });
  assert.deepEqual([utm.todo.length, utm.doing.length, utm.done.length], [0, 2, 3]);
  const m4 = L.groupTasksByStatus(S26.tasks, { milestoneId: 'S26-M4', module: 'all' });
  assert.ok(Object.values(m4).flat().every(t => t.milestoneId === 'S26-M4'));
  const list = L.sortChecklist(L.scope(DATA, 'S26', 'UTM').tasks);
  assert.deepEqual(list.map(t => t.status), ['doing', 'doing', 'done', 'done', 'done']);
});

test('타임라인: 위치, 막대, 월 눈금', () => {
  const p = project('S26');
  assert.equal(L.timelinePos(p.start, p.start, p.end), 0);
  assert.equal(L.timelinePos('2030-01-01', p.start, p.end), 100);
  assert.equal(L.timelinePos('2020-01-01', p.start, p.end), 0);
  const bars = S26.milestones.map(m => L.timelineBar(m, p.start, p.end));
  assert.equal(bars[0].left, 0);
  assert.equal(Math.round(bars.reduce((a, b) => a + b.width, 0)), 100); // 마일스톤이 과제 기간을 빈틈없이 채움
  const ticks = L.monthTicks(p.start, p.end);
  assert.equal(ticks[0].label, '26.6월');
  assert.ok(ticks.some(t => t.label === '27.1월'));
  assert.equal(ticks.length, 9);
  assert.deepEqual(L.monthTicks('bad', p.end), []);
});

test('isOverdue / isRecent / doneWithin', () => {
  assert.equal(L.isOverdue({ status: 'doing', due: '2026-12-16' }, TODAY), true);
  assert.equal(L.isOverdue({ status: 'doing', due: TODAY }, TODAY), false);
  assert.equal(L.isOverdue({ status: 'done', due: '2026-01-01' }, TODAY), false);
  assert.deepEqual(S26.tasks.filter(t => L.isOverdue(t, TODAY)).map(t => t.title), ['동영상 HDR 적용', '프리뷰/캡처 톤 일치']);
  assert.equal(L.isRecent({ updatedAt: '2026-12-11' }, TODAY), true);
  assert.equal(L.isRecent({ updatedAt: '2026-12-10' }, TODAY), false);
  assert.equal(L.isRecent({ updatedAt: '2026-12-20' }, TODAY), false);
  assert.equal(L.doneWithin(S26.tasks, TODAY, 7), 2);
  assert.equal(L.doneWithin([], TODAY, 7), 0);
});

test('canEdit: 게시자 + 진행 중 과제만', () => {
  assert.equal(L.canEdit(project('S26'), true), true);
  assert.equal(L.canEdit(project('S26'), false), false);
  assert.equal(L.canEdit(project('S25'), true), false); // 완료 과제는 게시자도 읽기 전용
  assert.equal(L.canEdit(project('S25'), false), false);
  assert.equal(L.canEdit(null, true), false);
  assert.equal(L.canEdit(project('Fold9'), undefined), false);
});

test('validateItem: 정상 입력 통과', () => {
  assert.deepEqual(L.validateItem('task', sampleTask(), DATA), []);
  assert.deepEqual(L.validateItem('issue', sampleIssue({ taskId: 'S26-T027' }), DATA), []);
});

test('validateItem: 잘못된 입력 검출', () => {
  const has = (errs, s) => assert.ok(errs.some(e => e.includes(s)), `"${s}" 없음: ${errs.join(' | ')}`);
  has(L.validateItem('task', sampleTask({ title: '   ' }), DATA), '제목을 입력');
  has(L.validateItem('task', sampleTask({ title: 'x'.repeat(121) }), DATA), '120자');
  has(L.validateItem('task', sampleTask({ assignee: 'u99' }), DATA), '담당자');
  has(L.validateItem('task', sampleTask({ module: 'ISP' }), DATA), '항목');
  has(L.validateItem('task', sampleTask({ milestoneId: 'Fold9-M2' }), DATA), '다른 과제의 마일스톤');
  has(L.validateItem('task', sampleTask({ status: 'review' }), DATA), '상태');
  has(L.validateItem('task', sampleTask({ due: '' }), DATA), '마감일');
  has(L.validateItem('task', sampleTask({ detail: 'x'.repeat(4001) }), DATA), '상세 내용');
  has(L.validateItem('issue', sampleIssue({ severity: 'blocker' }), DATA), '심각도');
  has(L.validateItem('issue', sampleIssue({ taskId: 'Fold9-T001' }), DATA), '연결 할 일');
  has(L.validateItem('issue', sampleIssue({ status: 'closed' }), DATA), '상태');
  has(L.validateItem('memo', sampleTask(), DATA), '알 수 없는 종류');
  assert.deepEqual(L.validateItem('task', null, DATA), ['항목 없음']);
});

test('applyChange: 추가·수정·삭제, 원본 불변, 완료일 자동 기록', () => {
  const base = S26.tasks;
  const before = JSON.stringify(base);
  const added = L.applyChange(base, { op: 'add', item: sampleTask({ title: '  공백 제거  ' }) }, 'task', TODAY);
  assert.equal(added.length, base.length + 1);
  assert.equal(added.at(-1).title, '공백 제거');
  assert.equal(added.at(-1).updatedAt, TODAY);
  assert.throws(() => L.applyChange(added, { op: 'add', item: sampleTask() }, 'task', TODAY), /중복 ID/);

  const done = L.applyChange(added, { op: 'update', id: 'S26-T999', patch: { status: 'done' } }, 'task', TODAY);
  assert.equal(done.at(-1).doneAt, TODAY);
  const later = L.applyChange(done, { op: 'update', id: 'S26-T999', patch: { title: '제목만 변경' } }, 'task', '2026-12-20');
  assert.equal(later.at(-1).doneAt, TODAY); // 이미 완료면 완료일 유지
  const reopened = L.applyChange(done, { op: 'update', id: 'S26-T999', patch: { status: 'doing' } }, 'task', TODAY);
  assert.equal(reopened.at(-1).doneAt, null);
  const moved = L.applyChange(done, { op: 'update', id: 'S26-T999', patch: { id: 'HACK', projectId: 'S25' } }, 'task', TODAY);
  assert.equal(moved.at(-1).id, 'S26-T999'); // id·과제는 바꿀 수 없음
  assert.equal(moved.at(-1).projectId, 'S26');
  assert.throws(() => L.applyChange(base, { op: 'update', id: 'NONE', patch: {} }, 'task', TODAY), /없는 ID/);

  const removed = L.applyChange(added, { op: 'delete', id: 'S26-T999' }, 'task', TODAY);
  assert.equal(removed.length, base.length);
  assert.throws(() => L.applyChange(base, { op: 'move' }, 'task', TODAY), /알 수 없는 작업/);

  const iss = L.applyChange(S26.issues, { op: 'update', id: 'S26-I019', patch: { status: 'done' } }, 'issue', TODAY);
  assert.equal(iss.find(i => i.id === 'S26-I019').resolvedAt, TODAY);
  assert.equal(JSON.stringify(base), before);
});

test('nextId: 최대 번호 + 1, 3자리', () => {
  assert.equal(L.nextId(S26.tasks, 'S26-T'), 'S26-T029');
  assert.equal(L.nextId(S26.issues, 'S26-I'), 'S26-I024');
  assert.equal(L.nextId([], 'S27-T'), 'S27-T001');
  assert.equal(L.nextId([{ id: 'X-T1000' }], 'X-T'), 'X-T1001');
});

test('validateData: 더미데이터 정합성 오류 0건', () => {
  assert.deepEqual(L.validateData(DATA), []);
});

test('validateData: 잘못된 데이터 검출', () => {
  const bad = JSON.parse(JSON.stringify(DATA));
  bad.tasks[0].status = 'todo'; bad.tasks[0].doneAt = null;          // S25(완료 과제)에 미완료 할 일
  bad.issues.find(i => i.projectId === 'S26').milestoneId = 'Fold9-M1';
  bad.tasks.find(t => t.projectId === 'S26').assignee = 'u99';
  bad.milestones[0].end = '2020-01-01';
  bad.docs[1].id = bad.docs[0].id;
  bad.docs[2].version = '2';
  const errs = L.validateData(bad);
  const has = s => assert.ok(errs.some(e => e.includes(s)), `"${s}" 없음: ${errs.join(' | ')}`);
  has('완료 과제에 미완료 할 일');
  has('다른 과제의 마일스톤');
  has('없는 담당자 참조 (u99)');
  has('시작일이 종료일보다 늦음');
  has('중복 ID');
  has('버전 형식 오류');
  assert.deepEqual(L.validateData(null), ['데이터 없음']);
  assert.ok(L.validateData({}).length > 0);
});

test('더미데이터 규모와 시나리오', () => {
  assert.equal(DATA.projects.length, 4);
  assert.deepEqual(DATA.modules.map(m => m.id), ['HAL', 'AE', 'AWB', 'Solution', 'UTM']);
  assert.deepEqual(DATA.projects.filter(p => p.status === 'done').map(p => p.id), ['S25', 'Fold8']);
  assert.equal(DATA.milestones.length, 20);
  assert.ok(DATA.tasks.length >= 100);
  assert.ok(DATA.issues.length >= 60);
  assert.equal(DATA.milestones.find(m => m.id === 'S26-M3').status, 'delayed');
  DATA.projects.forEach(p => {
    const snaps = DATA.snapshots.filter(s => s.projectId === p.id);
    assert.equal(snaps.length, 8);
    for (let i = 1; i < snaps.length; i++) assert.equal(L.daysBetween(snaps[i - 1].week, snaps[i].week), 7);
  });
});
