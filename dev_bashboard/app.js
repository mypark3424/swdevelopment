/* 화면 렌더링 · 라우팅 · 모션 · 다크모드. 데이터는 읽기만 함 (보기 전용). */
{
  const D = window.DATA, L = window.Logic;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TODAY = D.project.updatedAt; // 데이터 기준일: 게시자가 데이터를 갱신한 날
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const animOK = () => !reduce.matches;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('devdash.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('devdash.' + k, JSON.stringify(v)); } catch (e) { /* 저장 불가 환경 */ } }
  };
  const member = id => D.members.find(m => m.id === id) || { name: '—', role: '' };
  const msOf = id => D.milestones.find(m => m.id === id) || { id: id, title: '—' };
  const shortTitle = t => t.split(' (')[0];
  const md = s => { const d = L.parseLocalDate(s); return d ? (d.getMonth() + 1) + '/' + d.getDate() : '—'; };

  const LABEL = {
    sev: { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' },
    issue: { open: '열림', 'in-progress': '🔄 진행 중', resolved: '✅ 해결', closed: '✅ 종료' },
    task: { todo: '할 일', doing: '🔄 진행 중', review: '리뷰', done: '✅ 완료' },
    ms: { done: '✅ 완료', active: '🔄 진행 중', planned: '예정', delayed: '⚠️ 지연' }
  };
  const SEV_COLOR = { critical: 'var(--critical)', high: 'var(--warn)', medium: 'var(--brand)', low: 'var(--muted)' };
  const VIEWS = ['overview', 'schedule', 'issues', 'docs'];
  const NO_FILTER = { severity: 'all', status: 'all', assignee: 'all', milestoneId: 'all', q: '' };

  const state = {
    issues: Object.assign({}, NO_FILTER),
    sort: { key: 'severity', dir: 'asc' },
    kbMs: (L.currentMilestone(D.milestones, TODAY) || { id: 'all' }).id,
    docType: 'all'
  };
  const seen = new Set();
  let pendingFlash = null;
  let trendDone = false;

  /* ---------- 모션 도우미 ---------- */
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
  const reveal = sec => requestAnimationFrame(() => requestAnimationFrame(() => sec.classList.remove('pre')));

  /* ---------- 개요 ---------- */
  const prev = D.snapshots[D.snapshots.length - 1];
  const prog = L.progress(D.tasks);
  const openN = L.openIssueCount(D.issues);
  const sevOpen = L.countBySeverity(D.issues, true);
  const done7 = L.doneWithin(D.tasks, TODAY, 7);
  const next = L.nextMilestone(D.milestones, TODAY);
  const cur = L.currentMilestone(D.milestones, TODAY);

  const deltaText = (d, unit) => d.diff === 0
    ? '➖ 지난주와 같음'
    : `${d.emoji} ${Math.abs(d.diff)}${unit} 지난주 대비`;

  const renderOverview = () => {
    const after = next ? D.milestones[D.milestones.indexOf(next.milestone) + 1] : null;
    const kpis = [
      { l: '전체 진행률', v: prog, u: '%', d: L.delta(prog, prev.progress, true), du: '%p', hero: true },
      { l: '열린 이슈', v: openN, u: '건', d: L.delta(openN, prev.openIssues, false), du: '건' },
      { l: 'Critical 이슈', v: sevOpen.critical, u: '건', d: L.delta(sevOpen.critical, prev.critical, false), du: '건' },
      next
        ? { l: `${next.milestone.id} 마감까지`, pre: 'D-', v: next.daysLeft, u: '', text: after ? `➡️ 다음: ${shortTitle(after.title)}` : '➡️ 마지막 마일스톤' }
        : { l: '남은 마일스톤', v: 0, u: '개', text: '✅ 모두 완료' },
      { l: '이번 주 완료 작업', v: done7, u: '개', d: L.delta(done7, prev.doneTasks, true), du: '개' }
    ];
    $('kpis').innerHTML = kpis.map(k => `
      <div class="kpi${k.hero ? ' hero' : ''}">
        <span class="l">${esc(k.l)}</span>
        <span class="v">${k.pre || ''}<span data-n="${k.v}">${k.v}</span><small>${k.u}</small></span>
        <span class="d ${k.d ? k.d.tone : 'neutral'}${animOK() ? ' fade' : ''}">${esc(k.d ? deltaText(k.d, k.du) : k.text)}</span>
      </div>`).join('');

    const mp = cur ? L.milestoneProgress(cur.id, D.tasks) : prog;
    $('h-overview').textContent = cur
      ? `${shortTitle(cur.title)} ${mp}% — ${sevOpen.critical ? `Critical 이슈 ${sevOpen.critical}건 해결 필요` : 'Critical 이슈 없음 ✅'}`
      : `전체 진행률 ${prog}%`;
    $('ovSub').textContent = `${D.project.name} · ${D.project.startDate} ~ ${D.project.endDate} · 전체 진행률 ${prog}%`;

    $('msBars').innerHTML = D.milestones.map((m, i) => {
      const p = L.milestoneProgress(m.id, D.tasks);
      const em = { done: '✅ ', active: '🔄 ', delayed: '⚠️ ' }[m.status] || '';
      return `<div class="brow"><span class="t">${em}${esc(m.id + ' ' + shortTitle(m.title))}</span><span class="n">${p}%</span>
        <div class="track"><i class="${m.status === 'done' ? 'ok' : ''}" style="--w:${p}%;transition-delay:${i * 60}ms"></i></div></div>`;
    }).join('');

    const maxSev = Math.max(1, ...L.SEVERITIES.map(s => sevOpen[s]));
    $('sevBars').innerHTML = L.SEVERITIES.map((s, i) =>
      `<div class="brow"><span class="t"><span class="sev ${s}">${LABEL.sev[s]}</span></span><span class="n">${sevOpen[s]}건</span>
        <div class="track"><i style="--w:${(sevOpen[s] / maxSev) * 100}%;background:${SEV_COLOR[s]};transition-delay:${i * 60}ms"></i></div></div>`
    ).join('');

    const td = L.delta(openN, prev.openIssues, false);
    $('trendTitle').textContent = td.diff === 0
      ? '열린 이슈가 지난주와 같습니다 ➖'
      : `열린 이슈가 지난주보다 ${Math.abs(td.diff)}건 ${td.diff > 0 ? '늘었습니다' : '줄었습니다'} ${td.emoji}`;
  };

  const trendPts = D.snapshots.map(s => ({ x: md(s.week), y: s.openIssues })).concat([{ x: '이번 주', y: openN }]);
  const drawTrend = () => {
    const svg = $('trend'), W = svg.clientWidth, H = 220;
    if (!W) return;
    const pad = { l: 34, r: 28, t: 26, b: 30 };
    const max = Math.max(5, Math.ceil(Math.max(...trendPts.map(p => p.y)) / 5) * 5);
    const n = trendPts.length - 1;
    const x = i => pad.l + (W - pad.l - pad.r) * i / n;
    const y = v => pad.t + (H - pad.t - pad.b) * (1 - v / max);
    const every = W < 480 ? 2 : 1;
    let g = '';
    for (let v = 0; v <= max; v += 5) g += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    trendPts.forEach((p, i) => { if (i % every === 0 || i === n) g += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(p.x)}</text>`; });
    const line = trendPts.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.y)}`).join('');
    const area = `${line}L${x(n)},${y(0)}L${x(0)},${y(0)}Z`;
    const last = trendPts[n];
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `${g}<path class="ar" d="${area}"/><path class="ln" d="${line}"/>
      <g class="end"><circle class="dot" cx="${x(n)}" cy="${y(last.y)}" r="6"/><text class="val" x="${x(n)}" y="${y(last.y) - 12}" text-anchor="end">${last.y}건</text></g>`;
    if (!trendDone && animOK()) {
      const ln = svg.querySelector('.ln'), len = ln.getTotalLength();
      const fades = svg.querySelectorAll('.ar,.end');
      ln.style.strokeDasharray = len; ln.style.strokeDashoffset = len;
      fades.forEach(f => { f.style.opacity = 0; });
      ln.getBoundingClientRect();
      ln.style.transition = 'stroke-dashoffset .8s ease-out'; ln.style.strokeDashoffset = 0;
      fades.forEach(f => { f.style.transition = 'opacity .3s .7s'; f.style.opacity = ''; });
    }
    trendDone = true;
  };
  const trendRO = new ResizeObserver(drawTrend);
  trendRO.observe($('trend'));

  /* ---------- 일정 ---------- */
  const renderTimeline = () => {
    const S = D.project.startDate, E = D.project.endDate;
    const ticks = L.monthTicks(S, E);
    const tickHtml = ticks.map(t => `<span class="tick" style="left:${t.pos}%"></span>`).join('');
    const labels = D.milestones.map(m => {
      const p = L.milestoneProgress(m.id, D.tasks);
      return `<div data-ms="${esc(m.id)}"><b>${esc(m.id + ' ' + shortTitle(m.title))}</b><span class="muted">${LABEL.ms[m.status]} · ${p}% · ${md(m.start)}~${md(m.end)}</span></div>`;
    }).join('');
    const rows = D.milestones.map((m, i) => {
      const b = L.timelineBar(m, S, E), p = L.milestoneProgress(m.id, D.tasks);
      return `<div class="tl-row" data-ms="${esc(m.id)}">${tickHtml}
        <span class="ml">${esc(m.id + ' ' + shortTitle(m.title))} · ${LABEL.ms[m.status]} · ${p}%</span>
        <div class="tbar ${esc(m.status)}" style="left:${b.left}%;width:${b.width}%;transition-delay:${i * 60}ms" title="${esc(m.title)} ${m.start} ~ ${m.end}"><i style="width:${p}%"></i></div></div>`;
    }).join('');
    $('timeline').innerHTML = `<div class="tl-labels"><div></div>${labels}</div>
      <div class="tl-tracks"><div class="tl-months">${ticks.map(t => `<span style="left:${t.pos}%">${t.label}</span>`).join('')}</div>${rows}
      <div class="today" style="left:${L.timelinePos(TODAY, S, E)}%"><span>기준일</span></div></div>`;
    $('scSub').textContent = next
      ? `지금은 ${cur ? cur.id + ' ' + shortTitle(cur.title) : '마일스톤 사이'} 단계 · ${next.milestone.id} 마감 D-${next.daysLeft} · 마감 지난 작업 ${D.tasks.filter(t => L.isOverdue(t, TODAY)).length}개`
      : '모든 마일스톤이 완료되었습니다 ✅';
  };

  const renderKanban = () => {
    const chips = [{ id: 'all', l: '전체' }].concat(D.milestones.map(m => ({ id: m.id, l: m.id })));
    $('kbFilter').innerHTML = chips.map(c => `<button type="button" class="chip" data-kb="${esc(c.id)}" aria-pressed="${state.kbMs === c.id}"${c.id !== 'all' ? ` title="${esc(msOf(c.id).title)}"` : ''}>${esc(c.l)}</button>`).join('');
    const g = L.groupTasksByStatus(D.tasks, state.kbMs);
    $('kanban').innerHTML = L.TASK_STATUSES.map(s => {
      const list = g[s].slice().sort((a, b) => L.daysBetween(b.due, a.due));
      return `<div class="col"><h3>${LABEL.task[s]}<span>${list.length}</span></h3>${list.length ? list.map(t => {
        const od = L.isOverdue(t, TODAY);
        return `<button type="button" class="tcard" data-task="${esc(t.id)}"><b>${esc(t.title)}</b><span class="meta">
          <span>${esc(member(t.assignee).name)}</span><span>마감 ${md(t.due)}</span>${state.kbMs === 'all' ? `<span>${esc(t.milestoneId)}</span>` : ''}${od ? '<span class="od">⚠️ 마감 지남</span>' : ''}</span></button>`;
      }).join('') : '<p class="empty">작업 없음</p>'}</div>`;
    }).join('');
  };

  /* ---------- 상세 패널 (읽기 전용) ---------- */
  let lastFocus = null, closeTimer = 0;
  const openDrawer = html => {
    clearTimeout(closeTimer);
    lastFocus = document.activeElement;
    $('dBody').innerHTML = html;
    $('drawer').hidden = false; $('backdrop').hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => { $('drawer').classList.add('open'); $('backdrop').classList.add('open'); }));
    $('dClose').focus();
  };
  const closeDrawer = () => {
    if ($('drawer').hidden) return;
    $('drawer').classList.remove('open'); $('backdrop').classList.remove('open');
    closeTimer = setTimeout(() => { $('drawer').hidden = true; $('backdrop').hidden = true; }, animOK() ? 220 : 0);
    if (lastFocus && document.body.contains(lastFocus)) lastFocus.focus();
  };
  const taskDetail = t => {
    const m = msOf(t.milestoneId), who = member(t.assignee);
    const onTime = t.status === 'done'
      ? (L.daysBetween(t.doneAt, t.due) >= 0 ? '⭕ 지킴' : '❌ 마감 후 완료')
      : (L.isOverdue(t, TODAY) ? '❌ 마감 지남' : '— 진행 중');
    const openInMs = D.issues.filter(i => i.milestoneId === m.id && L.isOpenIssue(i)).length;
    return `<p class="muted" style="margin:0">${esc(t.id)} · ${LABEL.task[t.status]}</p>
      <h2 id="dTitle">${esc(t.title)}</h2>
      <dl><dt>담당자</dt><dd>${esc(who.name)} <span class="muted">${esc(who.role)}</span></dd>
      <dt>마일스톤</dt><dd>${esc(m.id + ' ' + m.title)}</dd>
      <dt>마감일</dt><dd>${esc(t.due)}</dd>
      <dt>완료일</dt><dd>${esc(t.doneAt || '—')}</dd>
      <dt>마감 준수</dt><dd>${onTime}</dd></dl>
      <p>${esc(m.id)}의 열린 이슈 ${openInMs}건 <button type="button" class="link" data-goissues="${esc(m.id)}">이슈 보기 ➡️</button></p>
      <p class="note">👁️ 보기 전용입니다. 작업 상태는 게시자가 데이터를 업데이트하면 바뀝니다.</p>`;
  };

  /* ---------- 이슈 ---------- */
  const COLS = [
    { k: 'id', l: 'ID' }, { k: 'title', l: '제목' }, { k: 'severity', l: '심각도' }, { k: 'status', l: '상태' },
    { k: 'assignee', l: '담당자' }, { k: 'milestoneId', l: '마일스톤' }, { k: 'createdAt', l: '등록일' }
  ];
  const opt = (v, l) => `<option value="${esc(v)}">${esc(l)}</option>`;
  const initIssueForm = () => {
    $('fSeverity').innerHTML = opt('all', '전체') + L.SEVERITIES.map(s => opt(s, LABEL.sev[s])).join('');
    $('fStatus').innerHTML = opt('all', '전체') + L.ISSUE_STATUSES.map(s => opt(s, LABEL.issue[s])).join('');
    $('fAssignee').innerHTML = opt('all', '전체') + D.members.map(m => opt(m.id, `${m.name} (${m.role})`)).join('');
    $('fMilestone').innerHTML = opt('all', '전체') + D.milestones.map(m => opt(m.id, `${m.id} ${shortTitle(m.title)}`)).join('');
    $('isTotal').textContent = D.issues.length;
    $('isSub').textContent = `열린 이슈 ${openN}건 · Critical ${sevOpen.critical}건 · 마일스톤을 누르면 일정으로 이동합니다 ➡️`;
  };
  const FIELDS = { fSeverity: 'severity', fStatus: 'status', fAssignee: 'assignee', fMilestone: 'milestoneId', fQ: 'q' };
  const syncForm = () => { for (const id in FIELDS) $(id).value = state.issues[FIELDS[id]]; };
  let shownCount = null;
  const renderIssues = () => {
    $('isHead').innerHTML = COLS.map(c => {
      const on = state.sort.key === c.k;
      return `<th${on ? ` aria-sort="${state.sort.dir === 'asc' ? 'ascending' : 'descending'}"` : ''}><button type="button" data-sort="${c.k}">${c.l}${on ? (state.sort.dir === 'asc' ? ' 🔼' : ' 🔽') : ''}</button></th>`;
    }).join('');
    const rows = L.sortIssues(L.filterIssues(D.issues, state.issues), state.sort.key, state.sort.dir);
    $('isBody').innerHTML = rows.length ? rows.map(i => {
      const m = msOf(i.milestoneId);
      return `<tr><td class="nowrap">${esc(i.id)}</td><td>${esc(i.title)}</td>
        <td><span class="sev ${esc(i.severity)}">${LABEL.sev[i.severity]}</span></td>
        <td class="nowrap">${LABEL.issue[i.status]}</td><td class="nowrap">${esc(member(i.assignee).name)}</td>
        <td><button type="button" class="link" data-goms="${esc(m.id)}" title="${esc(m.title)} 일정 보기">${esc(m.id + ' ' + shortTitle(m.title))} ➡️</button></td>
        <td class="nowrap">${esc(i.createdAt)}</td></tr>`;
    }).join('') : `<tr><td colspan="${COLS.length}" data-l="" class="empty">조건에 맞는 이슈가 없습니다. 필터를 초기화해 보세요.</td></tr>`;
    countUp($('isCount'), rows.length, shownCount == null ? rows.length : shownCount, 300);
    shownCount = rows.length;
  };

  /* ---------- 문서 ---------- */
  const DOC_TYPES = ['기획안', 'PRD', '설계서', '회의록'];
  const renderDocs = () => {
    const tabs = [{ id: 'all', l: '전체', n: D.docs.length }].concat(DOC_TYPES.map(t => ({ id: t, l: t, n: D.docs.filter(d => d.type === t).length })));
    $('docTabs').innerHTML = tabs.map(t => `<button type="button" class="chip" data-doc="${esc(t.id)}" aria-pressed="${state.docType === t.id}">${esc(t.l)} ${t.n}</button>`).join('');
    const list = D.docs.filter(d => state.docType === 'all' || d.type === state.docType)
      .sort((a, b) => L.daysBetween(a.updatedAt, b.updatedAt) || (a.id < b.id ? -1 : 1));
    $('docBody').innerHTML = list.map(d => {
      const ago = L.daysBetween(d.updatedAt, TODAY), m = msOf(d.milestoneId);
      return `<tr><td><b>${esc(d.title)}</b>${L.isRecent(d, TODAY) ? ' 🆕' : ''}</td><td class="nowrap">${esc(d.type)}</td>
        <td class="nowrap">${esc(d.version)}</td>
        <td class="nowrap">${esc(d.updatedAt)} <span class="muted">${ago === 0 ? '오늘' : ago > 0 ? ago + '일 전' : ''}</span></td>
        <td class="nowrap">${esc(member(d.author).name)}</td>
        <td><button type="button" class="link" data-goms="${esc(m.id)}" title="${esc(m.title)} 일정 보기">${esc(m.id)} ➡️</button></td></tr>`;
    }).join('');
    $('dcSub').textContent = `문서 ${D.docs.length}건 · 최근 7일 안에 수정 ${D.docs.filter(d => L.isRecent(d, TODAY)).length}건 🆕 · 최신 수정순`;
  };

  /* ---------- 라우팅 ---------- */
  const firstShow = {
    overview: sec => {
      sec.querySelectorAll('[data-n]').forEach(el => countUp(el, +el.dataset.n, 0, 700));
      setTimeout(() => sec.querySelectorAll('.kpi .d').forEach(d => d.classList.remove('fade')), animOK() ? 700 : 0);
      reveal(sec);
    },
    schedule: sec => reveal(sec)
  };
  const show = v => {
    VIEWS.forEach(n => {
      const sec = $('v-' + n), on = n === v;
      sec.classList.toggle('on', on);
      if (on && animOK()) { sec.classList.add('enter'); setTimeout(() => sec.classList.remove('enter'), 200); }
    });
    document.querySelectorAll('.rail a').forEach(a => {
      if (a.dataset.view === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (!seen.has(v)) { seen.add(v); if (firstShow[v]) firstShow[v]($('v-' + v)); }
    if (v === 'schedule' && pendingFlash) {
      const id = pendingFlash; pendingFlash = null;
      const els = document.querySelectorAll(`#timeline [data-ms="${CSS.escape(id)}"]`);
      els.forEach(el => { el.classList.remove('flash'); el.getBoundingClientRect(); el.classList.add('flash'); });
      if (els[0]) els[0].scrollIntoView({ block: 'center', behavior: animOK() ? 'smooth' : 'auto' });
    } else {
      window.scrollTo(0, 0);
    }
  };
  const route = () => {
    const h = location.hash.slice(1);
    closeDrawer();
    show(VIEWS.includes(h) ? h : 'overview');
  };
  const go = v => { if (location.hash === '#' + v) route(); else location.hash = v; };
  const goMilestone = id => {
    state.kbMs = id; store.set('kbMs', id); renderKanban();
    pendingFlash = id; go('schedule');
  };
  const goIssues = id => {
    state.issues = Object.assign({}, NO_FILTER, { milestoneId: id });
    store.set('issues', state.issues); syncForm(); renderIssues(); go('issues');
  };

  /* ---------- 다크모드 ---------- */
  const viewerTheme = document.documentElement.getAttribute('data-theme');
  const THEMES = ['light', 'dark', 'system'];
  const THEME_TX = { light: '라이트', dark: '다크', system: '시스템' };
  const svgI = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const THEME_IC = {
    light: svgI('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    dark: svgI('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
    system: svgI('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>')
  };
  let theme = store.get('theme', 'system');
  if (!THEMES.includes(theme)) theme = 'system';
  const applyTheme = () => {
    const r = document.documentElement;
    if (theme !== 'system') r.setAttribute('data-theme', theme);
    else if (viewerTheme) r.setAttribute('data-theme', viewerTheme);
    else r.removeAttribute('data-theme');
    $('themeIc').innerHTML = THEME_IC[theme];
    $('themeTx').textContent = THEME_TX[theme];
    $('themeBtn').setAttribute('aria-label', `테마: ${THEME_TX[theme]} (눌러서 전환)`);
  };

  /* ---------- 이벤트 ---------- */
  $('themeBtn').addEventListener('click', () => {
    theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
    store.set('theme', theme); applyTheme();
  });
  $('kbFilter').addEventListener('click', e => {
    const b = e.target.closest('[data-kb]'); if (!b) return;
    state.kbMs = b.dataset.kb; store.set('kbMs', state.kbMs); renderKanban();
  });
  $('kanban').addEventListener('click', e => {
    const b = e.target.closest('[data-task]'); if (!b) return;
    const t = D.tasks.find(x => x.id === b.dataset.task); if (t) openDrawer(taskDetail(t));
  });
  $('isFilters').addEventListener('submit', e => e.preventDefault());
  $('isFilters').addEventListener('input', e => {
    const k = FIELDS[e.target.id]; if (!k) return;
    state.issues[k] = e.target.value; store.set('issues', state.issues); renderIssues();
  });
  $('isFilters').addEventListener('reset', e => {
    e.preventDefault();
    state.issues = Object.assign({}, NO_FILTER); store.set('issues', state.issues); syncForm(); renderIssues();
  });
  $('isHead').addEventListener('click', e => {
    const b = e.target.closest('[data-sort]'); if (!b) return;
    const k = b.dataset.sort;
    state.sort = state.sort.key === k ? { key: k, dir: state.sort.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: 'asc' };
    store.set('sort', state.sort); renderIssues();
  });
  $('docTabs').addEventListener('click', e => {
    const b = e.target.closest('[data-doc]'); if (!b) return;
    state.docType = b.dataset.doc; store.set('docType', state.docType); renderDocs();
  });
  document.addEventListener('click', e => {
    const ms = e.target.closest('[data-goms]');
    if (ms) { goMilestone(ms.dataset.goms); return; }
    const gi = e.target.closest('[data-goissues]');
    if (gi) goIssues(gi.dataset.goissues);
  });
  $('dClose').addEventListener('click', closeDrawer);
  $('backdrop').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', e => {
    if ($('drawer').hidden) return;
    if (e.key === 'Escape') { closeDrawer(); return; }
    if (e.key === 'Tab') { // 패널 안에서만 포커스 순환
      const f = [...$('drawer').querySelectorAll('button,a[href],[tabindex]:not([tabindex="-1"])')];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  window.addEventListener('hashchange', route);

  /* ---------- 시작 ---------- */
  const start = saved => {
    saved = saved || {};
    const iss = Object.assign({}, NO_FILTER, store.get('issues', {}), saved.issues || {});
    for (const k in NO_FILTER) if (typeof iss[k] !== 'string') iss[k] = NO_FILTER[k];
    state.issues = iss;
    const so = saved.sort || store.get('sort', null);
    if (so && COLS.some(c => c.k === so.key) && (so.dir === 'asc' || so.dir === 'desc')) state.sort = so;
    const kb = saved.kbMs || store.get('kbMs', null);
    if (kb === 'all' || D.milestones.some(m => m.id === kb)) state.kbMs = kb;
    const dt = saved.docType || store.get('docType', null);
    if (dt === 'all' || DOC_TYPES.includes(dt)) state.docType = dt;

    const errs = L.validateData(D);
    if (errs.length) console.warn('데이터 정합성 오류', errs);

    $('projName').textContent = D.project.name;
    $('updatedAt').textContent = D.project.updatedAt;
    applyTheme();
    if (animOK()) { $('v-overview').classList.add('pre'); $('v-schedule').classList.add('pre'); }
    renderOverview(); renderTimeline(); renderKanban();
    initIssueForm(); syncForm(); renderIssues(); renderDocs();
    route();
  };

  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ issues: state.issues, sort: state.sort, kbMs: state.kbMs, docType: state.docType }));
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data ? hot.data : {});
}
