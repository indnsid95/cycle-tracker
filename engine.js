/* Cycle maths, import, export and merging. No page code here, so it can be tested on its own. */
(function (root) {
'use strict';
const DAY = 864e5;
const num = s => { const [a, b, c] = s.split('-').map(Number); return Date.UTC(a, b - 1, c) / DAY; };
const str = n => new Date(n * DAY).toISOString().slice(0, 10);
const KEY = /^(19[7-9]\d|20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const isDay = k => KEY.test(k) && str(num(k)) === k;
const pl = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const median = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

const FLOW = ['None', 'Spotting', 'Light', 'Medium', 'Heavy'];
const DEFAULTS = { cycle: 28, period: 5, mode: 'track', fert: true, hide: [], tags: [], hideTags: [], meds: [], rem: [], color: 'red', tunit: 'F', wunit: 'lb', lmp: '', setup: false, t: 0 };

/* ---- saved data: keep only what the app understands ---- */
const txt = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const list = (v, n = 60, len = 40) => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, len)))].slice(0, n) : [];
const rng = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b ? v : null;
const one = (v, o) => o.includes(v) ? v : '';
function cleanDay(e) {
  if (!e || typeof e !== 'object') return null;
  const t = rng(e.t, 0, 1e14) || 0;
  if (e.del) return { del: true, t };
  const d = { flow: Math.round(rng(e.flow, 0, 4) || 0), sym: list(e.sym), mood: list(e.mood), meds: list(e.meds), notes: txt(e.notes, 5000), t };
  if (e.est) d.est = true;
  for (const [k, o] of [['sex', ['protected', 'unprotected', 'other']], ['opk', ['negative', 'positive']], ['ptest', ['negative', 'positive']], ['mucus', ['dry', 'sticky', 'creamy', 'watery', 'egg white']]]) { const v = one(e[k], o); if (v) d[k] = v; }
  for (const [k, a, b] of [['temp', 34, 42], ['weight', 20, 400], ['sleep', 0, 24], ['water', 0, 40], ['exmin', 0, 1440]]) { const v = rng(e[k], a, b); if (v != null) d[k] = v; }
  if (txt(e.ex, 60)) d.ex = txt(e.ex, 60);
  return d;
}
const isEmpty = d => !d || d.del || !(d.flow || d.sym.length || d.mood.length || d.meds.length || d.notes || d.sex || d.opk || d.ptest || d.mucus || d.temp != null || d.weight != null || d.sleep != null || d.water || d.ex || d.exmin);
function cleanCfg(c) {
  c = c && typeof c === 'object' ? c : {};
  return {
    cycle: Math.round(rng(c.cycle, 15, 90) || 28), period: Math.round(rng(c.period, 1, 14) || 5),
    mode: one(c.mode, ['track', 'conceive', 'pregnant', 'postpartum', 'peri', 'bc']) || 'track', fert: c.fert !== false,
    hide: list(c.hide), tags: list(c.tags), hideTags: list(c.hideTags), meds: list(c.meds, 30),
    rem: (Array.isArray(c.rem) ? c.rem : []).filter(r => r && txt(r.name, 60).trim() && isDay(r.date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)).slice(0, 30).map(r => ({ name: txt(r.name, 60), date: r.date, time: r.time, every: one(r.every, ['once', 'day', 'week', '4weeks']) || 'once' })),
    color: one(c.color, ['red', 'plum', 'rose', 'ocean', 'forest', 'ink']) || 'red', tunit: c.tunit === 'C' ? 'C' : 'F', wunit: c.wunit === 'kg' ? 'kg' : 'lb',
    lmp: isDay(c.lmp) ? c.lmp : '', setup: !!c.setup, t: rng(c.t, 0, 1e14) || 0
  };
}
function clean(s) {
  const o = { v: 2, days: {}, cfg: cleanCfg(s && s.cfg), wiped: rng(s && s.wiped, 0, 1e14) || 0 };
  for (const [k, e] of Object.entries(s && s.days || {})) { const d = isDay(k) && cleanDay(e); if (d && d.t >= o.wiped) o.days[k] = d; }
  return o;
}
/* newest edit of each day wins, so two phones can both add entries */
function merge(a, b) {
  a = clean(a); b = clean(b);
  const o = { v: 2, days: {}, cfg: b.cfg.t > a.cfg.t ? b.cfg : a.cfg, wiped: Math.max(a.wiped, b.wiped) };
  for (const k of new Set([...Object.keys(a.days), ...Object.keys(b.days)])) {
    const x = a.days[k], y = b.days[k], w = !x ? y : !y ? x : y.t > x.t ? y : x;
    if (w.t >= o.wiped) o.days[k] = w;
  }
  if (o.cfg.t < o.wiped) o.cfg = cleanCfg({ t: o.wiped });
  return o;
}

/* ---- periods and predictions ---- */
/* A period is a run of light-or-heavier days (gaps of up to 2 days allowed).
   Bleeding within 15 days of a start is treated as part of that cycle, not a new one. */
function periods(days) {
  const P = [];
  for (const n of Object.keys(days).filter(k => !days[k].del && days[k].flow > 1).map(num).sort((a, b) => a - b)) {
    const p = P[P.length - 1];
    if (p && n - p.end <= 3) { p.end = n; if (!days[str(n)].est) p.est = false; }
    else if (!p || n - p.start >= 15) P.push({ start: n, end: n, est: !!days[str(n)].est });
  }
  return P;
}
/* ovulation evidence inside one cycle: a positive test, else a lasting temperature rise */
function ovulation(days, from, to) {
  let pos = null;
  for (let n = from + 7; n < to; n++) if (days[str(n)]?.opk === 'positive') { pos = n; break; }
  if (pos != null) return { day: pos + 1, by: 'test' };
  const T = [];
  for (let n = from + 4; n < to; n++) { const v = days[str(n)]?.temp; if (v != null && !days[str(n)].del) T.push([n, v]); }
  for (let i = 6; i + 2 < T.length; i++) {
    const base = Math.max(...T.slice(i - 6, i).map(x => x[1])), s = T.slice(i, i + 3);
    if (s[2][0] - T[i - 6][0] <= 14 && s.every(x => x[1] > base + 0.04) && s[2][1] >= base + 0.19) return { day: s[0][0] - 1, by: 'temperature' };
  }
  return null;
}
function calc(days, cfg, T) {
  cfg = { ...DEFAULTS, ...cfg };
  const P = periods(days).filter(p => p.start <= T), max = cfg.mode === 'peri' ? 90 : 60;
  const cycles = P.slice(1).map((p, i) => ({ start: P[i].start, len: p.start - P[i].start, bleed: P[i].est ? null : P[i].end - P[i].start + 1, used: true }));
  for (const c of cycles) if (c.len > max) { c.used = false; c.why = 'long gap'; }
  const ok = cycles.filter(c => c.used).slice(-12);
  if (ok.length >= 3) { const m = median(ok.map(c => c.len)); for (const c of cycles) if (c.used && c.len > m * 1.65) { c.used = false; c.why = 'maybe a missed period'; } }
  const good = cycles.filter(c => c.used).slice(-12), len = good.map(c => c.len);
  /* recent cycles count more; the usual length she typed counts as part of one cycle */
  let w = 1, sw = 0.7, sx = 0.7 * cfg.cycle;
  for (let i = len.length - 1; i >= 0; i--) { sx += w * len[i]; sw += w; w *= 0.9; }
  const Lx = sx / sw, L = Math.round(Lx);
  const sd = Math.sqrt((2 * 9 + len.reduce((s, x) => s + (x - Lx) ** 2, 0)) / (2 + len.length));
  let spread = Math.min(10, Math.max(1, Math.round(1.35 * sd)));
  const luteal = [];
  for (const c of good) { const o = ovulation(days, c.start, c.start + c.len); if (o) { c.ov = o.day; const l = c.start + c.len - o.day; if (l >= 9 && l <= 17) luteal.push(l); } else c.ov = null; }
  const lut = luteal.length ? Math.round((14 * 2 + luteal.reduce((a, b) => a + b, 0)) / (2 + luteal.length)) : 14;
  const fin = P.filter(p => !p.est && T - p.end > 3).slice(-6).map(p => p.end - p.start + 1), B = fin.length ? Math.max(1, Math.round(mean(fin))) : cfg.period;
  const last = P[P.length - 1] || null;
  const r = { T, periods: P, cycles, good, L, B, last, lut, exp: new Set, fert: new Set, ovs: new Set, avg: len.length ? mean(len) : null, min: Math.min(...len), max: Math.max(...len), predicts: false, showFert: cfg.fert && ['track', 'conceive', 'peri'].includes(cfg.mode) };
  const addFert = ov => { if (r.showFert) { for (let i = 5; i >= 0; i--) r.fert.add(ov - i); r.ovs.add(ov); } };
  for (const c of cycles) if (c.used) addFert(c.ov || c.start + c.len - lut);
  if (last) { r.day = T - last.start + 1; r.on = last.est ? T <= last.end : T - last.end <= 1; }
  if (last && T - last.start <= max + 30 && !['pregnant', 'postpartum'].includes(cfg.mode)) {
    r.predicts = true;
    let due = last.start + L;
    const now = ovulation(days, last.start, T + 1);
    if (now) { r.ovSeen = now; due = now.day + lut; spread = Math.min(spread, 3); }
    r.due = due; r.spread = spread; r.ov = now ? now.day : due - lut; r.first = Math.max(due, T); r.late = Math.max(0, T - due);
    addFert(r.ov);
    r.starts = [];
    for (let k = 0; k < 6; k++) { const s = r.first + k * L; r.starts.push(s); for (let i = 0; i < B; i++) r.exp.add(s + i); if (k) addFert(s - lut); }
    if (r.on) for (let i = 0; i < B; i++) if (last.start + i > T) r.exp.add(last.start + i);
  }
  if (last) r.phase = r.on ? 'period' : !r.predicts ? '' : !r.showFert ? '' : T < r.ov - 5 ? 'early' : T <= r.ov ? 'fertile' : 'late';
  return r;
}
/* pregnancy weeks from the first day of the last period */
function pregnancy(lmp, T) { const a = num(lmp), d = T - a; return { weeks: Math.floor(d / 7), days: d % 7, due: a + 280, left: a + 280 - T, valid: d >= 0 && d <= 308 }; }
/* patterns worth raising with a doctor, from her own entries */
function flags(c, cfg, days) {
  const f = [], rec = c.cycles.slice(-6), usual = !['pregnant', 'postpartum', 'bc'].includes(cfg.mode);
  if (usual) {
    const s = rec.filter(x => x.len < 21).length, l = rec.filter(x => x.len > 35 && x.used).length;
    if (s >= 2) f.push(`${s} of your last ${rec.length} cycles were shorter than 21 days.`);
    if (l >= 2) f.push(`${l} of your last ${rec.length} cycles were longer than 35 days.`);
    if (c.last && c.T - c.last.start >= 90) f.push('No period has been logged for 3 months or more.');
  }
  const b = c.periods.slice(-6).filter(p => !p.est && p.end - p.start + 1 > 7).length;
  if (b) f.push(`${pl(b, 'recent period')} lasted more than 7 days.`);
  if (cfg.mode === 'pregnant') { for (let n = c.T - 14; n <= c.T; n++) if (days[str(n)]?.flow) { f.push('You logged bleeding while pregnant. Call your doctor or midwife today, or get urgent care if it is heavy or painful.'); break; } }
  return f;
}
function streak(days, T) { let n = 0, d = isEmpty(days[str(T)]) ? T - 1 : T; while (!isEmpty(days[str(d)])) { n++; d--; } return n; }

/* ---- reading other apps' files ---- */
const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const DRE = /(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})|(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?!\d)|\b([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})|(\d{1,2})(?:st|nd|rd|th)?[ -]([a-z]{3,9})\.?,?[ -](\d{4})/gi;
function dates(l, df, T) {
  const o = [];
  for (const m of l.matchAll(DRE)) {
    let y, a, b;
    if (m[1]) [y, a, b] = [m[1], m[2], m[3]];
    else if (m[4]) { [a, b] = df ? [m[5], m[4]] : [m[4], m[5]]; y = m[6].length === 2 ? '20' + m[6] : m[6]; }
    else if (m[7]) [y, a, b] = [m[9], MON.indexOf(m[7].slice(0, 3).toLowerCase()) + 1, m[8]];
    else [y, a, b] = [m[12], MON.indexOf(m[11].slice(0, 3).toLowerCase()) + 1, m[10]];
    const k = `${y}-${String(+a).padStart(2, '0')}-${String(+b).padStart(2, '0')}`;
    if (isDay(k) && num(k) <= T) o.push(num(k));
  }
  return o;
}
const level = t => /heavy/i.test(t) ? 4 : /medium|moderate|normal/i.test(t) ? 3 : /light/i.test(t) ? 2 : /spot/i.test(t) ? 1 : 3;
function cells(l, sep) { const o = []; let c = '', q = false; for (const x of l) { if (x === '"') q = !q; else if (x === sep && !q) { o.push(c.trim()); c = ''; } else c += x; } o.push(c.trim()); return o; }
/* typed dates may leave the year out: use the latest one that is not in the future */
function withYear(t, order, T) {
  const Y = new Date(T * DAY).getUTCFullYear();
  const iso = (a, b) => { for (let y = Y; y > Y - 5; y--) { const k = `${y}-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`; if (isDay(k) && num(k) <= T) return k; } return ''; };
  return t.split(/\r?\n/).map(l => l.match(DRE) ? l : l
    .replace(/\b(\d{1,2})[\/.-](\d{1,2})\b/g, (m, a, b) => { let [x, y] = order === 'd' ? [+b, +a] : [+a, +b]; if (x > 12 && y < 13) [x, y] = [y, x]; return x && x < 13 && y && y < 32 ? iso(x, y) : m; })
    .replace(/\b([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?\b/gi, (m, w, b) => { const i = MON.indexOf(w.slice(0, 3).toLowerCase()); return i < 0 ? m : iso(i + 1, +b); })).join('\n');
}
function parse(text, order, B, T) {
  const L = text.replace(/^\ufeff/, '').split(/\r?\n/).filter(l => l.trim()), out = new Map, no = /^(0|no|none|false|n\/a|null|-|)$/i, W = /period|flow|bleed|menstru|spotting/i;
  let df = order === 'd', note = '';
  const prs = [...text.matchAll(/(?:^|\D)(\d{1,2})[-\/.](\d{1,2})[-\/.](?:\d{4}|\d{2})(?!\d)/g)];
  if (prs.some(m => +m[1] > 12 && +m[2] <= 12) && !prs.some(m => +m[2] > 12)) df = true; else if (prs.some(m => +m[2] > 12 && +m[1] <= 12) && !prs.some(m => +m[1] > 12)) df = false;
  if (prs.length && df !== (order === 'd')) note = ` Dates were read ${df ? 'day' : 'month'} first.`;
  const D = l => dates(l, df, T);
  const hi = L.findIndex(l => !D(l).length && /[,;\t]/.test(l) && /date|day|start|period|flow/i.test(l)), hl = hi < 0 ? '' : L[hi];
  const sep = [',', ';', '\t'].sort((a, b) => hl.split(b).length - hl.split(a).length)[0], H = hl ? cells(hl, sep) : [];
  const col = f => H.findIndex(f);
  const fc = col(h => W.test(h) && !/start|begin|end|length|date|days|duration|predict/i.test(h)), sc = col(h => /start|begin/i.test(h)), ec = col(h => /\bend|finish/i.test(h)), lc = col(h => /length|duration|days/i.test(h) && /period|bleed|menstru/i.test(h)), dc = col(h => /date|^day$/i.test(h));
  const body = L.slice(hi + 1), words = fc < 0 && sc < 0 && body.some(l => W.test(l));
  const put = (n, f) => { if (n <= T) out.set(n, Math.max(f, out.get(n) || 0)); }, range = (a, b, f) => { for (let n = a; n <= b; n++) put(n, f); };
  let open = null, lone = [], cut = 0;
  for (const l of body) {
    if (fc < 0 && /predict|expected|forecast/i.test(l)) continue;
    const C = H.length ? cells(l, sep) : [];
    if (fc >= 0 && no.test(C[fc] || '')) continue;
    if (words && !W.test(l)) continue;
    const f = level(fc >= 0 ? C[fc] : l); let a, b;
    if (sc >= 0) { a = D(C[sc] || '')[0]; b = ec >= 0 ? D(C[ec] || '')[0] : undefined; }
    else if (fc >= 0) a = D(dc >= 0 ? C[dc] || '' : l)[0];
    else { const d = D(l); a = d[0]; b = d.length === 2 ? d[1] : undefined; if (d.length > 2) { lone.push(...d); continue; } }
    if (a == null) continue;
    if (words && b == null) {
      if (/\b(end|ended|stop|stopped)\b/i.test(l)) { if (open != null && a >= open && a - open <= 14) range(open, a, 3); open = null; continue; }
      if (/\b(start|started|began|begin)\b/i.test(l)) { if (open != null) lone.push(open); open = a; continue; }
    }
    const len = lc >= 0 ? parseInt(C[lc]) : 0;
    if (b != null && b >= a && b - a <= 14) range(a, b, f);
    else if (len > 0 && len <= 14) range(a, a + len - 1, f);
    else if (sc >= 0) lone.push(a);
    else if (fc >= 0 || words) put(a, f);
    else { lone.push(a); if (b != null) lone.push(b); }
  }
  if (open != null) lone.push(open);
  lone = [...new Set(lone)].sort((x, y) => x - y);
  const daily = lone.some((n, i) => i && n - lone[i - 1] === 1);
  for (const n of lone) { if (daily) put(n, 3); else if (!out.has(n)) { cut++; for (let i = 0; i < B; i++) if (n + i <= T && !out.has(n + i)) out.set(n + i, 3); } }
  return { out, note: note + (cut ? ` ${pl(cut, 'period')} had no end date, so ${pl(B, 'day')} ${cut === 1 ? 'was' : 'each were'} filled in.` : '') };
}
/* one piece of Apple Health's export.xml */
function healthChunk(t, out, T) {
  for (const m of t.matchAll(/<Record[^>]*HKCategoryTypeIdentifierMenstrualFlow[^>]*>/g)) {
    const d = /startDate="(\d{4}-\d\d-\d\d)/.exec(m[0]), v = (/ value="([^"]*)"/.exec(m[0]) || [])[1] || '';
    if (d && isDay(d[1]) && !/None$/.test(v) && num(d[1]) <= T) { const n = num(d[1]); out.set(n, Math.max(level(v), out.get(n) || 0)); }
  }
}

/* ---- writing files ---- */
function csv(days, cfg) {
  const q = v => { v = String(v ?? '').replace(/\r?\n/g, ' '); if (/^[=+\-@\t]/.test(v) && isNaN(v)) v = "'" + v; return /[",;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const H = ['Date', 'Period flow', 'Symptoms', 'Mood', 'Sex', 'Temperature ' + cfg.tunit, 'Ovulation test', 'Cervical mucus', 'Pregnancy test', 'Weight ' + cfg.wunit, 'Sleep hours', 'Water glasses', 'Exercise', 'Exercise minutes', 'Medication', 'Notes'];
  const R = Object.keys(days).filter(k => !isEmpty(days[k])).sort().map(k => { const d = days[k]; return [k, FLOW[d.flow], d.sym.join('; '), d.mood.join('; '), d.sex, showTemp(d.temp, cfg.tunit), d.opk, d.mucus, d.ptest, showWeight(d.weight, cfg.wunit), d.sleep, d.water, d.ex, d.exmin, d.meds.join('; '), d.notes].map(q).join(','); });
  return '\ufeff' + [H.join(','), ...R].join('\r\n');
}
const showTemp = (c, u) => c == null ? '' : +(u === 'F' ? c * 9 / 5 + 32 : c).toFixed(2), readTemp = (v, u) => +(u === 'F' ? (v - 32) * 5 / 9 : v).toFixed(4);
const showWeight = (k, u) => k == null ? '' : +(u === 'lb' ? k / 0.45359237 : k).toFixed(1), readWeight = (v, u) => +(u === 'lb' ? v * 0.45359237 : v).toFixed(4);
/* calendar file with alerts, for the phone's own calendar */
function ics(c, cfg, opt, stamp) {
  const e = s => String(s).replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n'), d8 = n => str(n).replace(/-/g, '');
  const o = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cycle tracker//EN', 'CALSCALE:GREGORIAN'];
  const day = (id, n, title, hrs) => o.push('BEGIN:VEVENT', `UID:${id}-${d8(n)}@cycle-tracker`, 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + d8(n), 'DTEND;VALUE=DATE:' + d8(n + 1), 'SUMMARY:' + e(title), 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(title), 'TRIGGER:' + hrs, 'END:VALARM', 'END:VEVENT');
  if (c.predicts) c.starts.slice(0, 3).forEach((s, i) => {
    if (opt.period && s > c.T) day('period', s, 'Period expected', '-P1DT15H'); /* 9 am, two days before */
    if (opt.late && s >= c.T) day('late', s + 3, 'Period late? Log it', 'PT9H');
    if (opt.fertile && c.showFert) { const f = (i ? s - c.lut : c.ov) - 5; if (f > c.T) day('fertile', f, 'Fertile days may start', 'PT9H'); }
  });
  cfg.rem.forEach((r, i) => o.push('BEGIN:VEVENT', `UID:reminder-${i}-${r.date}@cycle-tracker`, 'DTSTAMP:' + stamp, `DTSTART:${r.date.replace(/-/g, '')}T${r.time.replace(':', '')}00`, 'DURATION:PT5M', ...(r.every === 'once' ? [] : ['RRULE:FREQ=' + { day: 'DAILY', week: 'WEEKLY', '4weeks': 'WEEKLY;INTERVAL=4' }[r.every]]), 'SUMMARY:' + e(r.name), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(r.name), 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT'));
  o.push('END:VCALENDAR');
  return { text: o.join('\r\n') + '\r\n', count: o.filter(x => x === 'BEGIN:VEVENT').length };
}
root.Engine = { DAY, num, str, isDay, pl, mean, FLOW, DEFAULTS, cleanDay, cleanCfg, clean, merge, isEmpty, periods, ovulation, calc, pregnancy, flags, streak, withYear, parse, healthChunk, csv, showTemp, readTemp, showWeight, readWeight, ics };
if (typeof module !== 'undefined') module.exports = root.Engine;
})(typeof self !== 'undefined' ? self : globalThis);
