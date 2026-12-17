/* 저장 계층: 게시된 기준 데이터(DATA) + 게시자의 로컬 변경.
   지금은 localStorage, 2차에는 같은 인터페이스의 Artifact DB 어댑터로 교체한다.
   createStore(storage, { key, validate })
   - storage: getItem/setItem/removeItem 을 가진 객체 (localStorage 또는 테스트용 가짜)
   - validate(kind, item, data): 오류 메시지 배열을 돌려주는 함수 (Logic.validateItem) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Store = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var FORMAT = 'swdash-export';

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function activeIds(base) {
    var s = {};
    (base.projects || []).forEach(function (p) { if (p.status !== 'done') s[p.id] = 1; });
    return s;
  }
  function inActive(base) { var a = activeIds(base); return function (x) { return !!a[x.projectId]; }; }

  /* 기준 데이터에서 진행 중 과제의 tasks/issues를 바꿔 끼운 작업 데이터 */
  function merge(base, tasks, issues) {
    var act = inActive(base), out = clone(base);
    var keep = function (x) { return !act(x); };
    out.tasks = base.tasks.filter(keep).map(clone).concat(tasks.filter(act).map(clone));
    out.issues = base.issues.filter(keep).map(clone).concat(issues.filter(act).map(clone));
    return out;
  }

  function createStore(storage, opts) {
    opts = opts || {};
    var key = opts.key || 'swdash.local';
    var validate = opts.validate || function () { return []; };

    function read() {
      try {
        var raw = storage && storage.getItem(key);
        if (!raw) return null;
        var v = JSON.parse(raw);
        if (!v || !Array.isArray(v.tasks) || !Array.isArray(v.issues)) return null;
        return v;
      } catch (e) { return null; }
    }

    return {
      /* 작업 데이터 { data, stale, hasLocal } */
      load: function (base) {
        var saved = read();
        if (!saved) return { data: clone(base), stale: false, hasLocal: false };
        return { data: merge(base, saved.tasks, saved.issues), stale: saved.baseVersion !== base.version, hasLocal: true, baseVersion: saved.baseVersion };
      },
      /* 진행 중 과제의 tasks/issues 저장. 성공 여부 반환 (용량 초과 등은 false) */
      save: function (working, base, now) {
        var act = inActive(base);
        var prev = read();
        var payload = {
          baseVersion: prev && prev.baseVersion ? prev.baseVersion : base.version,
          savedAt: now || '',
          tasks: working.tasks.filter(act),
          issues: working.issues.filter(act)
        };
        try { storage.setItem(key, JSON.stringify(payload)); return true; } catch (e) { return false; }
      },
      reset: function () { try { storage.removeItem(key); return true; } catch (e) { return false; } },
      isStale: function (base) { var s = read(); return !!s && s.baseVersion !== base.version; },
      hasLocal: function () { return !!read(); },

      /* 기준 대비 변경 건수 (진행 중 과제의 할 일·이슈) */
      changeCount: function (base, working) {
        var act = inActive(base), r = { added: 0, updated: 0, deleted: 0, total: 0 };
        ['tasks', 'issues'].forEach(function (k) {
          var b = {}, w = {};
          base[k].filter(act).forEach(function (x) { b[x.id] = JSON.stringify(x); });
          working[k].filter(act).forEach(function (x) { w[x.id] = JSON.stringify(x); });
          Object.keys(w).forEach(function (id) { if (!(id in b)) r.added++; else if (b[id] !== w[id]) r.updated++; });
          Object.keys(b).forEach(function (id) { if (!(id in w)) r.deleted++; });
        });
        r.total = r.added + r.updated + r.deleted;
        return r;
      },

      exportJSON: function (working, base, now) {
        var act = inActive(base);
        return JSON.stringify({
          format: FORMAT, baseVersion: base.version, exportedAt: now || '',
          projects: base.projects.filter(function (p) { return p.status !== 'done'; }).map(function (p) { return p.id; }),
          tasks: working.tasks.filter(act), issues: working.issues.filter(act)
        }, null, 2);
      },

      /* 붙여넣은 JSON 검증 → { ok, data?, errors[], ignored } . 완료 과제 항목은 무시 */
      importJSON: function (text, base) {
        var v;
        try { v = JSON.parse(text); } catch (e) { return { ok: false, errors: ['JSON 형식이 아닙니다.'], ignored: 0 }; }
        if (!v || v.format !== FORMAT || !Array.isArray(v.tasks) || !Array.isArray(v.issues)) {
          return { ok: false, errors: ['이 대시보드에서 내보낸 데이터가 아닙니다.'], ignored: 0 };
        }
        var act = inActive(base);
        var tasks = v.tasks.filter(act), issues = v.issues.filter(act);
        var ignored = v.tasks.length - tasks.length + v.issues.length - issues.length;
        var data = merge(base, tasks, issues);
        var errors = [], seen = {};
        [['task', tasks], ['issue', issues]].forEach(function (pair) {
          pair[1].forEach(function (it) {
            if (!it || !it.id) { errors.push('ID 없는 항목'); return; }
            if (seen[it.id]) errors.push(it.id + ': 중복 ID');
            seen[it.id] = 1;
            validate(pair[0], it, data).forEach(function (e) { errors.push(it.id + ': ' + e); });
          });
        });
        return errors.length ? { ok: false, errors: errors, ignored: ignored } : { ok: true, data: data, errors: [], ignored: ignored };
      }
    };
  }

  return { createStore: createStore, merge: merge, FORMAT: FORMAT };
});
