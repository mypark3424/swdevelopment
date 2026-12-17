/* 순수 로직 함수: 브라우저(window.Logic)와 Node(require) 겸용. DOM을 쓰지 않음. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var DAY = 86400000;
  var SEVERITY_RANK = { critical: 0, high: 1, medium: 2, low: 3 };
  var SEVERITIES = ['critical', 'high', 'medium', 'low'];
  var TASK_STATUSES = ['todo', 'doing', 'review', 'done'];
  var ISSUE_STATUSES = ['open', 'in-progress', 'resolved', 'closed'];
  var MILESTONE_STATUSES = ['done', 'active', 'planned', 'delayed'];

  /* 'YYYY-MM-DD' → 로컬 자정 Date. Date 객체면 로컬 자정으로 맞춤. */
  function parseLocalDate(s) {
    if (s instanceof Date) return new Date(s.getFullYear(), s.getMonth(), s.getDate());
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getMonth() === +m[2] - 1 ? d : null; // 2026-02-30 같은 값 거부
  }

  /* 로컬 Date → 'YYYY-MM-DD' (toISOString은 UTC라 쓰지 않음) */
  function formatLocalDate(d) {
    d = parseLocalDate(d);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* b - a (일). 서머타임과 무관하게 정수로 반올림 */
  function daysBetween(a, b) {
    var da = parseLocalDate(a), db = parseLocalDate(b);
    if (!da || !db) return NaN;
    return Math.round((db - da) / DAY);
  }

  function pct(part, total) {
    return total ? Math.round((part / total) * 100) : 0;
  }

  function progress(tasks) {
    tasks = tasks || [];
    return pct(tasks.filter(function (t) { return t.status === 'done'; }).length, tasks.length);
  }

  function milestoneProgress(milestoneId, tasks) {
    return progress((tasks || []).filter(function (t) { return t.milestoneId === milestoneId; }));
  }

  function isOpenIssue(i) {
    return i.status === 'open' || i.status === 'in-progress';
  }

  function openIssueCount(issues) {
    return (issues || []).filter(isOpenIssue).length;
  }

  /* 심각도별 건수. onlyOpen=true면 열린 이슈만 */
  function countBySeverity(issues, onlyOpen) {
    var out = { critical: 0, high: 0, medium: 0, low: 0 };
    (issues || []).forEach(function (i) {
      if (onlyOpen && !isOpenIssue(i)) return;
      if (i.severity in out) out[i.severity]++;
    });
    return out;
  }

  /* 오늘 이후(오늘 포함) 종료일이 가장 가까운 미완료 마일스톤. 없으면 null */
  function nextMilestone(milestones, today) {
    var list = (milestones || [])
      .filter(function (m) { return m.status !== 'done' && daysBetween(today, m.end) >= 0; })
      .sort(function (a, b) { return daysBetween(b.end, a.end); });
    if (!list.length) return null;
    return { milestone: list[0], daysLeft: daysBetween(today, list[0].end) };
  }

  /* 현재 진행 중인 마일스톤 (오늘이 기간 안). 없으면 null */
  function currentMilestone(milestones, today) {
    return (milestones || []).filter(function (m) {
      return daysBetween(m.start, today) >= 0 && daysBetween(today, m.end) >= 0;
    })[0] || null;
  }

  /* 증감: diff, 이모지, tone(good/bad/neutral) */
  function delta(curr, prev, higherIsBetter) {
    if (higherIsBetter === undefined) higherIsBetter = true;
    if (typeof prev !== 'number' || isNaN(prev)) return { diff: 0, emoji: '➖', tone: 'neutral' };
    var diff = curr - prev;
    if (diff === 0) return { diff: 0, emoji: '➖', tone: 'neutral' };
    var up = diff > 0;
    return {
      diff: diff,
      emoji: up ? '🔺' : '🔻',
      tone: up === higherIsBetter ? 'good' : 'bad'
    };
  }

  /* 조건 AND 필터. 빈 값('' / 'all' / undefined)은 조건 없음 */
  function filterIssues(issues, f) {
    f = f || {};
    var on = function (v) { return v !== undefined && v !== null && v !== '' && v !== 'all'; };
    var q = on(f.q) ? String(f.q).trim().toLowerCase() : '';
    return (issues || []).filter(function (i) {
      if (on(f.severity) && i.severity !== f.severity) return false;
      if (on(f.status) && i.status !== f.status) return false;
      if (on(f.assignee) && i.assignee !== f.assignee) return false;
      if (on(f.milestoneId) && i.milestoneId !== f.milestoneId) return false;
      if (q && (i.title + ' ' + i.id).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
  }

  /* 정렬 (원본 불변). severity는 순위, status는 진행 순서, 나머지는 문자열 비교 */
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
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; // 안정적인 2차 기준
    });
  }

  /* 칸반 4열 그룹. milestoneId가 주어지면 그 마일스톤만 */
  function groupTasksByStatus(tasks, milestoneId) {
    var out = { todo: [], doing: [], review: [], done: [] };
    (tasks || []).forEach(function (t) {
      if (milestoneId && milestoneId !== 'all' && t.milestoneId !== milestoneId) return;
      if (out[t.status]) out[t.status].push(t);
    });
    return out;
  }

  /* 날짜의 타임라인 위치 (%, 0~100으로 제한). 종료일 하루 끝까지 포함 */
  function timelinePos(date, start, end) {
    var total = daysBetween(start, end) + 1;
    if (!(total > 0)) return 0;
    var p = (daysBetween(start, date) / total) * 100;
    return Math.max(0, Math.min(100, p));
  }

  /* 기간 막대의 left/width (%) */
  function timelineBar(item, start, end) {
    var left = timelinePos(item.start, start, end);
    var right = timelinePos(formatLocalDate(new Date(parseLocalDate(item.end).getTime() + DAY)), start, end);
    return { left: left, width: Math.max(0, right - left) };
  }

  function isOverdue(task, today) {
    return task.status !== 'done' && !!task.due && daysBetween(task.due, today) > 0;
  }

  function isRecent(doc, today, days) {
    if (days === undefined) days = 7;
    var d = daysBetween(doc.updatedAt, today);
    return d >= 0 && d < days;
  }

  /* 최근 n일(오늘 포함) 안에 완료된 작업 수 */
  function doneWithin(tasks, today, days) {
    return (tasks || []).filter(function (t) {
      if (t.status !== 'done' || !t.doneAt) return false;
      var d = daysBetween(t.doneAt, today);
      return d >= 0 && d < days;
    }).length;
  }

  /* 월 눈금: start~end 사이 각 월 1일의 위치 */
  function monthTicks(start, end) {
    var s = parseLocalDate(start), e = parseLocalDate(end), out = [];
    var d = new Date(s.getFullYear(), s.getMonth(), 1);
    while (d <= e) {
      out.push({ label: (d.getMonth() + 1) + '월', pos: timelinePos(d, start, end), date: formatLocalDate(d) });
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    }
    return out;
  }

  /* 데이터 정합성 검사. 오류 메시지 배열을 반환 (빈 배열 = 정상) */
  function validateData(D) {
    var errs = [];
    if (!D) return ['데이터 없음'];
    var ids = {};
    var idSet = function (arr) { var s = {}; (arr || []).forEach(function (x) { s[x.id] = 1; }); return s; };
    var members = idSet(D.members), milestones = idSet(D.milestones);

    ['members', 'milestones', 'tasks', 'issues', 'docs'].forEach(function (k) {
      if (!Array.isArray(D[k])) { errs.push(k + ': 배열이 아님'); return; }
      D[k].forEach(function (x) {
        if (!x.id) errs.push(k + ': id 없음');
        else if (ids[x.id]) errs.push('중복 ID: ' + x.id);
        ids[x.id] = 1;
      });
    });

    var date = function (where, v, nullable) {
      if (v == null && nullable) return;
      if (!parseLocalDate(v)) errs.push(where + ': 날짜 형식 오류 (' + v + ')');
    };
    var ref = function (where, set, v, label) {
      if (!set[v]) errs.push(where + ': 없는 ' + label + ' 참조 (' + v + ')');
    };

    (D.milestones || []).forEach(function (m) {
      date(m.id + '.start', m.start); date(m.id + '.end', m.end);
      if (daysBetween(m.start, m.end) < 0) errs.push(m.id + ': 시작일이 종료일보다 늦음');
      if (MILESTONE_STATUSES.indexOf(m.status) < 0) errs.push(m.id + ': 잘못된 상태 ' + m.status);
      ref(m.id, members, m.owner, '담당자');
    });
    (D.tasks || []).forEach(function (t) {
      ref(t.id, milestones, t.milestoneId, '마일스톤');
      ref(t.id, members, t.assignee, '담당자');
      date(t.id + '.due', t.due);
      date(t.id + '.doneAt', t.doneAt, true);
      if (TASK_STATUSES.indexOf(t.status) < 0) errs.push(t.id + ': 잘못된 상태 ' + t.status);
      if ((t.status === 'done') !== !!t.doneAt) errs.push(t.id + ': 완료 상태와 doneAt 불일치');
    });
    (D.issues || []).forEach(function (i) {
      ref(i.id, milestones, i.milestoneId, '마일스톤');
      ref(i.id, members, i.assignee, '담당자');
      date(i.id + '.createdAt', i.createdAt);
      date(i.id + '.resolvedAt', i.resolvedAt, true);
      if (!(i.severity in SEVERITY_RANK)) errs.push(i.id + ': 잘못된 심각도 ' + i.severity);
      if (ISSUE_STATUSES.indexOf(i.status) < 0) errs.push(i.id + ': 잘못된 상태 ' + i.status);
      if (isOpenIssue(i) === !!i.resolvedAt) errs.push(i.id + ': 상태와 resolvedAt 불일치');
      if (i.resolvedAt && daysBetween(i.createdAt, i.resolvedAt) < 0) errs.push(i.id + ': 해결일이 등록일보다 빠름');
    });
    (D.docs || []).forEach(function (d) {
      ref(d.id, milestones, d.milestoneId, '마일스톤');
      ref(d.id, members, d.author, '작성자');
      date(d.id + '.updatedAt', d.updatedAt);
      if (!/^v\d+\.\d+$/.test(d.version)) errs.push(d.id + ': 버전 형식 오류 (' + d.version + ')');
    });
    return errs;
  }

  return {
    SEVERITIES: SEVERITIES, TASK_STATUSES: TASK_STATUSES, ISSUE_STATUSES: ISSUE_STATUSES,
    parseLocalDate: parseLocalDate, formatLocalDate: formatLocalDate, daysBetween: daysBetween,
    progress: progress, milestoneProgress: milestoneProgress, isOpenIssue: isOpenIssue,
    openIssueCount: openIssueCount, countBySeverity: countBySeverity,
    nextMilestone: nextMilestone, currentMilestone: currentMilestone, delta: delta,
    filterIssues: filterIssues, sortIssues: sortIssues, groupTasksByStatus: groupTasksByStatus,
    timelinePos: timelinePos, timelineBar: timelineBar, monthTicks: monthTicks,
    isOverdue: isOverdue, isRecent: isRecent, doneWithin: doneWithin, validateData: validateData
  };
});
