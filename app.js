(() => {
  'use strict';
  const LANG = document.documentElement.dataset.app === 'ja' ? 'ja' : 'ko';
  const BASE = document.documentElement.dataset.base || '';
  const T = window.DD_I18N[LANG], PR = window.DD_PRESET, D = window.DDAY;
  const KEY = 'free-dday-v1-' + LANG;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const MAXG = 30, MAXPIN = 3;

  /* ---------- state ---------- */
  const defSet = () => ({ fmt: 'd', units: { y: 0, m: 0, w: 0 }, mode: 'tomorrow', feb29: 'feb28', big: false, dark: false });
  const defState = () => ({ items: [], groups: [], pins: [], set: defSet() });
  function load() {
    try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && Array.isArray(j.items)) { const d = defState(); return Object.assign(d, j, { set: Object.assign(defSet(), j.set || {}) }); } } catch (e) { }
    return defState();
  }
  let S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  let R = { v: 'home' };            // 현재 화면
  let E = null;                      // 편집 중인 D-day / 묶음
  const UI = { q: '', cat: 'all', pastOpen: false, gMore: {}, gPast: {}, annAll: false };
  let timer = 0;

  const today = () => D.todayDn();
  const getItem = id => S.items.find(x => x.id === id);
  const getGroup = id => S.groups.find(x => x.id === id);
  const wkOf = n => T.wk[D.dow(n)];
  const fDate = n => n == null ? '' : T.date(D.fromDn(n), wkOf(n));
  const fShort = n => n == null ? '' : T.dateShort(D.fromDn(n), wkOf(n));

  /* ---------- 계산 & 표기 ---------- */
  function spanText(sp) {
    const p = [];
    if (sp.y) p.push(sp.y + T.unitY); if (sp.m) p.push(sp.m + T.unitM); if (sp.w) p.push(sp.w + T.unitW);
    if (sp.d || !p.length) p.push(sp.d + T.unitD);
    return p.join(LANG === 'ja' ? '' : ' ');
  }
  function fmtOf(it) { return (!it.fmt || it.fmt === 'default') ? { f: S.set.fmt, u: S.set.units } : { f: it.fmt, u: it.units || {} }; }
  function countText(it, target, T0, forceFmt) {
    const mode = it.mode || 'tomorrow'; const { f, u } = forceFmt || fmtOf(it);
    const c = D.count(target, T0, mode);
    if (f === 'd') return c.sign === '0' ? T.dDay : c.sign === '-' ? T.dMinus(c.n) : T.dPlus(c.n);
    if (c.sign === '0') return T.todayWord;
    const s = spanText(D.span(target, T0, mode, u));
    return c.sign === '-' ? T.before(s) : T.after(s);
  }
  function info(it, T0) {
    T0 = T0 == null ? today() : T0;
    const st = D.status(it, T0, { feb29: S.set.feb29 });
    let target = st.target, phase = 'up', mainT = target;
    if (target == null) return { st, target: null, phase: 'bad', main: '—', key: 2e9 };
    if (it.kind === 'once' && st.period) {
      if (st.period.phase === 'during') phase = 'during';
      else if (st.period.phase === 'after') mainT = st.end;
    }
    if (phase !== 'during') phase = mainT < T0 ? 'past' : mainT === T0 ? 'today' : 'up';
    const ex = it.ex || {};
    if (phase === 'past' && it.kind === 'once' && st.end == null && (ex.anniv || ex.baby || it.mode === 'today')) phase = 'count';
    const main = phase === 'during' ? T.dayOf(st.period.day, st.period.total) : countText(it, mainT, T0);
    const key = phase === 'during' ? -1e6 + st.period.left : phase === 'past' ? 1e9 + (T0 - mainT) : phase === 'count' ? 5e8 + (T0 - mainT) : mainT - T0;
    return { st, target, mainT, phase, main, key };
  }
  function dateLabel(it, inf) {
    if (it.kind === 'once') { const s = D.parse(it.date); return inf.st.end != null ? `${fShort(s)} ~ ${fShort(inf.st.end)}` : fDate(s); }
    if (it.kind === 'yearly' && it.cal === 'lunar') return `${T.lunar(it.lm, it.ld, it.leap)} · ${fDate(inf.target)}`;
    return fDate(inf.target);
  }
  function extras(it, inf, T0, full) {
    T0 = T0 == null ? today() : T0; const out = []; const ex = it.ex || {};
    if (inf.phase === 'bad') return out;
    if (it.kind === 'yearly' && it.by && inf.st.nth != null && inf.st.nth > 0 && it.nth && it.nth !== 'none') {
      out.push(it.nth === 'age' ? T.nthAgeTxt(inf.st.nth) : it.nth === 'jugi' ? T.nthJugiTxt(inf.st.nth) : T.nthAnnivTxt(inf.st.nth));
    }
    if (ex.age && it.kind === 'yearly' && it.by && it.cal !== 'lunar') { const b = D.dn(+it.by, it.sm, it.sd); if (b <= T0) out.push(T.ageNow(D.ageOn(b, T0))); }
    if (ex.baby && it.kind === 'once') { const b = D.parse(it.date); if (b != null && b <= T0) { const bk = D.breakdown(b, T0, { y: 1, m: 1, w: 0 }); const mo = bk.y * 12 + bk.m;
        out.push(mo < 24 ? T.babyTxt(spanText({ y: 0, m: mo, w: 0, d: bk.d })) : T.babyAge(bk.y, bk.m));
        const o = D.fromDn(b); const nb = D.status({ kind: 'yearly', cal: 'solar', sm: o.m, sd: o.d }, T0, { feb29: S.set.feb29 }).target; if (nb != null) out.push(T.babyBday(countText({ mode: 'tomorrow' }, nb, T0, { f: 'd', u: {} }))); } }
    if (inf.phase === 'during') { out.push(T.endIn(countText(it, inf.st.end, T0, { f: 'd', u: {} }))); }
    if (inf.phase === 'past' && inf.st.end != null) out.push(T.endedSince(countText(it, inf.st.end, T0, { f: 'd', u: {} })));
    if (ex.week && (inf.phase === 'up')) { const w = D.weekParts(inf.mainT, T0, it.mode); if (w) out.push(T.weekTxt(w.weekdays, w.weekends)); }
    if (ex.left && it.kind === 'monthly') out.push(T.leftTxt(inf.st.left));
    if (full && it.kind === 'yearly' && it.cal === 'lunar') out.push(T.thisYear(fDate(inf.target)));
    return out;
  }
  const sorted = list => list.map(it => ({ it, inf: info(it) })).sort((a, b) => a.inf.key - b.inf.key);

  /* ---------- 공통 조각 ---------- */
  const bubble = (it, big) => `<span class="bub${big ? ' big' : ''}" style="--c:${esc(it.color || '#3b6fd8')}">${esc(it.icon || '🗓️')}</span>`;
  function row(it, inf, extra) {
    const ex = extras(it, inf);
    return `<button type="button" class="row ph-${inf.phase}" data-a="open" data-id="${it.id}">${bubble(it)}
      <span class="rt"><b>${esc(it.title)}</b><small>${esc(dateLabel(it, inf))}</small>${ex.length ? `<small class="ex">${esc(ex.join(' · '))}</small>` : ''}${extra || ''}</span>
      <span class="rd">${esc(inf.main)}</span></button>`;
  }
  function header() {
    return `<header class="top"><div class="in">
      <p class="blog">${T.blog}</p>
      <div class="tl"><h1><a href="./" class="home" data-a="go" data-v="home">${esc(T.app)}</a></h1>
      <nav class="nav">${['home', 'tools', 'settings'].map(k => `<button type="button" class="nb${(R.v === k || (k === 'home' && !['tools', 'settings'].includes(R.v))) ? ' on' : ''}" data-a="go" data-v="${k}">${esc(T.nav[k])}</button>`).join('')}</nav></div>
      ${R.v === 'home' ? `<p class="lead">${esc(T.lead)}</p>` : ''}</div></header>`;
  }
  const backBtn = () => `<button type="button" class="btn ghost sm" data-a="back">${esc(T.back)}</button><button type="button" class="btn ghost sm" data-a="go" data-v="home">${esc(T.nav.home)}</button>`;

  /* ---------- 홈 ---------- */
  function pinCard(key, big) {
    const [t, id] = key.split(':');
    if (t === 'g') {
      const g = getGroup(id); if (!g) return '';
      const its = g.items.map(getItem).filter(Boolean); const ss = sorted(its); const nx = ss.find(x => x.inf.phase !== 'past');
      return `<button type="button" class="hero${big ? ' big' : ''}" data-a="openG" data-id="${g.id}" style="--c:${esc(g.color || '#3b6fd8')}">
        <span class="hl">📌 ${esc(T.groups)}</span><span class="hi">${esc(g.icon || '🗂️')}</span><b class="ht">${esc(g.name)}</b>
        <span class="hd">${nx ? esc(nx.inf.main) : '—'}</span><span class="hs">${nx ? esc(nx.it.title) : esc(T.gCount(its.length))}</span></button>`;
    }
    const it = getItem(id); if (!it) return '';
    const inf = info(it); const ex = extras(it, inf); const memo1 = (it.memo || '').split('\n').find(s => s.trim()) || '';
    return `<button type="button" class="hero${big ? ' big' : ''}" data-a="open" data-id="${it.id}" style="--c:${esc(it.color || '#3b6fd8')}">
      <span class="hl">${big === 'near' ? esc(T.nearest) : '📌'}</span><span class="hi">${esc(it.icon)}</span><b class="ht">${esc(it.title)}</b>
      <span class="hd">${esc(inf.main)}</span><span class="hs">${esc(dateLabel(it, inf))}${ex.length ? ' · ' + esc(ex[0]) : ''}</span>
      ${inf.phase === 'during' ? `<span class="bar"><i style="width:${inf.st.period.pct}%"></i></span>` : ''}
      ${big && memo1 ? `<span class="hm">${esc(memo1.slice(0, 60))}</span>` : ''}</button>`;
  }
  function homeView() {
    const T0 = today();
    S.pins = S.pins.filter(k => { const [t, id] = k.split(':'); return t === 'g' ? !!getGroup(id) : !!getItem(id); });
    let hero = '';
    if (S.pins.length === 1) hero = `<div class="heros one">${pinCard(S.pins[0], true)}</div>`;
    else if (S.pins.length > 1) hero = `<div class="heros many">${S.pins.map(k => pinCard(k, false)).join('')}</div>`;
    else { const nx = sorted(S.items).find(x => x.inf.phase !== 'past' && x.inf.phase !== 'bad'); if (nx) hero = `<div class="heros one">${pinCard('i:' + nx.it.id, 'near')}</div>`; }
    const q = UI.q.trim().toLowerCase();
    const cats = [...new Set(S.items.map(i => i.cat).filter(Boolean))];
    let list = S.items.filter(i => (UI.cat === 'all' || i.cat === UI.cat) && (!q || (i.title + ' ' + (i.memo || '')).toLowerCase().includes(q)));
    const ss = sorted(list);
    const during = ss.filter(x => x.inf.phase === 'during'), up = ss.filter(x => x.inf.phase === 'up' || x.inf.phase === 'today'), cnt = ss.filter(x => x.inf.phase === 'count'), past = ss.filter(x => x.inf.phase === 'past');
    const tools = `<div class="acts"><button type="button" class="btn" data-a="quick">${esc(T.add)}</button><button type="button" class="btn line" data-a="newG">${esc(T.addGroup)}</button></div>`;
    if (!S.items.length) return `${tools}<section class="card empty"><h2>${esc(T.emptyTitle)}</h2><p>${esc(T.emptyBody)}</p></section>`;
    const filt = `<div class="filt"><input type="search" id="q" placeholder="🔍 ${esc(T.search)}" value="${esc(UI.q)}">
      ${cats.length ? `<div class="chips">${[['all', T.all], ...cats.map(c => [c, T.cats[c] || c])].map(([k, l]) => `<button type="button" class="chip" data-a="cat" data-v="${k}" aria-pressed="${UI.cat === k}">${esc(l)}</button>`).join('')}</div>` : ''}</div>`;
    const sec = (title, arr) => arr.length ? `<section class="card"><h2>${esc(title)}</h2><div class="rows">${arr.map(x => row(x.it, x.inf)).join('')}</div></section>` : '';
    const gs = S.groups.length && !q && UI.cat === 'all' ? `<section class="card"><h2>${esc(T.groups)}</h2><div class="rows">${S.groups.map(g => {
      const its = g.items.map(getItem).filter(Boolean); const gss = sorted(its); const nx = gss.find(x => x.inf.phase !== 'past');
      return `<button type="button" class="row" data-a="openG" data-id="${g.id}"><span class="bub" style="--c:${esc(g.color || '#3b6fd8')}">${esc(g.icon || '🗂️')}</span>
        <span class="rt"><b>${esc(g.name)}</b><small>${esc(T.gCount(its.length))}${nx ? ' · ' + esc(T.gNext(nx.it.title)) : ''}</small></span><span class="rd">${nx ? esc(nx.inf.main) : ''}</span></button>`;
    }).join('')}</div></section>` : '';
    const pastSec = past.length ? `<section class="card"><button type="button" class="fold" data-a="pastFold">${UI.pastOpen ? '▾' : '▸'} ${esc(T.pastFold(past.length))}</button>${UI.pastOpen ? `<div class="rows">${past.map(x => row(x.it, x.inf)).join('')}</div>` : ''}</section>` : '';
    const none = !ss.length ? `<section class="card"><p class="hint">${esc(T.noResult)}</p></section>` : '';
    return `${hero}${tools}${filt}${sec(T.during, during)}${sec(T.upcoming, up)}${sec(T.counting, cnt)}${gs}${pastSec}${none}`;
  }

  /* ---------- 빠른 추가 ---------- */
  function quickView() {
    return `<div class="bar0">${backBtn()}</div><section class="card"><h2>${esc(T.quick)}</h2><p class="hint">${esc(T.quickHint)}</p>
      <div class="qgrid">${T.presets.map(([k, ic, nm]) => `<button type="button" class="qb${k === 'custom' ? ' cust' : ''}" data-a="preset" data-v="${k}"><span>${ic}</span>${esc(nm)}</button>`).join('')}</div></section>
      <section class="card form"><h2>${esc(T.pasteTitle)}</h2><p class="hint">${esc(T.pasteHint)}</p>
      <div class="li"><input type="text" id="pasteIn" placeholder="https://…#s=…" autocomplete="off"><button type="button" class="btn sm" data-a="pasteGo">${esc(T.pasteGo)}</button></div>
      ${navigator.clipboard && navigator.clipboard.readText ? `<button type="button" class="btn line sm" data-a="pasteClip" style="margin-top:8px">📋 ${esc(T.pasteClip)}</button>` : ''}<p class="err" id="perr"></p></section>`;
  }
  function newItem(pk) {
    const p = PR[pk] || PR.custom; const pn = T.presets.find(x => x[0] === pk) || ['custom', '🗓️', ''];
    const t = D.iso(today());
    return {
      id: uid(), preset: pk, title: pk === 'custom' ? '' : pn[2].replace(/\s*[（(].*[)）]\s*$/, ''), icon: pk === 'custom' ? '🗓️' : pn[1], color: p.color || '#3b6fd8', cat: p.cat || '',
      kind: p.kind, date: t, end: '', period: !!p.period, cal: (LANG === 'ja' && p.calJa) ? p.calJa : (p.cal || 'solar'), yk: p.nth === 'age' || p.nth === 'anniv' || p.nth === 'jugi', by: '', lm: 1, ld: 1, leap: false,
      nth: p.nth || 'none', md: p.md || 25, wk: p.wk || 'none', mode: p.mode || S.set.mode, fmt: 'default', units: { y: 0, m: 0, w: 0 }, ex: Object.assign({}, p.ex || {}),
      memo: '', checks: [], links: [], al: { d3: 0, d2: 0, d1: 1, d0: 1, time: '09:00' }, _new: true
    };
  }

  /* ---------- 편집 ---------- */
  const seg = (f, opts, cur) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" class="sg" data-a="set" data-f="${f}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${esc(l)}</button>`).join('')}</div>`;
  const chk = (f, label, on) => `<label class="ck"><input type="checkbox" data-e="${f}" data-re="1" ${on ? 'checked' : ''}> ${esc(label)}</label>`;
  function previewText(it) {
    const T0 = today(); const a = Object.assign({}, it, { mode: 'tomorrow', fmt: 'd' }), b = Object.assign({}, it, { mode: 'today', fmt: 'd' });
    const ia = info(a, T0), ib = info(b, T0); if (ia.phase === 'bad') return '';
    return T.modePreview(ia.main, ib.main);
  }
  function editView() {
    const it = E; const isNew = it._new;
    const datePart = it.kind === 'once' ? `
      <label class="lb">${esc(T.dateL)}</label><input type="date" data-e="date" value="${esc(it.date)}">
      ${chk('period', T.periodChk, it.period)}
      ${it.period ? `<label class="lb">${esc(T.endL)}</label><input type="date" data-e="end" value="${esc(it.end)}"><p class="note">${esc(T.endHint)}</p>` : ''}`
      : it.kind === 'yearly' ? `
      <label class="lb">${esc(T.cal)}</label>${seg('cal', [['solar', T.solar], ['lunar', T.lunarL]], it.cal)}
      ${it.cal === 'solar' ? `<label class="lb">${esc(T.dateL)}</label><input type="date" data-e="date" value="${esc(it.date)}">${chk('yk', T.yearKnown, it.yk)}`
        : `<div class="lun"><label>${chk('yk', T.yearKnown, it.yk)}</label>
          ${it.yk ? `<label class="lb">${esc(T.firstYear)}</label><input type="number" inputmode="numeric" min="1900" max="2050" data-e="by" value="${esc(it.by)}" placeholder="1960">` : ''}
          <div class="lmd"><label>${esc(T.lunarL)}</label><select data-e="lm">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${+it.lm === i + 1 ? 'selected' : ''}>${i + 1}${esc(T.lm)}</option>`).join('')}</select>
          <select data-e="ld">${Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}" ${+it.ld === i + 1 ? 'selected' : ''}>${i + 1}${esc(T.ld)}</option>`).join('')}</select>
          <label class="ck"><input type="checkbox" data-e="leap" ${it.leap ? 'checked' : ''}> ${esc(T.leap)}</label></div>
          <p class="note">${esc(T.lunarHint)}</p></div>`}
      ${it.yk ? `<label class="lb">${esc(T.nthL)}</label>${seg('nth', [['none', T.nthNone], ['age', T.nthAge], ['anniv', T.nthAnniv], ['jugi', T.nthJugi]], it.nth)}` : ''}`
      : `
      <label class="lb">${esc(T.mdL)}</label><select data-e="md">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${String(it.md) === String(i + 1) ? 'selected' : ''}>${i + 1}${esc(T.ld)}</option>`).join('')}<option value="last" ${it.md === 'last' ? 'selected' : ''}>${esc(T.mdLast)}</option></select>
      <label class="lb">${esc(T.wkL)}</label>${seg('wk', [['none', T.wkNone], ['before', T.wkBefore], ['after', T.wkAfter]], it.wk)}`;
    const exOpts = [['anniv', T.exAnniv, it.kind === 'once'], ['baby', T.exBaby, it.kind === 'once'], ['age', T.exAge, it.kind === 'yearly' && it.cal === 'solar' && it.yk], ['week', T.exWeek, true], ['left', T.exLeft, it.kind === 'monthly']].filter(x => x[2]);
    const units = it.units || {};
    return `<div class="bar0">${backBtn()}</div><section class="card form"><h2>${esc(isNew ? T.newTitle : T.editTitle)}</h2>
      <label class="lb">${esc(T.title)}</label><input type="text" data-e="title" maxlength="60" value="${esc(it.title)}" placeholder="${esc(T.titlePh)}">
      <label class="lb">${esc(T.icon)}</label><div class="icons">${window.DD_ICONS.map(ic => `<button type="button" class="ic" data-a="set" data-f="icon" data-v="${ic}" aria-pressed="${it.icon === ic}">${ic}</button>`).join('')}</div>
      <label class="lb">${esc(T.color)}</label><div class="colors">${window.DD_COLORS.map(c => `<button type="button" class="co" data-a="set" data-f="color" data-v="${c}" aria-pressed="${it.color === c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>
      <label class="lb">${esc(T.cat)}</label><select data-e="cat"><option value="">${esc(T.catNone)}</option>${Object.entries(T.cats).map(([k, v]) => `<option value="${k}" ${it.cat === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
      <label class="lb">${esc(T.kind)}</label>${seg('kind', [['once', T.kOnce], ['yearly', T.kYearly], ['monthly', T.kMonthly]], it.kind)}
      <p class="note">${esc(it.kind === 'once' ? T.kOnceHint : it.kind === 'yearly' ? T.kYearlyHint : T.kMonthlyHint)}</p>
      ${datePart}
      <label class="lb">${esc(T.modeL)}</label>${seg('mode', [['tomorrow', T.modeTomorrow], ['today', T.modeToday]], it.mode)}
      <p class="pv" id="pv">${esc(previewText(normalizeCopy(it)))}</p><p class="note">${esc(T.modeHint)}</p>
      <label class="lb">${esc(T.fmtL)}</label>${seg('fmt', [['default', T.fmtDefault], ['d', T.fmtD], ['t', T.fmtT]], it.fmt || 'default')}
      ${it.fmt === 't' ? `<div class="units"><span>${esc(T.unitsL)}</span>${[['y', T.unitY], ['m', T.unitM], ['w', T.unitW]].map(([k, l]) => `<label class="ck"><input type="checkbox" data-e="units.${k}" data-re="1" ${units[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}<span class="note">+ ${esc(T.unitD)}</span></div>` : ''}
      ${exOpts.length ? `<label class="lb">${esc(T.extrasL)}</label><div class="exs">${exOpts.map(([k, l]) => `<label class="ck"><input type="checkbox" data-e="ex.${k}" ${(it.ex || {})[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>` : ''}
      <label class="lb">${esc(T.memoL)}</label><textarea data-e="memo" rows="4" maxlength="5000" placeholder="${esc(T.memoPh)}">${esc(it.memo)}</textarea>
      <label class="lb">${esc(T.checkL)}</label><div class="lst">${(it.checks || []).map((c, i) => `<div class="li"><input type="checkbox" data-e="checks.${i}.done" ${c.done ? 'checked' : ''}><input type="text" data-e="checks.${i}.t" value="${esc(c.t)}" placeholder="${esc(T.checkPh)}" maxlength="120"><button type="button" class="x" data-a="rmCheck" data-i="${i}" aria-label="${esc(T.del)}">✕</button></div>`).join('')}
        <button type="button" class="btn line sm" data-a="addCheck">${esc(T.checkAdd)}</button></div>
      <label class="lb">${esc(T.linkL)}</label><div class="lst">${(it.links || []).map((l, i) => `<div class="li lk"><input type="text" data-e="links.${i}.n" value="${esc(l.n)}" placeholder="${esc(T.linkName)}" maxlength="60"><input type="url" data-e="links.${i}.u" value="${esc(l.u)}" placeholder="${esc(T.linkUrl)}"><button type="button" class="x" data-a="rmLink" data-i="${i}" aria-label="${esc(T.del)}">✕</button></div>`).join('')}
        <button type="button" class="btn line sm" data-a="addLink">${esc(T.linkAdd)}</button></div>
      <label class="lb">${esc(T.alarmL)}</label><div class="exs">${[['d3', T.al3], ['d2', T.al2], ['d1', T.al1], ['d0', T.al0]].map(([k, l]) => `<label class="ck"><input type="checkbox" data-e="al.${k}" ${it.al[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}
        <label class="ck">${esc(T.alTime)} <input type="time" data-e="al.time" value="${esc(it.al.time || '09:00')}"></label></div><p class="note">${esc(T.alarmHint)}</p>
      ${S.groups.length ? `<label class="lb">${esc(T.inGroups)}</label><div class="exs">${S.groups.map(g => `<label class="ck"><input type="checkbox" data-eg="${g.id}" ${(it._groups || []).includes(g.id) ? 'checked' : ''}> ${esc(g.icon || '🗂️')} ${esc(g.name)}</label>`).join('')}</div>` : ''}
      <p class="err" id="err"></p>
      <div class="acts end">${!isNew ? `<button type="button" class="btn danger line" data-a="delItem">${esc(T.del)}</button>` : ''}<button type="button" class="btn line" data-a="back">${esc(T.cancel)}</button><button type="button" class="btn" data-a="saveItem">${esc(T.save)}</button></div></section>`;
  }
  function setPath(o, path, v) { const ks = path.split('.'); let c = o; for (let i = 0; i < ks.length - 1; i++) { if (c[ks[i]] == null) c[ks[i]] = {}; c = c[ks[i]]; } c[ks[ks.length - 1]] = v; }
  function normalize(it) {
    if (it.kind === 'yearly' && it.cal === 'solar') { const n = D.parse(it.date); if (n != null) { const o = D.fromDn(n); it.sm = o.m; it.sd = o.d; it.by = it.yk ? o.y : ''; } }
    if (it.kind === 'yearly' && it.cal === 'lunar') { it.lm = +it.lm; it.ld = +it.ld; it.by = it.yk && it.by ? +it.by : ''; }
    if (it.kind === 'monthly' && it.md !== 'last') it.md = +it.md;
    if (!it.period) it.end = '';
    if (!it.yk) it.nth = 'none';
    it.checks = (it.checks || []).filter(c => String(c.t).trim());
    it.links = (it.links || []).filter(l => String(l.u).trim()).map(l => ({ n: String(l.n || '').trim(), u: /^https?:\/\//i.test(l.u.trim()) ? l.u.trim() : 'https://' + l.u.trim() }));
    return it;
  }
  function saveItem() {
    const it = E; const err = $('#err');
    if (!String(it.title).trim()) { err.textContent = T.needTitle; return; }
    if (it.kind !== 'monthly' && !(it.kind === 'yearly' && it.cal === 'lunar') && D.parse(it.date) == null) { err.textContent = T.needDate; return; }
    if (it.kind === 'yearly' && it.cal === 'lunar' && D.lunarToSolar(D.fromDn(today()).y, +it.lm, +it.ld, false) == null) { err.textContent = T.badLunar; return; }
    normalize(it); it.title = it.title.trim();
    const groups = it._groups || []; const isNew = it._new;
    const clean = Object.assign({}, it); delete clean._new; delete clean._groups;
    if (isNew) S.items.push(clean); else S.items[S.items.findIndex(x => x.id === it.id)] = clean;
    S.groups.forEach(g => { const has = g.items.includes(it.id); const want = groups.includes(g.id); if (want && !has && g.items.length < MAXG) g.items.push(it.id); if (!want && has) g.items = g.items.filter(x => x !== it.id); });
    save(); E = null; nav({ v: 'detail', id: clean.id }, true);
  }

  /* ---------- 상세 ---------- */
  const linkify = s => esc(s).replace(/(https?:\/\/[^\s<]+)/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`).replace(/\n/g, '<br>');
  function detailView() {
    const it = getItem(R.id); if (!it) return homeView();
    const T0 = today(); const inf = info(it, T0); const ex = extras(it, inf, T0, true);
    const pinned = S.pins.includes('i:' + it.id);
    const groups = S.groups.filter(g => g.items.includes(it.id));
    let annHtml = '';
    if ((it.ex || {}).anniv && it.kind === 'once') {
      const s = D.parse(it.date); const all = D.anniversaries(s, it.mode, { baby: (it.ex || {}).baby });
      const firstUp = all.findIndex(a => a.n >= T0); const show = UI.annAll ? all : all.slice(Math.max(0, firstUp - 1), Math.max(0, firstUp - 1) + 6);
      const lab = a => a.type === 'd' ? ((it.ex || {}).baby && a.k === 100 ? T.baby100 : T.annivD(a.k)) : ((it.ex || {}).baby && a.k === 1 ? T.babyDol : T.annivY(a.k));
      annHtml = `<section class="card"><h2>${esc(T.annivL)}</h2><div class="ann">${show.filter(a => a.type !== 'baby').map(a => `<div class="an${a.n < T0 ? ' done' : a.n === T0 ? ' now' : ''}"><b>${esc(lab(a))}</b><span>${esc(fDate(a.n))}</span><em>${esc(countText(Object.assign({}, it, { mode: 'tomorrow' }), a.n, T0, { f: 'd', u: {} }))}</em></div>`).join('')}</div>
        <button type="button" class="btn ghost sm" data-a="annAll">${esc(UI.annAll ? T.fold : T.showAll)}</button></section>`;
    }
    const st = inf.st; let lived = '';
    if (it.kind === 'yearly' && it.cal === 'solar' && it.by && (it.ex || {}).age) { const b = D.dn(+it.by, it.sm, it.sd); if (b <= T0) lived = T.livedDays(T0 - b + 1); }
    const done = (it.checks || []).filter(c => c.done).length;
    return `<div class="bar0">${backBtn()}</div>
      <section class="card dt" style="--c:${esc(it.color)}">
        <div class="dh">${bubble(it, true)}<div><h2>${esc(it.title)}</h2><p class="hint">${esc(dateLabel(it, inf))}</p></div></div>
        <p class="dd">${esc(inf.main)}</p>
        ${inf.phase === 'during' ? `<div class="bar big"><i style="width:${st.period.pct}%"></i></div>` : ''}
        ${ex.length ? `<p class="dx">${ex.map(esc).join('<br>')}</p>` : ''}${lived ? `<p class="dx">${esc(lived)}</p>` : ''}
        ${inf.phase === 'up' ? `<p class="cd" id="cd"></p>` : ''}
        <p class="note">${esc(it.mode === 'today' ? T.countNoteToday : T.countNoteTomorrow)}</p>
        <div class="acts awrap">
          <button type="button" class="btn line sm" data-a="pin" data-k="i:${it.id}">${esc(pinned ? T.unpin : T.pin)}</button>
          <button type="button" class="btn line sm" data-a="calItem">${esc(T.btnCal)}</button>
          <button type="button" class="btn line sm" data-a="shareItem">${esc(T.btnShare)}</button>
          <button type="button" class="btn line sm" data-a="cardItem">${esc(T.btnCard)}</button>
          <button type="button" class="btn sm" data-a="editItem">${esc(T.btnEdit)}</button>
        </div>
        ${groups.length ? `<p class="note">🗂️ ${groups.map(g => esc(g.name)).join(', ')}</p>` : ''}
      </section>
      ${it.memo ? `<section class="card"><h2>${esc(T.memoL)}</h2><p class="memo">${linkify(it.memo)}</p></section>` : ''}
      ${(it.checks || []).length ? `<section class="card"><h2>${esc(T.checkL)} <small>${esc(T.checkDone(done, it.checks.length))}</small></h2><div class="cl">${it.checks.map((c, i) => `<label class="ck big"><input type="checkbox" data-a2="tick" data-i="${i}" ${c.done ? 'checked' : ''}> <span>${esc(c.t)}</span></label>`).join('')}</div></section>` : ''}
      ${(it.links || []).length ? `<section class="card"><h2>${esc(T.linkL)}</h2><div class="links">${it.links.map(l => `<a class="btn line" href="${esc(l.u)}" target="_blank" rel="noopener">🔗 ${esc(l.n || l.u)}</a>`).join('')}</div></section>` : ''}
      ${annHtml}`;
  }
  function tickCountdown() {
    const el = $('#cd'); if (!el || R.v !== 'detail') return;
    const it = getItem(R.id); if (!it) return; const inf = info(it); if (inf.phase !== 'up') { el.textContent = ''; return; }
    const o = D.fromDn(inf.mainT); const tgt = new Date(o.y, o.m - 1, o.d).getTime(); let ms = Math.max(0, tgt - Date.now());
    const d = Math.floor(ms / 864e5); ms -= d * 864e5; const h = Math.floor(ms / 36e5); ms -= h * 36e5; const m = Math.floor(ms / 6e4); const s = Math.floor((ms - m * 6e4) / 1e3);
    el.textContent = `${T.countdown} ${d}${T.unitD} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  /* ---------- 묶음 ---------- */
  function groupView() {
    const g = getGroup(R.id); if (!g) return homeView();
    const T0 = today(); const its = g.items.map(getItem).filter(Boolean); const ss = sorted(its);
    const up = ss.filter(x => x.inf.phase !== 'past'), past = ss.filter(x => x.inf.phase === 'past');
    const more = UI.gMore[g.id], pOpen = UI.gPast[g.id];
    const shown = more ? up : up.slice(0, 5);
    const rowsUp = g.byMonth ? (() => { let cur = ''; return shown.map(x => { const o = D.fromDn(x.inf.mainT != null ? x.inf.mainT : x.inf.target); const k = o.y + '-' + o.m; const h = k !== cur ? `<p class="mh">${esc(T.gMonth(o.y, o.m))}</p>` : ''; cur = k; return h + row(x.it, x.inf); }).join(''); })() : shown.map(x => row(x.it, x.inf)).join('');
    const pinned = S.pins.includes('g:' + g.id);
    return `<div class="bar0">${backBtn()}</div><section class="card" style="--c:${esc(g.color || '#3b6fd8')}">
      <div class="dh"><span class="bub big" style="--c:${esc(g.color || '#3b6fd8')}">${esc(g.icon || '🗂️')}</span><div><h2>${esc(g.name)}</h2>
      <p class="hint">${esc(T.gSummary(past.length, its.length))}${up[0] ? ' · ' + esc(T.gNext(up[0].it.title + ' ' + up[0].inf.main)) : ''}</p></div></div>
      <div class="acts awrap"><button type="button" class="btn line sm" data-a="pin" data-k="g:${g.id}">${esc(pinned ? T.unpin : T.pin)}</button>
        <label class="ck"><input type="checkbox" data-a2="byMonth" ${g.byMonth ? 'checked' : ''}> ${esc(T.gByMonth)}</label>
        <button type="button" class="btn line sm" data-a="calGroup">${esc(T.gCalAll)}</button><button type="button" class="btn line sm" data-a="shareGroup">${esc(T.btnShare)}</button>
        <button type="button" class="btn sm" data-a="editG">${esc(T.btnEdit)}</button></div>
      ${!its.length ? `<p class="hint">${esc(T.gEmpty)}</p>` : `<div class="rows">${rowsUp}</div>
      ${up.length > 5 ? `<button type="button" class="fold" data-a="gMore">${more ? '▴ ' + esc(T.fold) : '▾ ' + esc(T.gMore(up.length - 5))}</button>` : ''}
      ${past.length ? `<button type="button" class="fold" data-a="gPast">${pOpen ? '▾' : '▸'} ${esc(T.gPast(past.length))}</button>${pOpen ? `<div class="rows">${past.map(x => row(x.it, x.inf)).join('')}</div>` : ''}` : ''}`}
    </section>`;
  }
  function gEditView() {
    const g = E; const T0 = today(); const ss = sorted(S.items);
    return `<div class="bar0">${backBtn()}</div><section class="card form"><h2>${esc(g._new ? T.gNew : T.gEdit)}</h2>
      <label class="lb">${esc(T.gName)}</label><input type="text" data-g="name" maxlength="40" value="${esc(g.name)}" placeholder="${esc(T.gNamePh)}">
      <label class="lb">${esc(T.icon)}</label><div class="icons">${['🗂️', ...window.DD_ICONS].map(ic => `<button type="button" class="ic" data-a="gset" data-f="icon" data-v="${ic}" aria-pressed="${g.icon === ic}">${ic}</button>`).join('')}</div>
      <label class="lb">${esc(T.color)}</label><div class="colors">${window.DD_COLORS.map(c => `<button type="button" class="co" data-a="gset" data-f="color" data-v="${c}" aria-pressed="${g.color === c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>
      <label class="lb">${esc(T.gPick)} <span id="gcnt">${g.items.length}/${MAXG}</span></label>
      <div class="pick">${ss.map(x => `<label class="ck row2"><input type="checkbox" data-gi="${x.it.id}" ${g.items.includes(x.it.id) ? 'checked' : ''}> ${esc(x.it.icon)} ${esc(x.it.title)} <em>${esc(x.inf.main)}</em></label>`).join('') || `<p class="hint">${esc(T.emptyBody)}</p>`}</div>
      <p class="err" id="err"></p>
      <div class="acts end">${!g._new ? `<button type="button" class="btn danger line" data-a="delG">${esc(T.gDel)}</button>` : ''}<button type="button" class="btn line" data-a="back">${esc(T.cancel)}</button><button type="button" class="btn" data-a="saveG">${esc(T.save)}</button></div></section>`;
  }

  /* ---------- 날짜 계산 ---------- */
  const TL = { from: D.iso(today()), n: 100, dir: 'after', a: D.iso(today()), b: '', incl: false, birth: '' };
  function toolsView() {
    const T0 = today();
    const f = D.parse(TL.from); const r1 = f != null && TL.n !== '' ? fDate(f + (TL.dir === 'after' ? 1 : -1) * Math.round(+TL.n || 0)) : '';
    const a = D.parse(TL.a), b = D.parse(TL.b); let r2 = '';
    if (a != null && b != null) { const lo = Math.min(a, b), hi = Math.max(a, b); const n = hi - lo + (TL.incl ? 1 : 0); const sp = spanText(D.breakdown(lo, hi + (TL.incl ? 1 : 0), { y: 1, m: 1, w: 0 })); r2 = sp === spanText({ y: 0, m: 0, w: 0, d: n }) ? T.tBetweenRes(n, '').replace(/\s*[（(]\s*[）)]\s*$/, '') : T.tBetweenRes(n, sp); }
    const bb = D.parse(TL.birth); let r3 = '';
    if (bb != null && bb <= T0) { const n = T0 - bb + 1; const next = [1000, 5000, 10000, 15000, 20000, 25000, 30000].map(k => [k, bb + k - 1]).find(x => x[1] >= T0); r3 = T.tLivedRes(n, D.ageOn(bb, T0)) + (next ? '\n' + T.tNext(next[0], fDate(next[1])) : ''); }
    return `<section class="card form"><h2>${esc(T.tAddTitle)}</h2>
      <div class="trow"><label>${esc(T.tFrom)}<input type="date" data-t="from" value="${esc(TL.from)}"></label><label>${esc(T.tDays)}<input type="number" inputmode="numeric" data-t="n" value="${esc(TL.n)}" min="0" max="100000"></label>
      ${seg('tdir', [['after', T.tAfter], ['before', T.tBefore]], TL.dir)}</div><p class="res" id="r1">${esc(r1 ? T.tRes(r1) : '')}</p></section>
      <section class="card form"><h2>${esc(T.tBetween)}</h2><div class="trow"><label>${esc(T.tA)}<input type="date" data-t="a" value="${esc(TL.a)}"></label><label>${esc(T.tB)}<input type="date" data-t="b" value="${esc(TL.b)}"></label></div>
      <label class="ck"><input type="checkbox" data-t="incl" ${TL.incl ? 'checked' : ''}> ${esc(T.tIncl)}</label><p class="res" id="r2">${esc(r2)}</p></section>
      <section class="card form"><h2>${esc(T.tLived)}</h2><label class="lb">${esc(T.tBirth)}</label><input type="date" data-t="birth" value="${esc(TL.birth)}"><p class="res" id="r3">${linkify(r3)}</p></section>`;
  }

  /* ---------- 설정 ---------- */
  function settingsView() {
    const s = S.set;
    return `<section class="card form"><h2>${esc(T.setFmt)}</h2>${seg('s.fmt', [['d', T.fmtD], ['t', T.fmtT]], s.fmt)}
      ${s.fmt === 't' ? `<div class="units"><span>${esc(T.setUnits)}</span>${[['y', T.unitY], ['m', T.unitM], ['w', T.unitW]].map(([k, l]) => `<label class="ck"><input type="checkbox" data-s="units.${k}" ${s.units[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}<span class="note">+ ${esc(T.unitD)}</span></div>` : ''}
      <label class="lb">${esc(T.setMode)}</label>${seg('s.mode', [['tomorrow', T.modeTomorrow], ['today', T.modeToday]], s.mode)}
      <label class="lb">${esc(T.setFeb29)}</label>${seg('s.feb29', [['feb28', T.feb28], ['mar1', T.mar1]], s.feb29)}</section>
      <section class="card form"><h2>${esc(T.setView)}</h2><label class="ck"><input type="checkbox" data-s="big" ${s.big ? 'checked' : ''}> ${esc(T.big)}</label><label class="ck"><input type="checkbox" data-s="dark" ${s.dark ? 'checked' : ''}> ${esc(T.dark)}</label></section>
      <section class="card form"><h2>${esc(T.setBackup)}</h2><p class="hint">${esc(T.backupHint)}</p>
      <div class="acts awrap"><button type="button" class="btn line" data-a="export">${esc(T.exportB)}</button><label class="btn line">${esc(T.importB)}<input type="file" id="impf" accept=".json,application/json" hidden></label></div>
      <p class="note">${esc(T.privacy)}</p><div class="acts"><button type="button" class="btn danger line sm" data-a="resetAll">${esc(T.resetAll)}</button></div></section>`;
  }

  /* ---------- 받은 공유 ---------- */
  let IMP = null;
  const isStandalone = () => !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));
  function importView() {
    if (!IMP) return `<section class="card"><p class="hint">${esc(T.impBad)}</p></section>`;
    const T0 = today();
    return `<section class="card"><h2>${esc(T.impTitle)}</h2>${IMP.g ? `<p><b>${esc(IMP.g.icon || '🗂️')} ${esc(IMP.g.name)}</b></p>` : ''}<p class="hint">${esc(T.impBody(IMP.items.length))}</p>
      <div class="rows">${IMP.items.map(it => { const inf = info(it, T0); return `<div class="row">${bubble(it)}<span class="rt"><b>${esc(it.title)}</b><small>${esc(dateLabel(it, inf))}</small></span><span class="rd">${esc(inf.main)}</span></div>`; }).join('')}</div>
      <div class="acts end"><button type="button" class="btn line" data-a="go" data-v="home">${esc(T.cancel)}</button><button type="button" class="btn" data-a="doImport">${esc(T.impAdd)}</button></div></section>
      ${!isStandalone() && IMP.url ? `<section class="card"><h2>📱 ${esc(T.impAppTitle)}</h2><p class="hint">${esc(T.impAppHint)}</p><button type="button" class="btn line" data-a="copyImp">${esc(T.impCopy)}</button><p class="ok" id="cpmsg"></p></section>` : ''}`;
  }

  /* ---------- 달력 (.ics) ---------- */
  const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  function fold(line) { const enc = new TextEncoder(); const out = []; let cur = ''; for (const ch of line) { if (enc.encode(cur + ch).length > 73) { out.push(cur); cur = ' ' + ch; } else cur += ch; } out.push(cur); return out.join('\r\n'); }
  const ymd = n => D.iso(n).replace(/-/g, '');
  function dur(min) { const sg = min < 0 ? '-' : ''; let a = Math.abs(min); const d = Math.floor(a / 1440); a -= d * 1440; const h = Math.floor(a / 60), m = a % 60; return `${sg}P${d ? d + 'D' : ''}T${h}H${m}M`; }
  function icsEvents(it, withMemo) {
    const evs = []; const T0 = today();
    const base = n => ({ start: n, end: n + 1 });
    let suffix = null;
    if (it.kind === 'once') { const s = D.parse(it.date); if (s == null) return evs; const e = it.end ? D.parse(it.end) : null;
      if ((it.ex || {}).anniv && !e) { suffix = []; D.anniversaries(s, it.mode, {}).filter(a => a.n >= T0).slice(0, 8).forEach(a => { evs.push(base(a.n)); suffix.push(a.type === 'd' ? ((it.ex || {}).baby && a.k === 100 ? T.baby100 : T.annivD(a.k)) : ((it.ex || {}).baby && a.k === 1 ? T.babyDol : T.annivY(a.k))); }); if (s >= T0) { evs.unshift(base(s)); suffix.unshift(''); } }
      else evs.push({ start: s, end: (e != null && e >= s ? e : s) + 1 }); }
    else if (it.kind === 'yearly') {
      const st = D.status(it, T0, { feb29: S.set.feb29 });
      if (it.cal === 'solar' && !(it.sm === 2 && it.sd === 29)) evs.push(Object.assign(base(st.target), { rrule: 'FREQ=YEARLY' }));
      else { const y0 = st.occYear; for (let k = 0; k < 10; k++) { const n = D.yearlyIn(it, y0 + k, S.set.feb29); if (n != null) evs.push(base(n)); } }
    } else {
      const st = D.status(it, T0);
      if (it.wk === 'none' && it.md !== 'last' && +it.md <= 28) evs.push(Object.assign(base(st.target), { rrule: 'FREQ=MONTHLY;BYMONTHDAY=' + it.md }));
      else if (it.wk === 'none' && it.md === 'last') evs.push(Object.assign(base(st.target), { rrule: 'FREQ=MONTHLY;BYMONTHDAY=-1' }));
      else { const o = D.fromDn(T0); for (let k = 0; k < 24; k++) { let y = o.y, m = o.m + k; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; const n = D.monthlyIn(it, y, m); if (n >= T0) evs.push(base(n)); } }
    }
    let desc = '';
    if (withMemo) { desc = (it.memo || '').trim(); const ls = (it.links || []).map(l => (l.n ? l.n + ': ' : '') + l.u); if (ls.length) desc += (desc ? '\n\n' : '') + ls.join('\n'); const cs = (it.checks || []).map(c => (c.done ? '☑ ' : '☐ ') + c.t); if (cs.length) desc += (desc ? '\n\n' : '') + cs.join('\n'); }
    const al = it.al || {}; const [hh, mm] = String(al.time || '09:00').split(':').map(x => +x || 0); const tmin = hh * 60 + mm;
    const alarms = [['d3', 3], ['d2', 2], ['d1', 1], ['d0', 0]].filter(([k]) => al[k]).map(([, d]) => dur(-d * 1440 + tmin));
    return evs.map((e, i) => Object.assign(e, { title: `${it.icon || ''} ${it.title}${suffix && suffix[i] ? ' ' + suffix[i] : ''}`.trim(), desc, alarms }));
  }
  function buildIcs(items, withMemo) {
    const now = new Date(); const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//free-dday//' + LANG.toUpperCase(), 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    items.forEach(it => icsEvents(it, withMemo).forEach((e, i) => {
      L.push('BEGIN:VEVENT', `UID:${it.id}-${i}-${ymd(e.start)}@free-dday`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(e.start)}`, `DTEND;VALUE=DATE:${ymd(e.end)}`, fold('SUMMARY:' + icsEsc(e.title)));
      if (e.rrule) L.push('RRULE:' + e.rrule);
      if (e.desc) L.push(fold('DESCRIPTION:' + icsEsc(e.desc)));
      e.alarms.forEach(tr => L.push('BEGIN:VALARM', 'ACTION:DISPLAY', fold('DESCRIPTION:' + icsEsc(e.title)), 'TRIGGER:' + tr, 'END:VALARM'));
      L.push('END:VEVENT');
    }));
    L.push('END:VCALENDAR'); return L.join('\r\n') + '\r\n';
  }
  const safeName = s => (String(s || 'dday').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim() || 'dday').slice(0, 60);
  function download(blob, name) { const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
  async function shareFile(blob, name, fallback) {
    try { const f = new File([blob], name, { type: blob.type }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    (fallback || download)(blob, name);
  }

  /* ---------- 공유 ---------- */
  const b64 = { enc: s => { const b = new TextEncoder().encode(s); let bin = ''; b.forEach(x => bin += String.fromCharCode(x)); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    dec: s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))); } };
  const FIELDS = ['title', 'icon', 'color', 'cat', 'kind', 'date', 'end', 'period', 'cal', 'yk', 'by', 'sm', 'sd', 'lm', 'ld', 'leap', 'nth', 'md', 'wk', 'mode', 'fmt', 'units', 'ex'];
  function packItem(it, inc) { const o = {}; FIELDS.forEach(k => { if (it[k] !== undefined && it[k] !== '' ) o[k] = it[k]; }); if (inc.memo && it.memo) o.memo = it.memo; if (inc.check && it.checks && it.checks.length) o.checks = it.checks.map(c => ({ t: c.t, done: false })); if (inc.links && it.links && it.links.length) o.links = it.links; if (inc.alarm) o.al = it.al; return o; }
  function shareUrl(items, inc, g) { const p = { v: 1, items: items.map(it => packItem(it, inc)) }; if (g) p.g = { name: g.name, icon: g.icon, color: g.color }; return location.origin + location.pathname + '#s=' + b64.enc(JSON.stringify(p)); }
  function shareText(items) { const T0 = today(); return items.map(it => { const inf = info(it, T0); return `${it.icon || ''} ${it.title} ${inf.main} (${dateLabel(it, inf)})`.trim(); }).join('\n'); }
  function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}<div class="acts end"><button type="button" class="btn line" data-a="closeM">✕</button></div></div>`; m.hidden = false; }
  function closeM() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
  let SH = null;
  function openShare(items, g) {
    SH = { items, g, inc: { memo: false, check: false, links: false, alarm: false } };
    modal(`<h3>${esc(T.shareTitle)}</h3><p class="lb">${esc(T.shareInc)}</p><div class="exs">${[['memo', T.shMemo], ['check', T.shCheck], ['links', T.shLinks], ['alarm', T.shAlarm]].map(([k, l]) => `<label class="ck"><input type="checkbox" data-sh="${k}"> ${esc(l)}</label>`).join('')}</div>
      <div class="sbtns"><button type="button" class="btn" data-a="shLink">${esc(T.shLink)}</button><button type="button" class="btn line" data-a="shText">${esc(T.shText)}</button><button type="button" class="btn line" data-a="shCal">${esc(T.shCal)}</button>${items.length === 1 ? `<button type="button" class="btn line" data-a="cardItem">${esc(T.shCard)}</button>` : ''}</div>
      <p class="note">${esc(T.shNote)}</p><p class="ok" id="shmsg"></p>`);
  }
  async function doShareText(text, url) {
    try { if (navigator.share) { await navigator.share(url ? { text, url } : { text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url ? text + '\n' + url : text); const m = $('#shmsg'); if (m) m.textContent = T.copied; } catch (e) { prompt('', url || text); }
  }
  let CALI = null;
  function openCal(items) {
    CALI = items;
    modal(`<h3>${esc(T.calTitle)}</h3><p class="hint">${esc(T.calHint)}</p><label class="ck"><input type="checkbox" id="calmemo" checked> ${esc(T.calMemo)}</label>
      ${items.some(it => it.kind === 'yearly' && it.cal === 'lunar') ? `<p class="note">${esc(T.calYears)}</p>` : ''}
      <div class="sbtns"><button type="button" class="btn" data-a="calGet">${esc(T.calGet)}</button></div><p class="note">${esc(T.calNote)}</p>`);
  }

  /* ---------- 이미지 카드 ---------- */
  function drawCard(it) {
    const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    const col = it.color || '#3b6fd8'; const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, col); gr.addColorStop(1, shade(col, -0.35)); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.arc(W * 0.85, H * 0.15, 260, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(W * 0.1, H * 0.9, 220, 0, Math.PI * 2); g.fill();
    const ff = LANG === 'ja' ? '"Noto Sans JP","Hiragino Sans",sans-serif' : '"Noto Sans KR","Apple SD Gothic Neo",sans-serif';
    const inf = info(it); g.textAlign = 'center'; g.fillStyle = '#fff';
    g.font = `200px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.fillText(it.icon || '🗓️', W / 2, 400);
    const fit = (txt, wgt, max, w) => { let s = max; do { g.font = `${wgt} ${s}px ${ff}`; s -= 4; } while (g.measureText(txt).width > w && s > 30); };
    fit(it.title, '700', 84, W - 140); g.fillText(it.title, W / 2, 580);
    fit(inf.main, '800', 230, W - 120); g.fillText(inf.main, W / 2, 860);
    const ex = extras(it, inf); g.font = `500 46px ${ff}`; g.globalAlpha = .92; g.fillText(dateLabel(it, inf), W / 2, 980); if (ex[0]) { g.font = `500 40px ${ff}`; g.fillText(ex[0], W / 2, 1050); }
    g.globalAlpha = .7; g.font = `500 32px ${ff}`; g.fillText(T.cardFoot, W / 2, H - 70); g.globalAlpha = 1;
    return cv;
  }
  function shade(hex, k) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, gg = (n >> 8) & 255, b = n & 255; const f = v => Math.max(0, Math.min(255, Math.round(v + (k < 0 ? v * k : (255 - v) * k)))); return '#' + [f(r), f(gg), f(b)].map(v => v.toString(16).padStart(2, '0')).join(''); }
  let CARD = null;
  function openCard(it) {
    CARD = it; const cv = drawCard(it); const url = cv.toDataURL('image/png');
    modal(`<h3>${esc(T.cardTitle)}</h3><img class="cardimg" src="${url}" alt=""><div class="sbtns"><button type="button" class="btn" data-a="cardSave">${esc(T.cardSave)}</button><button type="button" class="btn line" data-a="cardShare">${esc(T.cardShareBtn)}</button></div>`);
  }
  const cardBlob = it => new Promise(res => drawCard(it).toBlob(res, 'image/png'));

  /* ---------- 화면 전환 ---------- */
  function render() {
    clearInterval(timer);
    document.documentElement.dataset.big = S.set.big ? '1' : ''; document.documentElement.dataset.dark = S.set.dark ? '1' : '';
    let body = '';
    if (R.v === 'quick') body = quickView(); else if (R.v === 'edit' && E) body = editView(); else if (R.v === 'detail') body = detailView();
    else if (R.v === 'group') body = groupView(); else if (R.v === 'gedit' && E) body = gEditView(); else if (R.v === 'tools') body = toolsView();
    else if (R.v === 'settings') body = settingsView(); else if (R.v === 'import') body = importView(); else { R = { v: 'home' }; body = homeView(); }
    $('#app').innerHTML = header() + `<main class="wrap">${body}</main><footer class="foot">${esc(T.privacy)}</footer>`;
    if (R.v === 'detail') { tickCountdown(); timer = setInterval(tickCountdown, 1000); }
  }
  function nav(r, replace) { R = r; try { history[replace ? 'replaceState' : 'pushState']({ r }, '', location.pathname + location.search); } catch (e) { } render(); window.scrollTo(0, 0); }
  window.addEventListener('popstate', e => { R = (e.state && e.state.r) || { v: 'home' }; if ((R.v === 'edit' || R.v === 'gedit') && !E) R = { v: 'home' }; closeM(); render(); });
  function back() { if (history.state && history.length > 1) history.back(); else nav({ v: 'home' }, true); }
  const rerenderKeep = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };

  /* ---------- 이벤트 ---------- */
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.tagName === 'INPUT') return;
    const a = b.dataset.a;
    if (a === 'go') { e.preventDefault(); E = null; closeM(); nav({ v: b.dataset.v }); return; }
    if (a === 'back') { E = null; back(); return; }
    if (a === 'quick') { nav({ v: 'quick' }); return; }
    if (a === 'preset') { E = newItem(b.dataset.v); nav({ v: 'edit' }, true); return; }
    if (a === 'open') { nav({ v: 'detail', id: b.dataset.id }); return; }
    if (a === 'openG') { nav({ v: 'group', id: b.dataset.id }); return; }
    if (a === 'cat') { UI.cat = b.dataset.v; rerenderKeep(); return; }
    if (a === 'pastFold') { UI.pastOpen = !UI.pastOpen; rerenderKeep(); return; }
    if (a === 'annAll') { UI.annAll = !UI.annAll; rerenderKeep(); return; }
    if (a === 'set') { const f = b.dataset.f, v = b.dataset.v;
      if (f.startsWith('s.')) { S.set[f.slice(2)] = v; save(); rerenderKeep(); return; }
      if (f === 'tdir') { TL.dir = v; rerenderKeep(); return; }
      E[f] = v; if (f === 'kind' && v === 'yearly' && E.cal === 'lunar') E.yk = E.yk || false; rerenderKeep(); return; }
    if (a === 'gset') { E[b.dataset.f] = b.dataset.v; rerenderKeep(); return; }
    if (a === 'addCheck') { E.checks.push({ t: '', done: false }); rerenderKeep(); const ins = document.querySelectorAll('[data-e^="checks."][type=text]'); ins[ins.length - 1] && ins[ins.length - 1].focus(); return; }
    if (a === 'rmCheck') { E.checks.splice(+b.dataset.i, 1); rerenderKeep(); return; }
    if (a === 'addLink') { E.links.push({ n: '', u: '' }); rerenderKeep(); return; }
    if (a === 'rmLink') { E.links.splice(+b.dataset.i, 1); rerenderKeep(); return; }
    if (a === 'saveItem') { saveItem(); return; }
    if (a === 'editItem') { const it = getItem(R.id); E = JSON.parse(JSON.stringify(it)); E.checks = E.checks || []; E.links = E.links || []; E.al = E.al || { d1: 1, d0: 1, time: '09:00' }; E.ex = E.ex || {}; E.units = E.units || {}; E._groups = S.groups.filter(g => g.items.includes(it.id)).map(g => g.id); nav({ v: 'edit' }); return; }
    if (a === 'delItem') { if (!confirm(T.delConfirm)) return; const id = E.id; S.items = S.items.filter(x => x.id !== id); S.groups.forEach(g => g.items = g.items.filter(x => x !== id)); S.pins = S.pins.filter(k => k !== 'i:' + id); save(); E = null; nav({ v: 'home' }, true); return; }
    if (a === 'pin') { const k = b.dataset.k; if (S.pins.includes(k)) S.pins = S.pins.filter(x => x !== k); else { if (S.pins.length >= MAXPIN) { alert(T.pinMax); return; } S.pins.push(k); } save(); rerenderKeep(); return; }
    if (a === 'newG') { E = { id: uid(), name: '', icon: '🗂️', color: '#3b6fd8', items: [], byMonth: false, _new: true }; nav({ v: 'gedit' }); return; }
    if (a === 'editG') { E = JSON.parse(JSON.stringify(getGroup(R.id))); nav({ v: 'gedit' }); return; }
    if (a === 'saveG') { if (!E.name.trim()) { $('#err').textContent = T.needTitle; return; } const g = Object.assign({}, E); const isNew = g._new; delete g._new; g.name = g.name.trim(); if (isNew) S.groups.push(g); else S.groups[S.groups.findIndex(x => x.id === g.id)] = g; save(); E = null; nav({ v: 'group', id: g.id }, true); return; }
    if (a === 'delG') { if (!confirm(T.gDelConfirm)) return; S.groups = S.groups.filter(x => x.id !== E.id); S.pins = S.pins.filter(k => k !== 'g:' + E.id); save(); E = null; nav({ v: 'home' }, true); return; }
    if (a === 'gMore') { UI.gMore[R.id] = !UI.gMore[R.id]; rerenderKeep(); return; }
    if (a === 'gPast') { UI.gPast[R.id] = !UI.gPast[R.id]; rerenderKeep(); return; }
    if (a === 'calItem') { openCal([getItem(R.id)]); return; }
    if (a === 'calGroup') { const g = getGroup(R.id); openCal(g.items.map(getItem).filter(Boolean)); return; }
    if (a === 'calGet') { const memo = $('#calmemo').checked; const ics = buildIcs(CALI, memo); const nm = CALI.length === 1 ? CALI[0].title : (getGroup(R.id) || {}).name; download(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), safeName(nm) + '.ics'); return; }
    if (a === 'shareItem') { openShare([getItem(R.id)]); return; }
    if (a === 'shareGroup') { const g = getGroup(R.id); openShare(g.items.map(getItem).filter(Boolean), g); return; }
    if (a === 'shLink') { const url = shareUrl(SH.items, SH.inc, SH.g); await doShareText(SH.g ? `${SH.g.icon || ''} ${SH.g.name}` : shareText(SH.items), url); return; }
    if (a === 'shText') { await doShareText(shareText(SH.items)); return; }
    if (a === 'shCal') { const its = SH.items.map(it => { const c = Object.assign({}, it); if (!SH.inc.alarm) c.al = {}; if (!SH.inc.memo) c.memo = ''; if (!SH.inc.links) c.links = []; if (!SH.inc.check) c.checks = []; return c; }); const ics = buildIcs(its, true); await shareFile(new Blob([ics], { type: 'text/calendar' }), safeName(SH.g ? SH.g.name : SH.items[0].title) + '.ics'); return; }
    if (a === 'cardItem') { openCard(getItem(R.id)); return; }
    if (a === 'cardSave') { download(await cardBlob(CARD), safeName(CARD.title) + '.png'); return; }
    if (a === 'cardShare') { await shareFile(await cardBlob(CARD), safeName(CARD.title) + '.png'); return; }
    if (a === 'closeM') { closeM(); return; }
    if (a === 'pasteGo' || a === 'pasteClip') { let txt = ($('#pasteIn') || {}).value || ''; if (a === 'pasteClip') { try { txt = await navigator.clipboard.readText(); const pi = $('#pasteIn'); if (pi) pi.value = txt; } catch (x) { } } const p = parseShare(txt); if (!p) { $('#perr').textContent = T.pasteBad; return; } IMP = p; nav({ v: 'import' }); return; }
    if (a === 'copyImp') { try { await navigator.clipboard.writeText(IMP.url); $('#cpmsg').textContent = T.impCopied; } catch (x) { prompt('', IMP.url); } return; }
    if (a === 'doImport') { const ids = IMP.items.map(it => { const n = Object.assign({ checks: [], links: [], memo: '', al: { d1: 1, d0: 1, time: '09:00' }, ex: {}, units: {} }, it, { id: uid() }); S.items.push(n); return n.id; }); if (IMP.g) S.groups.push({ id: uid(), name: IMP.g.name || T.groups, icon: IMP.g.icon || '🗂️', color: IMP.g.color || '#3b6fd8', items: ids.slice(0, MAXG), byMonth: false }); save(); const n = ids.length; IMP = null; nav({ v: 'home' }, true); setTimeout(() => alert(T.impDone(n)), 50); return; }
    if (a === 'export') { const data = JSON.stringify({ app: 'free-dday', v: 1, items: S.items, groups: S.groups, pins: S.pins, set: S.set }, null, 1); const d = D.iso(today()); download(new Blob([data], { type: 'application/json' }), `D-day_${d}.json`); return; }
    if (a === 'resetAll') { if (!confirm(T.resetConfirm)) return; S = defState(); save(); nav({ v: 'home' }, true); return; }
  });
  document.getElementById('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeM(); });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'q') { UI.q = t.value; const pos = t.selectionStart; render(); const q = $('#q'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) { } } return; }
    if (t.dataset.e && E) { const v = t.type === 'checkbox' ? t.checked : t.value; setPath(E, t.dataset.e, v); if (t.dataset.re) { rerenderKeep(); return; } const pv = $('#pv'); if (pv) pv.textContent = previewText(Object.assign({}, normalizeCopy(E))); return; }
    if (t.dataset.g && E) { E[t.dataset.g] = t.value; return; }
    if (t.dataset.gi && E) { if (t.checked) { if (E.items.length >= MAXG) { t.checked = false; $('#err').textContent = T.gMax; return; } E.items.push(t.dataset.gi); } else E.items = E.items.filter(x => x !== t.dataset.gi); $('#gcnt').textContent = E.items.length + '/' + MAXG; return; }
    if (t.dataset.eg && E) { E._groups = E._groups || []; if (t.checked) E._groups.push(t.dataset.eg); else E._groups = E._groups.filter(x => x !== t.dataset.eg); return; }
    if (t.dataset.t) { TL[t.dataset.t] = t.type === 'checkbox' ? t.checked : t.value; const ae = document.activeElement && document.activeElement.dataset.t; render(); if (ae) { const el = document.querySelector(`[data-t="${ae}"]`); if (el && el.type !== 'checkbox' && el.type !== 'date') { el.focus(); } } return; }
    if (t.dataset.s) { const v = t.type === 'checkbox' ? t.checked : t.value; if (t.dataset.s.startsWith('units.')) S.set.units[t.dataset.s.slice(6)] = v ? 1 : 0; else S.set[t.dataset.s] = v; save(); rerenderKeep(); return; }
    if (t.dataset.sh && SH) { SH.inc[t.dataset.sh] = t.checked; return; }
    if (t.dataset.a2 === 'tick') { const it = getItem(R.id); it.checks[+t.dataset.i].done = t.checked; save(); rerenderKeep(); return; }
    if (t.dataset.a2 === 'byMonth') { const g = getGroup(R.id); g.byMonth = t.checked; save(); rerenderKeep(); return; }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.tagName === 'SELECT' && t.dataset.e && E) { setPath(E, t.dataset.e, t.value); const pv = $('#pv'); if (pv) pv.textContent = previewText(normalizeCopy(E)); }
    if (t.id === 'impf' && t.files[0]) {
      const r = new FileReader(); r.onload = () => { try { const j = JSON.parse(r.result); if (!j || !Array.isArray(j.items)) throw 0; const add = confirm(T.importAsk(j.items.length));
        if (add) { const map = {}; j.items.forEach(it => { const n = Object.assign({}, it, { id: uid() }); map[it.id] = n.id; S.items.push(n); }); (j.groups || []).forEach(g => S.groups.push(Object.assign({}, g, { id: uid(), items: (g.items || []).map(x => map[x]).filter(Boolean) }))); }
        else { S = Object.assign(defState(), j, { set: Object.assign(defSet(), j.set || {}) }); }
        save(); nav({ v: 'home' }, true); } catch (x) { alert(T.importBad); } }; r.readAsText(t.files[0]); t.value = '';
    }
  });
  function normalizeCopy(it) { return normalize(JSON.parse(JSON.stringify(it))); }

  /* ---------- 시작 ---------- */
  function parseShare(text) {
    const m = /#s=([A-Za-z0-9_-]+)/.exec(String(text || '')); if (!m) return null;
    try { const p = JSON.parse(b64.dec(m[1])); if (!p || !Array.isArray(p.items)) return null; return { items: p.items.slice(0, 200).map(it => Object.assign({ id: uid() }, it)), g: p.g, url: location.origin + location.pathname + '#s=' + m[1] }; } catch (e) { return null; }
  }
  function readHash() {
    if (!/#s=/.test(location.hash)) return false;
    IMP = parseShare(location.hash);
    try { history.replaceState({ r: { v: 'home' } }, '', location.pathname + location.search); } catch (e) { }
    R = { v: 'import' }; return true;
  }
  if (!readHash()) { try { history.replaceState({ r: R }, '', location.pathname + location.search); } catch (e) { } }
  window.addEventListener('hashchange', () => { if (readHash()) { closeM(); render(); window.scrollTo(0, 0); } });
  render();
  // 날짜가 바뀌면 다시 계산
  let lastDay = today(); setInterval(() => { const t = today(); if (t !== lastDay) { lastDay = t; if (R.v !== 'edit' && R.v !== 'gedit') rerenderKeep(); } }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== lastDay) { lastDay = today(); if (R.v !== 'edit' && R.v !== 'gedit') rerenderKeep(); } });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register(BASE + 'sw.js').catch(() => { });
  window.__dd = { get S() { return S; }, info, buildIcs, shareUrl, D };
})();
