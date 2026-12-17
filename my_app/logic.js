/* 순수 로직 함수: 브라우저(window.Logic)와 Node(require) 겸용. DOM·저장소를 쓰지 않음. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var DAY = 86400000;
  var SEVERITIES = ['critical', 'high', 'medium', 'low'];
  var SEVERITY_RANK = { critical: 0, high: 1, medium: 2, low: 3 };
  var TASK_STATUSES = ['todo', 'doing', 'done'];
  var ISSUE_STATUSES = ['open', 'doing', 'done'];
  var MILESTONE_STATUSES = ['done', 'active', 'planned', 'delayed'];
  var PROJECT_STATUSES = ['active', 'done'];
  var TITLE_MAX = 120;
  var DETAIL_MAX = 4000;

  /* ---------- 날짜 ---------- */
  function parseLocalDate(s) {
    if (s instanceof Date) return new Date(s.getFullYear(), s.getMonth(), s.getDate());
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s == null ? '' : s));
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getMonth() === +m[2] - 1 ? d : null;
  }
  function formatLocalDate(d) {
    d = parseLocalDate(d);
    if (!d) return '';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function addDays(s, n) {
    var d = parseLocalDate(s);
    return d ? formatLocalDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)) : '';
  }
  function daysBetween(a, b) {
    var da = parseLocalDate(a), db = parseLocalDate(b);
    if (!da || !db) return NaN;
    return Math.round((db - da) / DAY);
  }

  /* ---------- 집계 ---------- */
  function pct(part, total) { return total ? Math.round((part / total) * 100) : 0; }
  function progress(tasks) {
    tasks = tasks || [];
    return pct(tasks.filter(function (t) { return t.status === 'done'; }).length, tasks.length);
  }
  /* 과제(·항목) 범위로 거르기 */
  function scope(D, projectId, moduleId) {
    var on = function (x) { return x.projectId === projectId && (!moduleId || moduleId === 'all' || x.module === moduleId); };
    return {
      project: (D.projects || []).filter(function (p) { return p.id === projectId; })[0] || null,
      milestones: (D.milestones || []).filter(function (m) { return m.projectId === projectId; }),
      tasks: (D.tasks || []).filter(on),
      issues: (D.issues || []).filter(on),
      docs: (D.docs || []).filter(function (d) { return d.projectId === projectId && (!moduleId || moduleId === 'all' || d.module === moduleId); }),
      snapshots: (D.snapshots || []).filter(function (s) { return s.projectId === projectId; })
    };
  }
  function moduleProgress(tasks, projectId, moduleId) {
    return progress((tasks || []).filter(function (t) { return t.projectId === projectId && t.module === moduleId; }));
  }
  /* 과제 × 항목 진행률 표 */
  function compareMatrix(D) {
    return (D.projects || []).map(function (p) {
      return {
        project: p,
        cells: (D.modules || []).map(function (m) {
          var ts = (D.tasks || []).filter(function (t) { return t.projectId === p.id && t.module === m.id; });
          var done = ts.filter(function (t) { return t.status === 'done'; }).length;
          return { module: m.id, total: ts.length, done: done, progress: pct(done, ts.length) };
        }),
        progress: progress((D.tasks || []).filter(function (t) { return t.projectId === p.id; }))
      };
    });
  }
  function isOpenIssue(i) { return i.status !== 'done'; }
  function openIssueCount(issues) { return (issues || []).filter(isOpenIssue).length; }
  function countBySeverity(issues, onlyOpen) {
    var out = { critical: 0, high: 0, medium: 0, low: 0 };
    (issues || []).forEach(function (i) {
      if (onlyOpen && !isOpenIssue(i)) return;
      if (i.severity in out) out[i.severity]++;
    });
    return out;
  }
  function byEndAsc(a, b) { return daysBetween(b.end, a.end); }
  /* 종료일이 오늘 이후(오늘 포함)인 가장 가까운 미완료 마일스톤 */
  function nextMilestone(milestones, today) {
    var list = (milestones || []).filter(function (m) { return m.status !== 'done' && daysBetween(today, m.end) >= 0; }).sort(byEndAsc);
    return list.length ? { milestone: list[0], daysLeft: daysBetween(today, list[0].end) } : null;
  }
  function currentMilestone(milestones, today) {
    return (milestones || []).filter(function (m) {
      return daysBetween(m.start, today) >= 0 && daysBetween(today, m.end) >= 0;
    })[0] || null;
  }
  function delta(curr, prev, higherIsBetter) {
    if (higherIsBetter === undefined) higherIsBetter = true;
    if (typeof prev !== 'number' || isNaN(prev) || typeof curr !== 'number') return { diff: 0, emoji: '➖', tone: 'neutral' };
    var diff = curr - prev;
    if (diff === 0) return { diff: 0, emoji: '➖', tone: 'neutral' };
    return { diff: diff, emoji: diff > 0 ? '🔺' : '🔻', tone: (diff > 0) === higherIsBetter ? 'good' : 'bad' };
  }

  /* ---------- 필터·정렬·그룹 ---------- */
  function on(v) { return v !== undefined && v !== null && v !== '' && v !== 'all'; }
  function filterIssues(issues, f) {
    f = f || {};
    var q = on(f.q) ? String(f.q).trim().toLowerCase() : '';
    return (issues || []).filter(function (i) {
      if (on(f.severity) && i.severity !== f.severity) return false;
      if (on(f.status) && i.status !== f.status) return false;
      if (on(f.assignee) && i.assignee !== f.assignee) return false;
      if (on(f.module) && i.module !== f.module) return false;
      if (on(f.milestoneId) && i.milestoneId !== f.milestoneId) return false;
      if (q && (i.title + ' ' + i.id + ' ' + (i.detail || '')).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
  }
  function sortIssues(issues, key, dir) {
    var sign = dir === 'desc' ? -1 : 1;
    var val = function (i) {
      if (key === 'severity') return SEVERITY_RANK[i.severity];
      if (key === 'status') return ISSUE_STATUSES.indexOf(i.status);
      return i[key] == null ? '' : String(i[key]);
    };
    return (issues || []).slice().sort(function (a, b) {
      var va = val(a), vb = val(b);
      if (va < vb) return -sign;
      if (va > vb) return sign;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
  }
  function groupTasksByStatus(tasks, f) {
    f = f || {};
    var out = { todo: [], doing: [], done: [] };
    (tasks || []).forEach(function (t) {
      if (on(f.module) && t.module !== f.module) return;
      if (on(f.milestoneId) && t.milestoneId !== f.milestoneId) return;
      if (out[t.status]) out[t.status].push(t);
    });
    return out;
  }
  /* 체크리스트 정렬: 미완료 먼저(진행중 → 대기), 같은 상태는 마감일 순, 완료는 맨 아래 */
  function sortChecklist(tasks) {
    var rank = { doing: 0, todo: 1, done: 2 };
    return (tasks || []).slice().sort(function (a, b) {
      return (rank[a.status] - rank[b.status]) || daysBetween(b.due, a.due) || (a.id < b.id ? -1 : 1);
    });
  }

  /* ---------- 타임라인 ---------- */
  function timelinePos(date, start, end) {
    var total = daysBetween(start, end) + 1;
    if (!(total > 0)) return 0;
    return Math.max(0, Math.min(100, (daysBetween(start, date) / total) * 100));
  }
  function timelineBar(item, start, end) {
    var left = timelinePos(item.start, start, end);
    var right = timelinePos(addDays(item.end, 1), start, end);
    return { left: left, width: Math.max(0, right - left) };
  }
  function monthTicks(start, end) {
    var s = parseLocalDate(start), e = parseLocalDate(end), out = [];
    if (!s || !e) return out;
    var d = new Date(s.getFullYear(), s.getMonth(), 1);
    while (d <= e) {
      var label = (d.getMonth() + 1) + '월';
      if (d.getMonth() === 0 || !out.length) label = String(d.getFullYear()).slice(2) + '.' + label;
      out.push({ label: label, pos: timelinePos(d, start, end), date: formatLocalDate(d) });
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    }
    return out;
  }

  /* ---------- 상태 판정 ---------- */
  function isOverdue(task, today) { return task.status !== 'done' && !!task.due && daysBetween(task.due, today) > 0; }
  function isRecent(doc, today, days) {
    if (days === undefined) days = 7;
    var d = daysBetween(doc.updatedAt, today);
    return d >= 0 && d < days;
  }
  function doneWithin(tasks, today, days) {
    return (tasks || []).filter(function (t) {
      if (t.status !== 'done' || !t.doneAt) return false;
      var d = daysBetween(t.doneAt, today);
      return d >= 0 && d < days;
    }).length;
  }
  /* 권한: 게시자이고 진행 중 과제일 때만 편집 */
  function canEdit(project, isOwner) { return !!isOwner && !!project && project.status !== 'done'; }

  /* ---------- 편집 ---------- */
  function idSet(arr) { var s = {}; (arr || []).forEach(function (x) { s[x.id] = x; }); return s; }

  /* 편집 입력 검증. kind: 'task' | 'issue'. 오류 메시지 배열(빈 배열 = 통과) */
  function validateItem(kind, it, D) {
    var errs = [];
    if (!it) return ['항목 없음'];
    var title = String(it.title == null ? '' : it.title).trim();
    if (!title) errs.push('제목을 입력하세요.');
    else if (title.length > TITLE_MAX) errs.push('제목은 ' + TITLE_MAX + '자 이내로 입력하세요.');
    if (String(it.detail || '').length > DETAIL_MAX) errs.push('상세 내용은 ' + DETAIL_MAX + '자 이내로 입력하세요.');
    var project = idSet(D.projects)[it.projectId];
    if (!project) errs.push('없는 과제입니다.');
    if (!idSet(D.modules)[it.module]) errs.push('항목을 선택하세요.');
    if (!idSet(D.members)[it.assignee]) errs.push('담당자를 선택하세요.');
    var ms = idSet(D.milestones)[it.milestoneId];
    if (!ms) errs.push('마일스톤을 선택하세요.');
    else if (ms.projectId !== it.projectId) errs.push('다른 과제의 마일스톤입니다.');
    if (kind === 'task') {
      if (TASK_STATUSES.indexOf(it.status) < 0) errs.push('상태 값이 올바르지 않습니다.');
      if (!parseLocalDate(it.due)) errs.push('마감일을 입력하세요.');
    } else if (kind === 'issue') {
      if (ISSUE_STATUSES.indexOf(it.status) < 0) errs.push('상태 값이 올바르지 않습니다.');
      if (!(it.severity in SEVERITY_RANK)) errs.push('심각도를 선택하세요.');
      if (it.taskId) {
        var t = idSet(D.tasks)[it.taskId];
        if (!t || t.projectId !== it.projectId) errs.push('연결 할 일이 올바르지 않습니다.');
      }
    } else errs.push('알 수 없는 종류: ' + kind);
    return errs;
  }

  /* 추가·수정·삭제를 적용한 새 배열 반환 (원본 불변).
     change: { op:'add'|'update'|'delete', item?, id?, patch? }, kind: 'task'|'issue', today: 'YYYY-MM-DD' */
  function applyChange(items, change, kind, today) {
    items = items || [];
    var doneKey = kind === 'issue' ? 'resolvedAt' : 'doneAt';
    var stamp = function (prev, next) {
      var o = Object.assign({}, next, { updatedAt: today });
      if (o.title != null) o.title = String(o.title).trim();
      if (o.status === 'done') o[doneKey] = (prev && prev.status === 'done' && prev[doneKey]) || o[doneKey] || today;
      else o[doneKey] = null;
      return o;
    };
    if (change.op === 'add') {
      if (items.some(function (x) { return x.id === change.item.id; })) throw new Error('중복 ID: ' + change.item.id);
      return items.concat([stamp(null, change.item)]);
    }
    if (change.op === 'update') {
      var found = false;
      var out = items.map(function (x) {
        if (x.id !== change.id) return x;
        found = true;
        return stamp(x, Object.assign({}, x, change.patch, { id: x.id, projectId: x.projectId }));
      });
      if (!found) throw new Error('없는 ID: ' + change.id);
      return out;
    }
    if (change.op === 'delete') return items.filter(function (x) { return x.id !== change.id; });
    throw new Error('알 수 없는 작업: ' + change.op);
  }

  /* 새 ID: prefix + 3자리 번호 (기존 최대값 + 1) */
  function nextId(items, prefix) {
    var max = 0;
    (items || []).forEach(function (x) {
      if (String(x.id).indexOf(prefix) === 0) {
        var n = parseInt(String(x.id).slice(prefix.length), 10);
        if (n > max) max = n;
      }
    });
    var s = String(max + 1);
    while (s.length < 3) s = '0' + s;
    return prefix + s;
  }

  /* ---------- 데이터 정합성 ---------- */
  function validateData(D) {
    if (!D) return ['데이터 없음'];
    var errs = [], ids = {};
    ['modules', 'members', 'projects', 'milestones', 'tasks', 'issues', 'docs', 'snapshots'].forEach(function (k) {
      if (!Array.isArray(D[k])) errs.push(k + ': 배열이 아님');
    });
    if (errs.length) return errs;
    ['modules', 'members', 'projects', 'milestones', 'tasks', 'issues', 'docs'].forEach(function (k) {
      D[k].forEach(function (x) {
        if (!x.id) errs.push(k + ': id 없음');
        else if (ids[x.id]) errs.push('중복 ID: ' + x.id);
        ids[x.id] = 1;
      });
    });
    var P = idSet(D.projects), M = idSet(D.milestones), U = idSet(D.members), MOD = idSet(D.modules), T = idSet(D.tasks);
    var date = function (w, v, nullable) { if (v == null && nullable) return; if (!parseLocalDate(v)) errs.push(w + ': 날짜 형식 오류 (' + v + ')'); };
    var ref = function (w, set, v, label) { if (!set[v]) errs.push(w + ': 없는 ' + label + ' 참조 (' + v + ')'); };
    if (!parseLocalDate(D.updatedAt)) errs.push('updatedAt 날짜 형식 오류');
    if (!D.version) errs.push('version 없음');

    D.modules.forEach(function (m) { ref(m.id, U, m.lead, '리더'); });
    D.members.forEach(function (u) { if (u.module != null) ref(u.id, MOD, u.module, '항목'); });
    D.projects.forEach(function (p) {
      date(p.id + '.start', p.start); date(p.id + '.end', p.end);
      if (daysBetween(p.start, p.end) < 0) errs.push(p.id + ': 시작일이 종료일보다 늦음');
      if (PROJECT_STATUSES.indexOf(p.status) < 0) errs.push(p.id + ': 잘못된 상태 ' + p.status);
    });
    D.milestones.forEach(function (m) {
      ref(m.id, P, m.projectId, '과제');
      date(m.id + '.start', m.start); date(m.id + '.end', m.end);
      if (daysBetween(m.start, m.end) < 0) errs.push(m.id + ': 시작일이 종료일보다 늦음');
      if (MILESTONE_STATUSES.indexOf(m.status) < 0) errs.push(m.id + ': 잘못된 상태 ' + m.status);
    });
    var sameProject = function (w, x) { var m = M[x.milestoneId]; if (m && m.projectId !== x.projectId) errs.push(w + ': 다른 과제의 마일스톤 참조'); };
    D.tasks.forEach(function (t) {
      ref(t.id, P, t.projectId, '과제'); ref(t.id, MOD, t.module, '항목'); ref(t.id, U, t.assignee, '담당자'); ref(t.id, M, t.milestoneId, '마일스톤');
      sameProject(t.id, t);
      date(t.id + '.due', t.due); date(t.id + '.doneAt', t.doneAt, true);
      if (TASK_STATUSES.indexOf(t.status) < 0) errs.push(t.id + ': 잘못된 상태 ' + t.status);
      if ((t.status === 'done') !== !!t.doneAt) errs.push(t.id + ': 완료 상태와 doneAt 불일치');
      if (P[t.projectId] && P[t.projectId].status === 'done' && t.status !== 'done') errs.push(t.id + ': 완료 과제에 미완료 할 일');
    });
    D.issues.forEach(function (i) {
      ref(i.id, P, i.projectId, '과제'); ref(i.id, MOD, i.module, '항목'); ref(i.id, U, i.assignee, '담당자'); ref(i.id, M, i.milestoneId, '마일스톤');
      sameProject(i.id, i);
      if (i.taskId != null) { ref(i.id, T, i.taskId, '할 일'); if (T[i.taskId] && T[i.taskId].projectId !== i.projectId) errs.push(i.id + ': 다른 과제의 할 일 연결'); }
      date(i.id + '.createdAt', i.createdAt); date(i.id + '.resolvedAt', i.resolvedAt, true);
      if (!(i.severity in SEVERITY_RANK)) errs.push(i.id + ': 잘못된 심각도 ' + i.severity);
      if (ISSUE_STATUSES.indexOf(i.status) < 0) errs.push(i.id + ': 잘못된 상태 ' + i.status);
      if ((i.status === 'done') !== !!i.resolvedAt) errs.push(i.id + ': 상태와 resolvedAt 불일치');
      if (i.resolvedAt && daysBetween(i.createdAt, i.resolvedAt) < 0) errs.push(i.id + ': 해결일이 등록일보다 빠름');
      if (P[i.projectId] && P[i.projectId].status === 'done' && i.status !== 'done') errs.push(i.id + ': 완료 과제에 열린 이슈');
    });
    D.docs.forEach(function (d) {
      ref(d.id, P, d.projectId, '과제'); ref(d.id, U, d.author, '작성자');
      if (d.module != null) ref(d.id, MOD, d.module, '항목');
      date(d.id + '.updatedAt', d.updatedAt);
      if (!/^v\d+\.\d+$/.test(d.version)) errs.push(d.id + ': 버전 형식 오류 (' + d.version + ')');
    });
    D.snapshots.forEach(function (s, k) { ref('snapshot#' + k, P, s.projectId, '과제'); date('snapshot#' + k + '.week', s.week); });
    return errs;
  }

  return {
    SEVERITIES: SEVERITIES, TASK_STATUSES: TASK_STATUSES, ISSUE_STATUSES: ISSUE_STATUSES,
    parseLocalDate: parseLocalDate, formatLocalDate: formatLocalDate, addDays: addDays, daysBetween: daysBetween,
    progress: progress, scope: scope, moduleProgress: moduleProgress, compareMatrix: compareMatrix,
    isOpenIssue: isOpenIssue, openIssueCount: openIssueCount, countBySeverity: countBySeverity,
    nextMilestone: nextMilestone, currentMilestone: currentMilestone, delta: delta,
    filterIssues: filterIssues, sortIssues: sortIssues, groupTasksByStatus: groupTasksByStatus, sortChecklist: sortChecklist,
    timelinePos: timelinePos, timelineBar: timelineBar, monthTicks: monthTicks,
    isOverdue: isOverdue, isRecent: isRecent, doneWithin: doneWithin, canEdit: canEdit,
    validateItem: validateItem, applyChange: applyChange, nextId: nextId, validateData: validateData
  };
});
