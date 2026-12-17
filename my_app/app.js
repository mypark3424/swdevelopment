/* 화면 렌더링 · 라우팅 · 편집 · 권한 · 모션 · 다크모드 */
{
  const BASE = window.DATA, L = window.Logic, Store = window.Store;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BASE_DATE = BASE.updatedAt;                               // 화면 계산 기준일 (데이터 기준일)
  const realToday = () => L.formatLocalDate(new Date());          // 편집 기록용 실제 날짜
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const animOK = () => !reduce.matches;
  const safeLS = (() => { try { const s = window.localStorage; s.getItem('x'); return s; } catch (e) { return null; } })();
  const pref = {
    get(k, d) { try { const v = safeLS && safeLS.getItem('swdash.ui.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { if (safeLS) safeLS.setItem('swdash.ui.' + k, JSON.stringify(v)); } catch (e) { /* 저장 불가 */ } }
  };
  const store = Store.createStore(safeLS, { key: 'swdash.local', validate: L.validateItem });

  const LABEL = {
    task: { todo: '⬜ 대기', doing: '🔄 진행중', done: '✅ 완료' },
    issue: { open: '열림', doing: '🔄 진행중', done: '✅ 완료' },
    sev: { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' },
    ms: { done: '✅ 완료', active: '🔄 진행 중', planned: '예정', delayed: '⚠️ 지연' },
    proj: { active: '🔄', done: '✅' },
    kind: { task: '할 일', issue: '이슈' }
  };
  const SEV_COLOR = { critical: 'var(--critical)', high: 'var(--warn)', medium: 'var(--brand)', low: 'var(--muted)' };
  const VIEWS = ['overview', 'modules', 'schedule', 'issues', 'docs'];
  const NO_FILTER = { severity: 'all', status: 'all', assignee: 'all', module: 'all', milestoneId: 'all', q: '' };

  /* ---------- 상태 ---------- */
  const loaded = store.load(BASE);
  let W = loaded.data;              // 작업 데이터 (기준 + 로컬 변경)
  let stale = loaded.stale;
  let isOwner = false;              // Artifact user 기능으로 확인
  let dev = false;                  // file:// 에서만 켤 수 있는 개발용 편집 모드
  let view = 'overview';
  const defaultProject = (BASE.projects.find(p => p.status !== 'done') || BASE.projects[0]).id;
  const ui = {
    project: defaultProject, modTab: BASE.modules[0].id,
    kb: { module: 'all', milestoneId: 'all' },
    f: Object.assign({}, NO_FILTER), sort: { key: 'severity', dir: 'asc' }, docType: 'all'
  };

  const owner = () => isOwner || dev;
  const proj = () => W.projects.find(p => p.id === ui.project);
  const editable = () => L.canEdit(proj(), owner());
  const S = () => L.scope(W, ui.project);
  const member = id => W.members.find(m => m.id === id) || { name: '—', role: '' };
  const modOf = id => W.modules.find(m => m.id === id);
  const msOf = id => W.milestones.find(m => m.id === id) || { id: id, title: '—', start: '', end: '' };
  const msShort = m => `${String(m.id).split('-').pop()} ${String(m.title).split(' (')[0]}`;
  const md = s => { const d = L.parseLocalDate(s); return d ? (d.getMonth() + 1) + '/' + d.getDate() : '—'; };
  const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
  const permText = () => !owner() ? '👁️ 보기 전용' : editable() ? '✏️ 편집 가능' : '🔒 완료 과제 · 읽기 전용';

  /* ---------- 모션 도우미 ---------- */
  const mem = {}; // 키 → 마지막 값 (이전 값에서 새 값으로 이동)
  const countUp = (el, to, from, dur) => {
    if (!animOK() || from === to) { el.textContent = to; return; }
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - (1 - k) ** 3;
      el.textContent = Math.round(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  /* 컨테이너 안의 i[data-k](막대)와 [data-nk](숫자)를 이전 값에서 새 값으로 움직임 */
  const motion = root => {
    root.querySelectorAll('i[data-k]').forEach((i, n) => {
      const k = 'b:' + i.dataset.k, to = +i.dataset.w, from = k in mem ? mem[k] : 0;
      mem[k] = to;
      if (!animOK() || from === to) { i.style.width = to + '%'; return; }
      i.style.transition = 'none'; i.style.width = from + '%'; i.getBoundingClientRect();
      i.style.transition = ''; i.style.transitionDelay = (from === 0 ? n * 60 : 0) + 'ms'; i.style.width = to + '%';
    });
    root.querySelectorAll('[data-nk]').forEach(el => {
      const k = 'n:' + el.dataset.nk, to = +el.dataset.n, first = !(k in mem), from = first ? 0 : mem[k];
      mem[k] = to;
      countUp(el, to, from, first ? 700 : 400);
    });
  };
  const bar = (k, w, cls, style) => `<i data-k="${esc(k)}" data-w="${Math.round(w)}"${cls ? ` class="${cls}"` : ''}${style ? ` style="${style}"` : ''}></i>`;

  /* ---------- 상단: 과제 선택 · 권한 · 로컬 변경 ---------- */
  const renderTop = () => {
    const ps = W.projects.slice().sort((a, b) => (a.status === 'done') - (b.status === 'done'));
    $('projects').innerHTML = ps.map(p => `<button type="button" class="chip" data-project="${esc(p.id)}" aria-pressed="${p.id === ui.project}" title="${esc(p.name)} · ${p.status === 'done' ? '완료' : '진행 중'}">${esc(p.id)} ${LABEL.proj[p.status]}</button>`).join('');
    $('perm').textContent = permText() + (dev && !isOwner ? ' (개발 모드)' : '');
    $('localbar').hidden = !owner();
    if (owner()) {
      const c = store.changeCount(BASE, W);
      $('localMsg').textContent = c.total
        ? `💾 변경 ${c.total}건 (추가 ${c.added} · 수정 ${c.updated} · 삭제 ${c.deleted}) · 아직 팀원에게 보이지 않음`
        : '💾 로컬 변경 없음 · 게시된 데이터와 같음';
      $('btnReset').disabled = !c.total && !store.hasLocal();
      $('staleMsg').hidden = !stale;
    }
    $('addTask').hidden = !editable();
    $('addIssue').hidden = !editable();
  };

  /* ---------- 개요 ---------- */
  let overviewSeen = false;
  const deltaText = (d, unit) => d.diff === 0 ? '➖ 지난주와 같음' : `${d.emoji} ${Math.abs(d.diff)}${unit} 지난주 대비`;
  const renderOverview = () => {
    const s = S(), p = s.project, prev = s.snapshots[s.snapshots.length - 1] || {};
    const prog = L.progress(s.tasks), open = L.openIssueCount(s.issues), sev = L.countBySeverity(s.issues, true);
    const done7 = L.doneWithin(s.tasks, BASE_DATE, 7);
    const next = L.nextMilestone(s.milestones, BASE_DATE), cur = L.currentMilestone(s.milestones, BASE_DATE);
    const ordered = s.milestones.slice().sort((a, b) => L.daysBetween(b.start, a.start));
    const after = next ? ordered[ordered.indexOf(next.milestone) + 1] : null;
    const kpis = [
      { l: '전체 진행률', v: prog, u: '%', d: L.delta(prog, prev.progress, true), du: '%p', hero: true },
      { l: '열린 이슈', v: open, u: '건', d: L.delta(open, prev.openIssues, false), du: '건' },
      { l: 'Critical 이슈', v: sev.critical, u: '건', d: L.delta(sev.critical, prev.critical, false), du: '건' },
      next ? { l: `${msShort(next.milestone)} 마감까지`, pre: 'D-', v: next.daysLeft, u: '', text: after ? `➡️ 다음: ${msShort(after)}` : '➡️ 마지막 단계' }
        : p.status === 'done' ? { l: '과제 상태', txt: '완료', text: `✅ ${p.end} 종료` } : { l: '다음 마일스톤', txt: '—', text: '남은 일정 없음' },
      { l: '이번 주 완료 할 일', v: done7, u: '개', d: L.delta(done7, prev.doneTasks, true), du: '개' }
    ];
    const fade = !overviewSeen && animOK();
    $('kpis').innerHTML = kpis.map((k, i) => `<div class="kpi${k.hero ? ' hero' : ''}"><span class="l">${esc(k.l)}</span>
      <span class="v">${k.pre || ''}${k.txt != null ? esc(k.txt) : `<span data-nk="kpi${i}" data-n="${k.v}">${k.v}</span>`}<small>${k.u || ''}</small></span>
      <span class="d ${k.d ? k.d.tone : 'neutral'}${fade ? ' fade' : ''}">${esc(k.d ? deltaText(k.d, k.du) : k.text)}</span></div>`).join('');
    if (fade) setTimeout(() => $('kpis').querySelectorAll('.d').forEach(d => d.classList.remove('fade')), 700);
    overviewSeen = true;

    const critMods = [...new Set(s.issues.filter(i => L.isOpenIssue(i) && i.severity === 'critical').map(i => i.module))];
    $('h-overview').textContent = p.status === 'done'
      ? `${p.name} 양산 완료 ✅ — 할 일 ${s.tasks.length}개 모두 완료`
      : `${p.name} ${cur ? msShort(cur) : ''} ${prog}% — ${sev.critical ? `Critical 이슈 ${sev.critical}건 (${critMods.join('·')})` : 'Critical 이슈 없음 ✅'}`;
    const delayed = s.milestones.filter(m => m.status === 'delayed');
    $('ovSub').textContent = `${p.start} ~ ${p.end} · 할 일 ${s.tasks.length}개 · 이슈 ${s.issues.length}건` + (delayed.length ? ` · ⚠️ 지연 단계: ${delayed.map(msShort).join(', ')}` : '');

    $('modBars').innerHTML = W.modules.map(m => {
      const pr = L.moduleProgress(s.tasks, p.id, m.id), oi = s.issues.filter(i => i.module === m.id && L.isOpenIssue(i)).length;
      return `<button type="button" class="brow" data-gomod="${esc(m.id)}"><span class="t">${pr === 100 ? '✅ ' : ''}${esc(m.name)}</span><span class="n">${pr}% · 이슈 ${oi}</span>
        <span class="track">${bar('mod:' + m.id, pr, pr === 100 ? 'ok' : '')}</span></button>`;
    }).join('');
    const maxSev = Math.max(1, ...L.SEVERITIES.map(k => sev[k]));
    $('sevBars').innerHTML = L.SEVERITIES.map(k => `<div class="brow"><span class="t"><span class="sev ${k}">${LABEL.sev[k]}</span></span><span class="n">${sev[k]}건</span>
      <span class="track">${bar('sev:' + k, (sev[k] / maxSev) * 100, '', `background:${SEV_COLOR[k]}`)}</span></div>`).join('');

    const mx = L.compareMatrix(W);
    $('matrix').innerHTML = `<thead><tr><th>과제</th>${W.modules.map(m => `<th>${esc(m.name)}</th>`).join('')}<th>전체</th></tr></thead><tbody>${mx.map(r =>
      `<tr class="${r.project.id === p.id ? 'sel' : ''}"><th class="pname">${esc(r.project.id)} ${LABEL.proj[r.project.status]}</th>${r.cells.map(c =>
        `<td><button type="button" class="cell" data-cell="${esc(r.project.id)}|${esc(c.module)}" style="background:color-mix(in srgb,var(--brand) ${Math.round(6 + c.progress * 0.3)}%,var(--bg))" aria-label="${esc(r.project.id)} ${esc(c.module)} 진행률 ${c.progress}%">${c.progress}%${c.progress === 100 ? ' ✅' : ''}</button></td>`).join('')}
        <td><b>${r.progress}%</b></td></tr>`).join('')}</tbody>`;

    const td = L.delta(open, prev.openIssues, false);
    $('trendTitle').textContent = td.diff === 0 ? '열린 이슈가 지난주와 같습니다 ➖'
      : `열린 이슈가 지난주보다 ${Math.abs(td.diff)}건 ${td.diff > 0 ? '늘었습니다' : '줄었습니다'} ${td.emoji}`;
    trendPts = s.snapshots.map(x => ({ x: md(x.week), y: x.openIssues })).concat([{ x: p.status === 'done' ? '최종' : '이번 주', y: open }]);
    motion($('v-overview'));
    drawTrend();
  };

  let trendPts = [], trendFor = null;
  const drawTrend = () => {
    const svg = $('trend'), W2 = svg.clientWidth, H = 220;
    if (!W2 || trendPts.length < 2) return;
    const pad = { l: 34, r: 28, t: 26, b: 30 };
    const max = Math.max(5, Math.ceil(Math.max(...trendPts.map(p => p.y)) / 5) * 5);
    const n = trendPts.length - 1;
    const x = i => pad.l + (W2 - pad.l - pad.r) * i / n;
    const y = v => pad.t + (H - pad.t - pad.b) * (1 - v / max);
    const every = W2 < 480 ? 2 : 1;
    let g = '';
    for (let v = 0; v <= max; v += 5) g += `<line class="grid" x1="${pad.l}" x2="${W2 - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    trendPts.forEach((p, i) => { if (i % every === 0 || i === n) g += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(p.x)}</text>`; });
    const line = trendPts.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.y)}`).join('');
    const last = trendPts[n];
    svg.setAttribute('viewBox', `0 0 ${W2} ${H}`);
    svg.innerHTML = `${g}<path class="ar" d="${line}L${x(n)},${y(0)}L${x(0)},${y(0)}Z"/><path class="ln" d="${line}"/>
      <g class="end"><circle class="dot" cx="${x(n)}" cy="${y(last.y)}" r="6"/><text class="val" x="${x(n)}" y="${y(last.y) - 12}" text-anchor="end">${last.y}건</text></g>`;
    if (trendFor !== ui.project && animOK()) {
      const ln = svg.querySelector('.ln'), len = ln.getTotalLength(), fades = svg.querySelectorAll('.ar,.end');
      ln.style.strokeDasharray = len; ln.style.strokeDashoffset = len;
      fades.forEach(f => { f.style.opacity = 0; });
      ln.getBoundingClientRect();
      ln.style.transition = 'stroke-dashoffset .8s ease-out'; ln.style.strokeDashoffset = 0;
      fades.forEach(f => { f.style.transition = 'opacity .3s .7s'; f.style.opacity = ''; });
    }
    trendFor = ui.project;
  };
  const trendRO = new ResizeObserver(() => { if (view === 'overview') drawTrend(); });
  trendRO.observe($('trend'));

  /* ---------- 항목 ---------- */
  const statusSeg = t => `<div class="seg" role="group" aria-label="상태 변경: ${esc(t.title)}">${L.TASK_STATUSES.map(st =>
    `<button type="button" data-set="task|${esc(t.id)}|${st}" aria-pressed="${t.status === st}">${LABEL.task[st]}</button>`).join('')}</div>`;
  const taskMeta = (t, withModule) => {
    const linked = W.issues.filter(i => i.taskId === t.id && L.isOpenIssue(i)).length;
    return `<div class="meta">${withModule ? `<span class="tag">${esc(t.module)}</span>` : ''}<span>${esc(member(t.assignee).name)}</span><span>마감 ${md(t.due)}</span>
      <span>${esc(msShort(msOf(t.milestoneId)))}</span>${L.isOverdue(t, BASE_DATE) ? '<span class="od">⚠️ 마감 지남</span>' : ''}${linked ? `<span>열린 이슈 ${linked}</span>` : ''}</div>`;
  };
  const renderModules = () => {
    const s = S(), p = s.project, ed = editable();
    if (!modOf(ui.modTab)) ui.modTab = W.modules[0].id;
    $('modTabs').innerHTML = W.modules.map(m => {
      const pr = L.moduleProgress(s.tasks, p.id, m.id), oi = s.issues.filter(i => i.module === m.id && L.isOpenIssue(i)).length;
      return `<button type="button" class="chip" data-mod="${esc(m.id)}" aria-pressed="${m.id === ui.modTab}">${esc(m.name)} ${pr}%${pr === 100 ? ' ✅' : ''} · 이슈 ${oi}</button>`;
    }).join('');
    const m = modOf(ui.modTab), ts = s.tasks.filter(t => t.module === m.id), pr = L.progress(ts);
    const cnt = st => ts.filter(t => t.status === st).length;
    $('modHead').innerHTML = `<h2>${esc(m.name)} <span data-nk="modp" data-n="${pr}">${pr}</span>%</h2>
      <span class="counts">✅ ${cnt('done')} · 🔄 ${cnt('doing')} · ⬜ ${cnt('todo')}</span>
      <p class="muted">${esc(m.desc)} · 리더 ${esc(member(m.lead).name)}</p>
      <span class="track big">${bar('modtab', pr, pr === 100 ? 'ok' : '')}</span>`;
    const list = L.sortChecklist(ts);
    $('checklist').innerHTML = list.length ? list.map(t => `<div class="item${t.status === 'done' ? ' done' : ''}">
      ${ed ? statusSeg(t) : `<span class="st">${LABEL.task[t.status]}</span>`}
      <div><button type="button" class="ttl" data-open="task|${esc(t.id)}">${esc(t.title)}</button>${taskMeta(t)}</div></div>`).join('')
      : `<p class="empty">등록된 할 일이 없습니다.${ed ? ' "+ 할 일 추가"로 등록하세요.' : ''}</p>`;
    const oi = L.sortIssues(s.issues.filter(i => i.module === m.id && L.isOpenIssue(i)), 'severity', 'asc');
    $('modIssuesTitle').textContent = `${m.name}의 열린 이슈 ${oi.length}건`;
    $('modIssues').innerHTML = oi.length ? oi.slice(0, 5).map(i => `<div class="item"><span class="sev ${esc(i.severity)}">${LABEL.sev[i.severity]}</span>
      <div><button type="button" class="ttl" data-open="issue|${esc(i.id)}">${esc(i.title)}</button><div class="meta"><span>${LABEL.issue[i.status]}</span><span>${esc(member(i.assignee).name)}</span><span>${esc(msShort(msOf(i.milestoneId)))}</span></div></div></div>`).join('')
      + (oi.length > 5 ? `<p class="empty">외 ${oi.length - 5}건</p>` : '')
      : '<p class="empty">열린 이슈가 없습니다 ✅</p>';
    $('mdSub').textContent = `${p.name} · ${ed ? '상태 버튼을 누르면 바로 저장됩니다. 제목을 누르면 상세 편집' : permText() + ' · 제목을 누르면 상세 보기'}`;
    motion($('v-modules'));
  };

  /* ---------- 일정 ---------- */
  let tlFor = null, pendingFlash = null;
  const renderSchedule = () => {
    const s = S(), p = s.project;
    const ms = s.milestones.slice().sort((a, b) => L.daysBetween(b.start, a.start));
    const ticks = L.monthTicks(p.start, p.end);
    const tickHtml = ticks.map(t => `<span class="tick" style="left:${t.pos}%"></span>`).join('');
    const prOf = m => L.progress(s.tasks.filter(t => t.milestoneId === m.id));
    const inRange = L.daysBetween(p.start, BASE_DATE) >= 0 && L.daysBetween(BASE_DATE, p.end) >= 0;
    const tl = $('timeline');
    tl.innerHTML = `<div class="tl-labels"><div></div>${ms.map(m => `<div data-ms="${esc(m.id)}"><b>${esc(msShort(m))}</b><span class="muted">${LABEL.ms[m.status]} · ${prOf(m)}% · ${md(m.start)}~${md(m.end)}</span></div>`).join('')}</div>
      <div class="tl-tracks"><div class="tl-months">${ticks.map(t => `<span style="left:${t.pos}%">${t.label}</span>`).join('')}</div>
      ${ms.map((m, i) => { const b = L.timelineBar(m, p.start, p.end); return `<div class="tl-row" data-ms="${esc(m.id)}">${tickHtml}
        <span class="ml">${esc(msShort(m))} · ${LABEL.ms[m.status]} · ${prOf(m)}%</span>
        <div class="tbar ${esc(m.status)}" style="left:${b.left}%;width:${b.width}%;transition-delay:${i * 60}ms" title="${esc(m.title)} ${m.start} ~ ${m.end}"><i style="width:${prOf(m)}%"></i></div></div>`; }).join('')}
      ${inRange ? `<div class="today" style="left:${L.timelinePos(BASE_DATE, p.start, p.end)}%"><span>기준일</span></div>` : ''}</div>`;
    if (tlFor !== ui.project && animOK()) {
      tl.classList.add('grow');
      requestAnimationFrame(() => requestAnimationFrame(() => tl.classList.remove('grow')));
    }
    tlFor = ui.project;

    if (ui.kb.milestoneId !== 'all' && !s.milestones.some(m => m.id === ui.kb.milestoneId)) ui.kb.milestoneId = 'all';
    $('kbModules').innerHTML = [{ id: 'all', name: '전체' }].concat(W.modules).map(m => `<button type="button" class="chip" data-kbmod="${esc(m.id)}" aria-pressed="${ui.kb.module === m.id}">${esc(m.name)}</button>`).join('');
    $('kbMilestone').innerHTML = opt('all', '마일스톤 전체', ui.kb.milestoneId === 'all') + ms.map(m => opt(m.id, msShort(m), ui.kb.milestoneId === m.id)).join('');
    const g = L.groupTasksByStatus(s.tasks, ui.kb);
    $('kanban').innerHTML = L.TASK_STATUSES.map(st => {
      const list = g[st].slice().sort((a, b) => L.daysBetween(b.due, a.due));
      return `<div class="col"><h3>${LABEL.task[st]}<span>${list.length}</span></h3>${list.length ? list.map(t =>
        `<button type="button" class="tcard" data-open="task|${esc(t.id)}"><b>${esc(t.title)}</b>${taskMeta(t, true)}</button>`).join('') : '<p class="empty">할 일 없음</p>'}</div>`;
    }).join('');
    const next = L.nextMilestone(s.milestones, BASE_DATE), cur = L.currentMilestone(s.milestones, BASE_DATE);
    const od = s.tasks.filter(t => L.isOverdue(t, BASE_DATE)).length, dl = s.milestones.filter(m => m.status === 'delayed').length;
    $('scSub').textContent = p.status === 'done' ? `${p.name} · ${p.start} ~ ${p.end} · 모든 마일스톤 완료 ✅`
      : `${p.name} · 현재 ${cur ? msShort(cur) : '—'} 단계${next ? ` · ${msShort(next.milestone)} 마감 D-${next.daysLeft}` : ''} · 마감 지난 할 일 ${od}개${dl ? ` · ⚠️ 지연 단계 ${dl}개` : ''}`;

    if (pendingFlash) {
      const id = pendingFlash; pendingFlash = null;
      const els = tl.querySelectorAll(`[data-ms="${CSS.escape(id)}"]`);
      els.forEach(el => el.classList.add('flash'));
      if (els[0]) els[0].scrollIntoView({ block: 'center', behavior: animOK() ? 'smooth' : 'auto' });
    }
  };

  /* ---------- 이슈 ---------- */
  const COLS = [
    { k: 'id', l: 'ID' }, { k: 'title', l: '제목' }, { k: 'module', l: '항목' }, { k: 'severity', l: '심각도' },
    { k: 'status', l: '상태' }, { k: 'assignee', l: '담당자' }, { k: 'milestoneId', l: '마일스톤' }, { k: 'createdAt', l: '등록일' }
  ];
  const FIELDS = { fSeverity: 'severity', fStatus: 'status', fAssignee: 'assignee', fModule: 'module', fMilestone: 'milestoneId', fQ: 'q' };
  let shownCount = null;
  const renderIssues = () => {
    const s = S(), ed = editable();
    if (ui.f.milestoneId !== 'all' && !s.milestones.some(m => m.id === ui.f.milestoneId)) ui.f.milestoneId = 'all';
    $('fSeverity').innerHTML = opt('all', '전체') + L.SEVERITIES.map(k => opt(k, LABEL.sev[k])).join('');
    $('fStatus').innerHTML = opt('all', '전체') + L.ISSUE_STATUSES.map(k => opt(k, LABEL.issue[k])).join('');
    $('fAssignee').innerHTML = opt('all', '전체') + W.members.map(m => opt(m.id, `${m.name} (${m.role})`)).join('');
    $('fModule').innerHTML = opt('all', '전체') + W.modules.map(m => opt(m.id, m.name)).join('');
    $('fMilestone').innerHTML = opt('all', '전체') + s.milestones.map(m => opt(m.id, msShort(m))).join('');
    for (const id in FIELDS) $(id).value = ui.f[FIELDS[id]];
    $('isHead').innerHTML = COLS.map(c => {
      const on = ui.sort.key === c.k;
      return `<th${on ? ` aria-sort="${ui.sort.dir === 'asc' ? 'ascending' : 'descending'}"` : ''}><button type="button" data-sort="${c.k}">${c.l}${on ? (ui.sort.dir === 'asc' ? ' 🔼' : ' 🔽') : ''}</button></th>`;
    }).join('');
    const rows = L.sortIssues(L.filterIssues(s.issues, ui.f), ui.sort.key, ui.sort.dir);
    $('isBody').innerHTML = rows.length ? rows.map(i => {
      const m = msOf(i.milestoneId);
      const st = ed ? `<select data-istatus="${esc(i.id)}" aria-label="상태 변경: ${esc(i.title)}">${L.ISSUE_STATUSES.map(k => opt(k, LABEL.issue[k], i.status === k)).join('')}</select>` : LABEL.issue[i.status];
      return `<tr><td class="nowrap">${esc(i.id)}</td><td><button type="button" class="ttl" data-open="issue|${esc(i.id)}">${esc(i.title)}</button></td>
        <td><span class="tag">${esc(i.module)}</span></td><td><span class="sev ${esc(i.severity)}">${LABEL.sev[i.severity]}</span></td>
        <td class="nowrap">${st}</td><td class="nowrap">${esc(member(i.assignee).name)}</td>
        <td><button type="button" class="link" data-goms="${esc(m.id)}" title="${esc(m.title)} 일정 보기">${esc(msShort(m))} ➡️</button></td>
        <td class="nowrap">${esc(i.createdAt)}</td></tr>`;
    }).join('') : `<tr><td colspan="${COLS.length}" data-l="" class="empty">조건에 맞는 이슈가 없습니다. 필터를 초기화해 보세요.</td></tr>`;
    $('isTotal').textContent = s.issues.length;
    countUp($('isCount'), rows.length, shownCount == null ? rows.length : shownCount, 300);
    shownCount = rows.length;
    const sev = L.countBySeverity(s.issues, true);
    $('isSub').textContent = `${s.project.name} · 열린 이슈 ${L.openIssueCount(s.issues)}건 · Critical ${sev.critical}건 · ${ed ? '상태 칸에서 바로 진행중·완료로 바꿀 수 있습니다' : permText()}`;
  };

  /* ---------- 문서 ---------- */
  const DOC_TYPES = ['사양서', '튜닝 가이드', '테스트 보고서', '회의록'];
  const renderDocs = () => {
    const s = S();
    if (ui.docType !== 'all' && !DOC_TYPES.includes(ui.docType)) ui.docType = 'all';
    $('docTabs').innerHTML = [{ id: 'all', l: '전체', n: s.docs.length }].concat(DOC_TYPES.map(t => ({ id: t, l: t, n: s.docs.filter(d => d.type === t).length })))
      .map(t => `<button type="button" class="chip" data-doc="${esc(t.id)}" aria-pressed="${ui.docType === t.id}">${esc(t.l)} ${t.n}</button>`).join('');
    const list = s.docs.filter(d => ui.docType === 'all' || d.type === ui.docType)
      .sort((a, b) => L.daysBetween(a.updatedAt, b.updatedAt) || (a.id < b.id ? -1 : 1));
    $('docBody').innerHTML = list.length ? list.map(d => {
      const ago = L.daysBetween(d.updatedAt, BASE_DATE);
      return `<tr><td><b>${esc(d.title)}</b>${L.isRecent(d, BASE_DATE) ? ' 🆕' : ''}</td><td>${d.module ? `<span class="tag">${esc(d.module)}</span>` : '공통'}</td>
        <td class="nowrap">${esc(d.type)}</td><td class="nowrap">${esc(d.version)}</td>
        <td class="nowrap">${esc(d.updatedAt)} <span class="muted">${ago === 0 ? '오늘' : ago > 0 ? ago + '일 전' : ''}</span></td>
        <td class="nowrap">${esc(member(d.author).name)}</td></tr>`;
    }).join('') : `<tr><td colspan="6" data-l="" class="empty">문서가 없습니다.</td></tr>`;
    $('dcSub').textContent = `${s.project.name} · 문서 ${s.docs.length}건 · 최근 7일 안에 수정 ${s.docs.filter(d => L.isRecent(d, BASE_DATE)).length}건 🆕 · 최신 수정순`;
  };

  const RENDER = { overview: renderOverview, modules: renderModules, schedule: renderSchedule, issues: renderIssues, docs: renderDocs };
  const refresh = () => { renderTop(); RENDER[view](); };

  /* ---------- 저장 · 실행 취소 ---------- */
  const persist = () => {
    if (!store.save(W, BASE, new Date().toISOString())) toast('⚠️ 브라우저 저장 공간을 쓸 수 없어 새로고침하면 변경이 사라집니다.');
  };
  /* mutate(): W를 바꾸는 함수. undoable이면 알림에 되돌리기 */
  const commit = (mutate, msg, undoable) => {
    const prev = { tasks: W.tasks, issues: W.issues };
    mutate();
    persist(); refresh();
    toast(msg, undoable ? () => { W.tasks = prev.tasks; W.issues = prev.issues; persist(); refresh(); toast('되돌렸습니다.'); } : null);
  };

  /* ---------- 알림 ---------- */
  let toastTimer = 0, toastUndo = null;
  const toast = (msg, undo) => {
    clearTimeout(toastTimer);
    toastUndo = undo || null;
    $('toastMsg').textContent = msg;
    $('toastBtn').hidden = !undo;
    $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; toastUndo = null; }, undo ? 5000 : 2500);
  };
  $('toastBtn').addEventListener('click', () => { const u = toastUndo; $('toast').hidden = true; toastUndo = null; if (u) u(); });

  /* ---------- 포커스 가두기 ---------- */
  const trap = (box, e) => {
    const f = [...box.querySelectorAll('button:not([disabled]),select,input,textarea,a[href]')].filter(x => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  /* ---------- 상세 패널 ---------- */
  let lastFocus = null, closeTimer = 0, drawerItem = null; // { kind, id|null }
  const openDrawer = html => {
    clearTimeout(closeTimer);
    if ($('drawer').hidden) lastFocus = document.activeElement;
    $('dBody').innerHTML = html;
    $('drawer').hidden = false; $('backdrop').hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => { $('drawer').classList.add('open'); $('backdrop').classList.add('open'); }));
  };
  const closeDrawer = () => {
    if ($('drawer').hidden) return;
    drawerItem = null;
    $('drawer').classList.remove('open'); $('backdrop').classList.remove('open');
    closeTimer = setTimeout(() => { $('drawer').hidden = true; $('backdrop').hidden = true; }, animOK() ? 220 : 0);
    if (lastFocus && document.body.contains(lastFocus)) lastFocus.focus();
  };
  const listOf = kind => (kind === 'task' ? W.tasks : W.issues);

  const viewHtml = (kind, it) => {
    const m = msOf(it.milestoneId), who = member(it.assignee), p = W.projects.find(x => x.id === it.projectId);
    let rows = `<dt>상태</dt><dd>${LABEL[kind][it.status]}</dd>`;
    if (kind === 'issue') rows += `<dt>심각도</dt><dd><span class="sev ${esc(it.severity)}">${LABEL.sev[it.severity]}</span></dd>`;
    rows += `<dt>담당자</dt><dd>${esc(who.name)} <span class="muted">${esc(who.role)}</span></dd><dt>마일스톤</dt><dd>${esc(msShort(m))} <span class="muted">${md(m.start)}~${md(m.end)}</span></dd>`;
    if (kind === 'task') {
      const onTime = it.status === 'done' ? (L.daysBetween(it.doneAt, it.due) >= 0 ? '⭕ 지킴' : '❌ 마감 후 완료') : (L.isOverdue(it, BASE_DATE) ? '❌ 마감 지남' : '— 진행 중');
      rows += `<dt>마감일</dt><dd>${esc(it.due)}</dd><dt>완료일</dt><dd>${esc(it.doneAt || '—')}</dd><dt>마감 준수</dt><dd>${onTime}</dd>`;
    } else {
      const t = it.taskId ? W.tasks.find(x => x.id === it.taskId) : null;
      rows += `<dt>연결 할 일</dt><dd>${t ? `<button type="button" class="link" data-open="task|${esc(t.id)}">${esc(t.title)} ➡️</button>` : '—'}</dd>
        <dt>등록일</dt><dd>${esc(it.createdAt)}</dd><dt>해결일</dt><dd>${esc(it.resolvedAt || '—')}</dd>`;
    }
    rows += `<dt>최근 수정</dt><dd>${esc(it.updatedAt || '—')}</dd><dt>상세 내용</dt><dd>${esc(it.detail || '—')}</dd>`;
    let extra = '';
    if (kind === 'task') {
      const li = W.issues.filter(i => i.taskId === it.id);
      if (li.length) extra = `<h3 style="font-size:16px;margin:8px 0">연결된 이슈 ${li.length}건</h3><div class="list">${li.map(i => `<div class="item"><span class="sev ${esc(i.severity)}">${LABEL.sev[i.severity]}</span><div><button type="button" class="ttl" data-open="issue|${esc(i.id)}">${esc(i.title)}</button><div class="meta"><span>${LABEL.issue[i.status]}</span></div></div></div>`).join('')}</div>`;
    }
    const note = !owner() ? '👁️ 보기 전용입니다. 데이터는 게시자가 업데이트합니다.' : p && p.status === 'done' ? '🔒 완료된 과제는 읽기 전용입니다.' : '';
    return `<p class="muted" style="margin:0">${esc(it.id)} · ${LABEL.kind[kind]} · ${esc(it.module)}</p><h2 id="dTitle">${esc(it.title)}</h2><dl>${rows}</dl>${extra}${note ? `<p class="note">${note}</p>` : ''}`;
  };

  const formHtml = (kind, isNew, id) => `<p class="muted" style="margin:0">${isNew ? '새 ' + LABEL.kind[kind] : esc(id) + ' · ' + LABEL.kind[kind]}</p>
    <h2 id="dTitle">${isNew ? LABEL.kind[kind] + ' 추가' : LABEL.kind[kind] + ' 편집'}</h2>
    <form class="form" id="editForm" novalidate>
      <label class="f full">제목 (필수)<input type="text" id="eTitle" maxlength="120" autocomplete="off"></label>
      <label class="f">항목<select id="eModule"></select></label>
      <label class="f">상태<select id="eStatus"></select></label>
      ${kind === 'issue' ? '<label class="f">심각도<select id="eSeverity"></select></label>' : ''}
      <label class="f">담당자<select id="eAssignee"></select></label>
      <label class="f">마일스톤<select id="eMilestone"></select></label>
      ${kind === 'task' ? '<label class="f">마감일<input type="date" id="eDue"></label>' : '<label class="f full">연결 할 일<select id="eTask"></select></label>'}
      <label class="f full">상세 내용<textarea id="eDetail" maxlength="4000"></textarea></label>
      <ul class="errs full" id="eErrs" hidden></ul>
      <div class="actions full"><button type="submit" class="btn primary" id="eSave">저장</button><button type="button" class="btn" id="eCancel">취소</button>
        <span class="sp"></span>${isNew ? '' : '<button type="button" class="btn danger" id="eDelete">삭제</button>'}</div>
    </form>`;

  const readForm = kind => {
    const v = { title: $('eTitle').value, module: $('eModule').value, status: $('eStatus').value, assignee: $('eAssignee').value, milestoneId: $('eMilestone').value, detail: $('eDetail').value };
    if (kind === 'task') v.due = $('eDue').value;
    else { v.severity = $('eSeverity').value; v.taskId = $('eTask').value || null; }
    return v;
  };

  /* 항목 열기. draft: claude.hot 복원용 입력값 */
  const openItem = (kind, id, draft) => {
    const s = S();
    const it = id ? listOf(kind).find(x => x.id === id) : null;
    if (id && !it) return;
    const itemProject = it ? W.projects.find(p => p.id === it.projectId) : proj();
    const canEditIt = L.canEdit(itemProject, owner());
    drawerItem = { kind, id: id || null };
    if (!canEditIt) { openDrawer(viewHtml(kind, it)); $('dClose').focus(); return; }

    const pid = itemProject.id, scoped = L.scope(W, pid);
    const cur = L.currentMilestone(scoped.milestones, BASE_DATE) || scoped.milestones[0];
    const mod = modOf(view === 'modules' ? ui.modTab : ui.f.module) || W.modules[0];
    const base = it || (kind === 'task'
      ? { projectId: pid, module: mod.id, title: '', status: 'todo', assignee: mod.lead, due: cur.end, milestoneId: cur.id, detail: '' }
      : { projectId: pid, module: mod.id, title: '', severity: 'medium', status: 'open', assignee: mod.lead, milestoneId: cur.id, taskId: null, detail: '' });
    const val = Object.assign({}, base, draft || {});
    openDrawer(formHtml(kind, !it, id));
    $('eModule').innerHTML = W.modules.map(m => opt(m.id, m.name)).join('');
    $('eStatus').innerHTML = (kind === 'task' ? L.TASK_STATUSES : L.ISSUE_STATUSES).map(k => opt(k, LABEL[kind][k])).join('');
    $('eAssignee').innerHTML = W.members.map(m => opt(m.id, `${m.name} (${m.role})`)).join('');
    $('eMilestone').innerHTML = scoped.milestones.map(m => opt(m.id, `${msShort(m)} (${md(m.start)}~${md(m.end)})`)).join('');
    if (kind === 'issue') {
      $('eSeverity').innerHTML = L.SEVERITIES.map(k => opt(k, LABEL.sev[k])).join('');
      $('eTask').innerHTML = opt('', '연결 안 함') + scoped.tasks.map(t => opt(t.id, `[${t.module}] ${t.title}`)).join('');
    }
    ['title', 'module', 'status', 'assignee', 'milestoneId', 'detail', 'due', 'severity'].forEach(k => {
      const el = $({ title: 'eTitle', module: 'eModule', status: 'eStatus', assignee: 'eAssignee', milestoneId: 'eMilestone', detail: 'eDetail', due: 'eDue', severity: 'eSeverity' }[k]);
      if (el && val[k] != null) el.value = val[k];
    });
    if (kind === 'issue') $('eTask').value = val.taskId || '';
    const syncSave = () => { $('eSave').disabled = !$('eTitle').value.trim(); };
    syncSave();
    $('eTitle').addEventListener('input', syncSave);
    $('eCancel').addEventListener('click', closeDrawer);
    $('editForm').addEventListener('submit', e => {
      e.preventDefault();
      const v = readForm(kind);
      const item = Object.assign({}, base, v, { projectId: pid });
      if (!it) {
        item.id = L.nextId(listOf(kind).filter(x => x.projectId === pid), `${pid}-${kind === 'task' ? 'T' : 'I'}`);
        if (kind === 'task') item.doneAt = null; else { item.createdAt = realToday(); item.resolvedAt = null; }
      }
      const errs = L.validateItem(kind, item, W);
      if (errs.length) { $('eErrs').innerHTML = errs.map(x => `<li>${esc(x)}</li>`).join(''); $('eErrs').hidden = false; return; }
      const key = kind === 'task' ? 'tasks' : 'issues';
      closeDrawer();
      commit(() => {
        W[key] = it ? L.applyChange(W[key], { op: 'update', id: it.id, patch: v }, kind, realToday())
          : L.applyChange(W[key], { op: 'add', item }, kind, realToday());
      }, it ? '저장했습니다.' : `${LABEL.kind[kind]}를 추가했습니다.`, true);
    });
    if (it) $('eDelete').addEventListener('click', () => confirmDelete(kind, it));
    $('eTitle').focus();
  };

  const confirmDelete = (kind, it) => {
    openModal(`<h2 id="mTitle">${LABEL.kind[kind]} 삭제</h2><p>"${esc(it.title)}"을(를) 삭제할까요?${kind === 'task' && W.issues.some(i => i.taskId === it.id) ? ' 연결된 이슈의 연결은 해제됩니다.' : ''}</p>
      <div class="actions"><button type="button" class="btn danger" id="mOk">삭제</button><button type="button" class="btn" id="mClose">취소</button></div>`);
    $('mOk').addEventListener('click', () => {
      closeModal(); closeDrawer();
      commit(() => {
        if (kind === 'task') {
          W.tasks = L.applyChange(W.tasks, { op: 'delete', id: it.id }, 'task', realToday());
          W.issues.filter(i => i.taskId === it.id).forEach(i => { W.issues = L.applyChange(W.issues, { op: 'update', id: i.id, patch: { taskId: null } }, 'issue', realToday()); });
        } else W.issues = L.applyChange(W.issues, { op: 'delete', id: it.id }, 'issue', realToday());
      }, '삭제했습니다.', true);
    });
  };

  /* ---------- 대화상자 ---------- */
  let modalFocus = null;
  const openModal = html => {
    modalFocus = document.activeElement;
    $('mBox').innerHTML = html;
    $('modal').hidden = false;
    const c = $('mClose'); if (c) c.addEventListener('click', closeModal);
    const f = $('mBox').querySelector('textarea,button'); if (f) f.focus();
  };
  const closeModal = () => {
    if ($('modal').hidden) return;
    $('modal').hidden = true; $('mBox').innerHTML = '';
    if (modalFocus && document.body.contains(modalFocus)) modalFocus.focus();
  };
  $('modal').addEventListener('click', e => { if (e.target === $('modal')) closeModal(); });

  $('btnExport').addEventListener('click', () => {
    openModal(`<h2 id="mTitle">데이터 내보내기</h2>
      <p>아래 내용을 복사해 Claude에게 붙여넣고 <b>"data.js에 반영해서 새 버전으로 업데이트해줘"</b>라고 요청하세요. 반영되면 팀원에게도 보입니다.</p>
      <textarea id="mText" readonly aria-label="내보낸 데이터"></textarea><p class="muted" id="mMsg" aria-live="polite"></p>
      <div class="actions"><button type="button" class="btn primary" id="mCopy">복사</button><button type="button" class="btn" id="mClose">닫기</button></div>`);
    $('mText').value = store.exportJSON(W, BASE, new Date().toISOString());
    $('mCopy').addEventListener('click', () => {
      const done = () => { $('mMsg').textContent = '✅ 복사했습니다.'; };
      const fail = () => { $('mText').focus(); $('mText').select(); $('mMsg').textContent = '자동 복사가 막혀 있습니다. 선택된 내용을 Ctrl+C(⌘C)로 복사하세요.'; };
      try { navigator.clipboard.writeText($('mText').value).then(done, fail); } catch (e) { fail(); }
    });
  });
  $('btnImport').addEventListener('click', () => {
    openModal(`<h2 id="mTitle">데이터 가져오기</h2><p>이 대시보드에서 내보낸 JSON을 붙여넣으세요. 지금 브라우저의 로컬 변경을 대신합니다. 완료 과제 항목은 무시합니다.</p>
      <textarea id="mText" aria-label="가져올 데이터"></textarea><ul class="errs" id="mErrs" hidden></ul>
      <div class="actions"><button type="button" class="btn primary" id="mOk">적용</button><button type="button" class="btn" id="mClose">닫기</button></div>`);
    $('mOk').addEventListener('click', () => {
      const r = store.importJSON($('mText').value, BASE);
      if (!r.ok) {
        $('mErrs').innerHTML = r.errors.slice(0, 8).map(x => `<li>${esc(x)}</li>`).join('') + (r.errors.length > 8 ? `<li>외 ${r.errors.length - 8}건</li>` : '');
        $('mErrs').hidden = false; return;
      }
      closeModal();
      commit(() => { W = r.data; }, `가져왔습니다.${r.ignored ? ` (완료 과제 항목 ${r.ignored}건 무시)` : ''}`, false);
    });
  });
  $('btnReset').addEventListener('click', () => {
    openModal(`<h2 id="mTitle">로컬 변경 초기화</h2><p>이 브라우저에 저장된 변경을 모두 버리고 게시된 데이터로 되돌립니다. 필요하면 먼저 내보내기 하세요.</p>
      <div class="actions"><button type="button" class="btn danger" id="mOk">초기화</button><button type="button" class="btn" id="mClose">취소</button></div>`);
    $('mOk').addEventListener('click', () => {
      closeModal(); closeDrawer();
      store.reset(); W = store.load(BASE).data; stale = false;
      refresh(); toast('게시된 데이터로 되돌렸습니다.');
    });
  });

  /* ---------- 라우팅 ---------- */
  const show = v => {
    view = v;
    VIEWS.forEach(n => {
      const sec = $('v-' + n), on = n === v;
      sec.classList.toggle('on', on);
      if (on && animOK()) { sec.classList.add('enter'); setTimeout(() => sec.classList.remove('enter'), 200); }
    });
    document.querySelectorAll('.rail a').forEach(a => { if (a.dataset.view === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const flashing = v === 'schedule' && pendingFlash;
    refresh();
    if (!flashing) window.scrollTo(0, 0);
  };
  const route = () => { closeDrawer(); closeModal(); const h = location.hash.slice(1); show(VIEWS.includes(h) ? h : 'overview'); };
  const go = v => { if (location.hash === '#' + v) route(); else location.hash = v; };
  const saveUi = () => pref.set('state', { project: ui.project, modTab: ui.modTab, kb: ui.kb, f: ui.f, sort: ui.sort, docType: ui.docType });
  const setProject = id => { if (!W.projects.some(p => p.id === id)) return; ui.project = id; saveUi(); closeDrawer(); refresh(); };

  /* ---------- 다크모드 ---------- */
  const viewerTheme = document.documentElement.getAttribute('data-theme');
  const THEMES = ['light', 'dark', 'system'], THEME_TX = { light: '라이트', dark: '다크', system: '시스템' };
  const svgI = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const THEME_IC = {
    light: svgI('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    dark: svgI('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
    system: svgI('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>')
  };
  let theme = pref.get('theme', 'system');
  if (!THEMES.includes(theme)) theme = 'system';
  const applyTheme = () => {
    const r = document.documentElement;
    if (theme !== 'system') r.setAttribute('data-theme', theme);
    else if (viewerTheme) r.setAttribute('data-theme', viewerTheme);
    else r.removeAttribute('data-theme');
    $('themeIc').innerHTML = THEME_IC[theme]; $('themeTx').textContent = THEME_TX[theme];
    $('themeBtn').setAttribute('aria-label', `테마: ${THEME_TX[theme]} (눌러서 전환)`);
  };

  /* ---------- 이벤트 ---------- */
  $('themeBtn').addEventListener('click', () => { theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]; pref.set('theme', theme); applyTheme(); });
  $('projects').addEventListener('click', e => { const b = e.target.closest('[data-project]'); if (b) setProject(b.dataset.project); });
  $('modTabs').addEventListener('click', e => { const b = e.target.closest('[data-mod]'); if (b) { ui.modTab = b.dataset.mod; saveUi(); renderModules(); } });
  $('kbModules').addEventListener('click', e => { const b = e.target.closest('[data-kbmod]'); if (b) { ui.kb.module = b.dataset.kbmod; saveUi(); renderSchedule(); } });
  $('kbMilestone').addEventListener('change', e => { ui.kb.milestoneId = e.target.value; saveUi(); renderSchedule(); });
  $('isFilters').addEventListener('submit', e => e.preventDefault());
  $('isFilters').addEventListener('input', e => { const k = FIELDS[e.target.id]; if (!k) return; ui.f[k] = e.target.value; saveUi(); renderIssues(); });
  $('isFilters').addEventListener('reset', e => { e.preventDefault(); ui.f = Object.assign({}, NO_FILTER); saveUi(); renderIssues(); });
  $('isHead').addEventListener('click', e => {
    const b = e.target.closest('[data-sort]'); if (!b) return;
    const k = b.dataset.sort;
    ui.sort = ui.sort.key === k ? { key: k, dir: ui.sort.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: 'asc' };
    saveUi(); renderIssues();
  });
  $('isBody').addEventListener('change', e => {
    const sel = e.target.closest('[data-istatus]'); if (!sel || !editable()) return;
    const id = sel.dataset.istatus, st = sel.value;
    commit(() => { W.issues = L.applyChange(W.issues, { op: 'update', id, patch: { status: st } }, 'issue', realToday()); }, `${id} → ${LABEL.issue[st]}`, true);
  });
  $('docTabs').addEventListener('click', e => { const b = e.target.closest('[data-doc]'); if (b) { ui.docType = b.dataset.doc; saveUi(); renderDocs(); } });
  $('addTask').addEventListener('click', () => { if (editable()) openItem('task', null); });
  $('addIssue').addEventListener('click', () => { if (editable()) openItem('issue', null); });
  $('modIssuesAll').addEventListener('click', () => { ui.f = Object.assign({}, NO_FILTER, { module: ui.modTab }); saveUi(); go('issues'); });
  document.addEventListener('click', e => {
    const t = e.target;
    const op = t.closest('[data-open]');
    if (op) { const [k, id] = op.dataset.open.split('|'); openItem(k, id); return; }
    const st = t.closest('[data-set]');
    if (st) {
      const [, id, status] = st.dataset.set.split('|');
      const it = W.tasks.find(x => x.id === id);
      if (!it || it.status === status || !L.canEdit(W.projects.find(p => p.id === it.projectId), owner())) return;
      commit(() => { W.tasks = L.applyChange(W.tasks, { op: 'update', id, patch: { status } }, 'task', realToday()); }, `"${it.title}" → ${LABEL.task[status]}`, true);
      return;
    }
    const gm = t.closest('[data-gomod]');
    if (gm) { ui.modTab = gm.dataset.gomod; saveUi(); go('modules'); return; }
    const cell = t.closest('[data-cell]');
    if (cell) { const [p, m] = cell.dataset.cell.split('|'); ui.project = p; ui.modTab = m; saveUi(); go('modules'); return; }
    const ms = t.closest('[data-goms]');
    if (ms) { ui.kb.milestoneId = ms.dataset.goms; saveUi(); pendingFlash = ms.dataset.goms; go('schedule'); }
  });
  $('dClose').addEventListener('click', closeDrawer);
  $('backdrop').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', e => {
    if (!$('modal').hidden) { if (e.key === 'Escape') closeModal(); else if (e.key === 'Tab') trap($('mBox'), e); return; }
    if ($('drawer').hidden) return;
    if (e.key === 'Escape') closeDrawer();
    else if (e.key === 'Tab') trap($('drawer'), e);
  });
  window.addEventListener('hashchange', route);

  /* 개발용 편집 모드: Artifact 밖(file://)에서만 */
  if (location.protocol === 'file:') {
    $('devWrap').hidden = false;
    dev = !!pref.get('dev', false);
    $('devToggle').checked = dev;
    $('devToggle').addEventListener('change', e => { dev = e.target.checked; pref.set('dev', dev); closeDrawer(); refresh(); });
  }

  /* ---------- 시작 ---------- */
  const start = saved => {
    saved = saved || {};
    const st = Object.assign({}, pref.get('state', {}), saved.ui || {});
    if (W.projects.some(p => p.id === st.project)) ui.project = st.project;
    if (modOf(st.modTab)) ui.modTab = st.modTab;
    if (st.kb && typeof st.kb === 'object') ui.kb = { module: modOf(st.kb.module) ? st.kb.module : 'all', milestoneId: typeof st.kb.milestoneId === 'string' ? st.kb.milestoneId : 'all' };
    if (st.f && typeof st.f === 'object') { ui.f = Object.assign({}, NO_FILTER); for (const k in NO_FILTER) if (typeof st.f[k] === 'string') ui.f[k] = st.f[k]; }
    if (st.sort && COLS.some(c => c.k === st.sort.key) && (st.sort.dir === 'asc' || st.sort.dir === 'desc')) ui.sort = st.sort;
    if (typeof st.docType === 'string') ui.docType = st.docType;

    const errs = L.validateData(W);
    if (errs.length) console.warn('데이터 정합성 오류', errs);
    $('baseDate').textContent = BASE_DATE;
    applyTheme();
    route();
    if (saved.draft && saved.draft.kind) setTimeout(() => openItem(saved.draft.kind, saved.draft.id, saved.draft.values), 0);

    /* 게시자 확인: 응답 전까지 보기 전용 */
    const c = window.claude;
    if (c && typeof c.use === 'function') {
      c.use('user').then(u => (u && typeof u.isOwner === 'function' ? u.isOwner() : false)).then(v => {
        isOwner = v === true;
        if (isOwner) { closeDrawer(); refresh(); }
      }).catch(() => { /* 확인 불가 → 보기 전용 유지 */ });
    }
  };

  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({
    ui: { project: ui.project, modTab: ui.modTab, kb: ui.kb, f: ui.f, sort: ui.sort, docType: ui.docType },
    draft: drawerItem && $('editForm') ? { kind: drawerItem.kind, id: drawerItem.id, values: readForm(drawerItem.kind) } : null
  }));
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data ? hot.data : {});
}
