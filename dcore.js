/* D-day 날짜 계산 (브라우저·node 공용) */
(function (root) {
  'use strict';
  const DAY = 864e5;
  const dn = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY);           // 날짜 → 일 번호
  const fromDn = n => { const t = new Date(n * DAY); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
  const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();            // 그달 날짜 수
  const dow = n => (new Date(n * DAY).getUTCDay());                            // 0=일
  const parse = s => { if (!s) return null; const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s)); if (!m) return null; const y = +m[1], mo = +m[2], d = +m[3]; if (mo < 1 || mo > 12 || d < 1 || d > dim(y, mo)) return null; return dn(y, mo, d); };
  const iso = n => { const o = fromDn(n); return o.y + '-' + String(o.m).padStart(2, '0') + '-' + String(o.d).padStart(2, '0'); };
  const todayDn = (now) => { const t = now || new Date(); return dn(t.getFullYear(), t.getMonth() + 1, t.getDate()); };
  const addMonthsDn = (n, k) => { const o = fromDn(n); let y = o.y, m = o.m + k; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; return dn(y, m, Math.min(o.d, dim(y, m))); };
  const addYearsDn = (n, k) => addMonthsDn(n, 12 * k);

  /* a ≤ b 사이를 년·개월·주·일로 나눔 (units: {y,m,w}) */
  function breakdown(a, b, units) {
    let y = 0, mo = 0, w = 0, cur = a;
    if (units.y) { while (addYearsDn(a, y + 1) <= b) y++; cur = addYearsDn(a, y); }
    if (units.m) { const base = cur; while (addMonthsDn(base, mo + 1) <= b) mo++; cur = addMonthsDn(base, mo); }
    let days = b - cur;
    if (units.w) { w = Math.floor(days / 7); days -= w * 7; }
    return { y, m: mo, w, d: days };
  }

  /* 음력 → 양력 (한국 음력, klc.js). 없는 날이면 29일로, 윤달은 평달 기준 */
  function lunarToSolar(ly, lm, ld, leap) {
    const K = root.KoreanLunarCalendar; if (!K) return null;
    const k = new K();
    if (leap && k.setLunarDate(ly, lm, ld, true)) { const s = k.getSolarCalendar(); return dn(s.year, s.month, s.day); }
    for (let d = ld; d >= Math.min(ld, 28); d--) { if (k.setLunarDate(ly, lm, d, false)) { const s = k.getSolarCalendar(); return dn(s.year, s.month, s.day); } }
    return null;
  }
  function solarToLunar(n) {
    const K = root.KoreanLunarCalendar; if (!K) return null;
    const o = fromDn(n), k = new K(); if (!k.setSolarDate(o.y, o.m, o.d)) return null;
    const l = k.getLunarCalendar(); return { y: l.year, m: l.month, d: l.day, leap: !!l.intercalation };
  }

  /* 매년 반복: 기준 년도에서 그해 날짜 */
  function yearlyIn(it, Y, feb29) {
    if (it.cal === 'lunar') return lunarToSolar(Y, it.lm, it.ld, false);
    let m = it.sm, d = it.sd;
    if (m === 2 && d === 29 && dim(Y, 2) < 29) { if (feb29 === 'mar1') { m = 3; d = 1; } else d = 28; }
    return dn(Y, m, Math.min(d, dim(Y, m)));
  }
  /* 매월 반복: 그달 날짜 (주말 이동) */
  function monthlyIn(it, y, m) {
    const d = it.md === 'last' ? dim(y, m) : Math.min(+it.md || 1, dim(y, m));
    let n = dn(y, m, d); const w = dow(n);
    if (it.wk === 'before') { if (w === 6) n -= 1; else if (w === 0) n -= 2; }
    else if (it.wk === 'after') { if (w === 6) n += 2; else if (w === 0) n += 1; }
    return n;
  }

  /* 상태 계산: 다음(또는 기준) 날짜, 몇 번째, 기간 진행 */
  function status(it, T, opt) {
    opt = opt || {};
    const r = { kind: it.kind, target: null, nth: null, period: null };
    if (it.kind === 'yearly') {
      const t = fromDn(T);
      let best = null, bestY = null;
      for (const Y of [t.y - 1, t.y, t.y + 1, t.y + 2]) {
        const n = yearlyIn(it, Y, opt.feb29); if (n == null) continue;
        if (n >= T && (best == null || n < best)) { best = n; bestY = Y; }
      }
      r.target = best;
      if (it.by) r.nth = bestY - (+it.by);                     // 그해가 몇 번째(만 나이·주년)
      r.occYear = bestY;
      return r;
    }
    if (it.kind === 'monthly') {
      const t = fromDn(T); let best = null;
      for (let k = -1; k <= 13 && best == null; k++) {
        let y = t.y, m = t.m + k; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1;
        const n = monthlyIn(it, y, m); if (n >= T) best = n;
      }
      r.target = best;
      // 올해 남은 횟수 (다음 것 포함)
      let cnt = 0; const t2 = fromDn(T);
      for (let m = 1; m <= 12; m++) { const n = monthlyIn(it, t2.y, m); if (n >= T && fromDn(n).y === t2.y) cnt++; }
      r.left = cnt;
      return r;
    }
    // once
    const s = parse(it.date); r.target = s;
    const e = it.end ? parse(it.end) : null;
    if (s != null && e != null && e >= s) {
      const total = e - s + 1;
      if (T < s) r.period = { phase: 'before', total };
      else if (T <= e) r.period = { phase: 'during', day: T - s + 1, total, left: e - T, pct: Math.round((T - s + 1) / total * 100) };
      else r.period = { phase: 'after', total, since: T - e };
      r.end = e;
    }
    return r;
  }

  /* 표시용 숫자: 세는 방법 반영. diff = target - today */
  function count(target, T, mode) {
    const diff = target - T;
    if (mode === 'today') return diff > 0 ? { sign: '-', n: diff + 1 } : { sign: '+', n: -diff + 1 };
    if (diff === 0) return { sign: '0', n: 0 };
    return diff > 0 ? { sign: '-', n: diff } : { sign: '+', n: -diff };
  }
  /* 글자 표기용 기간 (년·개월·주·일), 세는 방법 반영 */
  function span(target, T, mode, units) {
    if (target === T && mode !== 'today') return null;
    if (target > T) return breakdown(mode === 'today' ? T - 1 : T, target, units);
    return breakdown(target, mode === 'today' ? T + 1 : T, units);
  }
  /* 기념일 목록 */
  function anniversaries(start, mode, extra) {
    const list = [];
    const off = mode === 'today' ? -1 : 0;
    const days = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1500, 2000, 3000, 5000, 10000];
    for (const k of days) list.push({ type: 'd', k, n: start + k + off });
    for (let k = 1; k <= 10; k++) list.push({ type: 'y', k, n: addYearsDn(start, k) });
    for (const k of [15, 20, 25, 30]) list.push({ type: 'y', k, n: addYearsDn(start, k) });
    if (extra && extra.baby) list.push({ type: 'baby', k: 'dol', n: addYearsDn(start, 1) });
    list.sort((a, b) => a.n - b.n);
    return list;
  }
  /* 평일·주말 (오늘 다음 날 ~ 그날, 세는 방법 반영) */
  function weekParts(target, T, mode) {
    if (target <= T) return null;
    const a = mode === 'today' ? T : T + 1, b = target;
    let wd = 0, sat = 0, sun0 = dow(a) === 0 ? 1 : 0;
    for (let n = a; n <= b; n++) { const w = dow(n); if (w === 0 || w === 6) { if (w === 6) sat++; } else wd++; }
    return { weekdays: wd, weekends: sat + sun0 };
  }
  function ageOn(birthDn, onDn) { const b = fromDn(birthDn), o = fromDn(onDn); let a = o.y - b.y; if (o.m < b.m || (o.m === b.m && o.d < b.d)) a--; return a; }

  root.DDAY = { dn, fromDn, dim, dow, parse, iso, todayDn, addMonthsDn, addYearsDn, breakdown, lunarToSolar, solarToLunar, yearlyIn, monthlyIn, status, count, span, anniversaries, weekParts, ageOn };
})(typeof window !== 'undefined' ? window : globalThis);
