// 실행: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');
const { createStore, FORMAT } = require('../store.js');
const DATA = require('../data.js');

const TODAY = DATA.updatedAt;
const fakeStorage = () => {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m };
};
const mk = (storage = fakeStorage()) => ({ storage, store: createStore(storage, { key: 'k', validate: L.validateItem }) });
const editS26 = data => {
  const d = JSON.parse(JSON.stringify(data));
  d.tasks = L.applyChange(d.tasks, { op: 'update', id: 'S26-T027', patch: { status: 'done' } }, 'task', TODAY);
  d.tasks = L.applyChange(d.tasks, {
    op: 'add', item: { id: 'S26-T029', projectId: 'S26', module: 'UTM', title: '톤 회귀 테스트 자동화', status: 'todo', assignee: 'u8', due: '2027-01-10', milestoneId: 'S26-M4', detail: '', doneAt: null }
  }, 'task', TODAY);
  d.issues = L.applyChange(d.issues, { op: 'delete', id: 'S26-I022' }, 'issue', TODAY);
  return d;
};

test('저장된 변경이 없으면 기준 데이터 그대로 (복사본)', () => {
  const { store } = mk();
  const r = store.load(DATA);
  assert.equal(r.hasLocal, false);
  assert.equal(r.stale, false);
  assert.deepEqual(r.data, DATA);
  assert.notEqual(r.data, DATA);
  assert.equal(store.changeCount(DATA, r.data).total, 0);
});

test('저장 → 불러오기 왕복, 변경 건수', () => {
  const { store } = mk();
  const edited = editS26(DATA);
  assert.equal(store.save(edited, DATA, TODAY), true);
  const r = store.load(DATA);
  assert.equal(r.hasLocal, true);
  assert.equal(r.stale, false);
  assert.equal(r.data.tasks.find(t => t.id === 'S26-T027').status, 'done');
  assert.ok(r.data.tasks.some(t => t.id === 'S26-T029'));
  assert.ok(!r.data.issues.some(i => i.id === 'S26-I022'));
  assert.deepEqual(store.changeCount(DATA, r.data), { added: 1, updated: 1, deleted: 1, total: 3 });
  assert.deepEqual(L.validateData(r.data), []);
});

test('완료 과제의 변경은 저장되지 않음 (읽기 전용)', () => {
  const { store } = mk();
  const d = JSON.parse(JSON.stringify(DATA));
  d.tasks.find(t => t.projectId === 'S25').title = '몰래 수정';
  store.save(d, DATA, TODAY);
  const r = store.load(DATA);
  assert.equal(r.data.tasks.find(t => t.projectId === 'S25').title, DATA.tasks.find(t => t.projectId === 'S25').title);
  assert.equal(store.changeCount(DATA, r.data).total, 0);
});

test('손상된 저장값은 무시하고 기준 데이터로', () => {
  for (const raw of ['{not json', '"text"', '{"tasks":1}', 'null']) {
    const s = fakeStorage(); s.setItem('k', raw);
    const { store } = mk(s);
    const r = store.load(DATA);
    assert.equal(r.hasLocal, false, raw);
    assert.deepEqual(r.data, DATA);
  }
});

test('저장소 오류(용량 초과·접근 차단)에도 예외 없이 동작', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('blocked'); } };
  const { store } = mk(broken);
  assert.equal(store.load(DATA).hasLocal, false);
  assert.equal(store.save(DATA, DATA, TODAY), false);
  assert.equal(store.reset(), false);
  const none = createStore(null);
  assert.equal(none.load(DATA).hasLocal, false);
});

test('초기화하면 로컬 변경 삭제', () => {
  const { store } = mk();
  store.save(editS26(DATA), DATA, TODAY);
  assert.equal(store.hasLocal(), true);
  assert.equal(store.reset(), true);
  assert.equal(store.hasLocal(), false);
  assert.deepEqual(store.load(DATA).data, DATA);
});

test('새 데이터 버전이 게시되면 stale 감지, 다시 저장해도 기준 버전 유지', () => {
  const { store } = mk();
  store.save(editS26(DATA), DATA, TODAY);
  const newer = Object.assign({}, DATA, { version: '2026-12-20.1' });
  assert.equal(store.isStale(newer), true);
  const r = store.load(newer);
  assert.equal(r.stale, true);
  assert.equal(r.baseVersion, DATA.version);
  store.save(r.data, newer, TODAY);
  assert.equal(store.isStale(newer), true); // 내보내기 → 초기화 전까지 경고 유지
  store.reset();
  assert.equal(store.isStale(newer), false);
});

test('내보내기 → 가져오기 왕복', () => {
  const a = mk();
  const edited = editS26(DATA);
  const json = a.store.exportJSON(edited, DATA, TODAY);
  const v = JSON.parse(json);
  assert.equal(v.format, FORMAT);
  assert.equal(v.baseVersion, DATA.version);
  assert.deepEqual(v.projects, ['S26', 'Fold9']);
  assert.ok(v.tasks.every(t => t.projectId === 'S26' || t.projectId === 'Fold9'));

  const b = mk();
  const r = b.store.importJSON(json, DATA);
  assert.equal(r.ok, true, r.errors.join(' | '));
  assert.equal(r.ignored, 0);
  assert.deepEqual(r.data.tasks.find(t => t.id === 'S26-T029'), edited.tasks.find(t => t.id === 'S26-T029'));
  assert.equal(b.store.changeCount(DATA, r.data).total, 3);
});

test('가져오기: 잘못된 입력 거부, 완료 과제 항목은 무시', () => {
  const { store } = mk();
  assert.deepEqual(store.importJSON('{oops', DATA).errors, ['JSON 형식이 아닙니다.']);
  assert.equal(store.importJSON('{"tasks":[],"issues":[]}', DATA).ok, false); // format 없음
  const v = JSON.parse(store.exportJSON(DATA, DATA, TODAY));
  v.tasks[0].assignee = 'u99';
  v.tasks.push(Object.assign({}, v.tasks[1]));            // 중복 ID
  const bad = store.importJSON(JSON.stringify(v), DATA);
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some(e => e.includes('담당자')));
  assert.ok(bad.errors.some(e => e.includes('중복 ID')));

  const w = JSON.parse(store.exportJSON(DATA, DATA, TODAY));
  w.tasks.push(Object.assign({}, DATA.tasks.find(t => t.projectId === 'S25'), { title: '완료 과제 수정 시도' }));
  const r = store.importJSON(JSON.stringify(w), DATA);
  assert.equal(r.ok, true);
  assert.equal(r.ignored, 1);
  assert.equal(r.data.tasks.find(t => t.projectId === 'S25').title, DATA.tasks.find(t => t.projectId === 'S25').title);
});
