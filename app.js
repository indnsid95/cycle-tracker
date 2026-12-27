(() => {
'use strict';
const E = Engine, { num, str, pl, FLOW } = E, $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SYM = ['Cramps', 'Headache', 'Bloating', 'Tender breasts', 'Back pain', 'Acne', 'Fatigue', 'Nausea', 'Cravings', 'Poor sleep', 'Dizziness', 'Hot flashes', 'Night sweats', 'Constipation', 'Diarrhea', 'Ovulation pain', 'Discharge'];
const MOOD = ['Calm', 'Happy', 'Energetic', 'Loving', 'Irritable', 'Anxious', 'Sad', 'Stressed', 'Mood swings', 'Foggy'];
const TRACK = { symptoms: 'Symptoms', mood: 'Mood', sex: 'Sex', fertility: 'Fertility signs', meds: 'Medication and birth control', body: 'Weight, sleep and water', exercise: 'Exercise', notes: 'Diary' };
const MODES = { track: 'Tracking my cycle', conceive: 'Trying to get pregnant', pregnant: 'Pregnant', postpartum: 'Recently gave birth or breastfeeding', peri: 'Perimenopause', bc: 'Using hormonal birth control' };
const COLORS = { red: 'Pomegranate', plum: 'Plum', rose: 'Rose', ocean: 'Ocean', forest: 'Forest', ink: 'Charcoal' };
const EVERY = { once: 'Once', day: 'Every day', week: 'Every week', '4weeks': 'Every 4 weeks' };
const today = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / E.DAY; };
const fmt = (n, o = { month: 'short', day: 'numeric' }) => new Date(n * E.DAY).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
const full = { month: 'short', day: 'numeric', year: 'numeric' }, long = { weekday: 'long', month: 'long', day: 'numeric' };
const local = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } } };

/* ---- data ---- */
let S = load(), c, tab = 'today', view, yearView = false, sel = today(), seen = today(), toast = null, toastT = 0, found = null, q = '', qy = '', dirty = false, syncT = 0, syncing = false, syncState = '';
function load() { let r = null; try { r = JSON.parse(local.get('cycle-data')); } catch {} return E.clean(r); }
const setView = n => { const d = new Date(n * E.DAY); view = [d.getUTCFullYear(), d.getUTCMonth()]; }; setView(sel);
const day = k => { const d = S.days[k]; return d && !d.del ? d : null; };
function persist() { if (!local.set('cycle-data', JSON.stringify(S))) say('This phone is not letting the app save. Turn off private browsing or free up space, then try again.'); dirty = true; if (Google.active()) { clearTimeout(syncT); syncT = setTimeout(sync, 2500); } }
let tick = 0; const stamp = () => tick = Math.max(Date.now(), tick + 1, (S.wiped || 0) + 1);
function put(k, e) { const d = e && E.cleanDay({ ...e, t: stamp(), del: false }); S.days[k] = E.isEmpty(d) ? { del: true, t: tick } : d; }
function edit(k, f) { const e = JSON.parse(JSON.stringify(day(k) || E.cleanDay({}))); f(e); put(k, e); persist(); }
function cfg(o) { S.cfg = E.cleanCfg({ ...S.cfg, ...o, t: stamp() }); persist(); }
/* undo keeps the earlier version of just the days that changed */
function withUndo(msg, ks, f) { const old = ks.map(k => [k, day(k)]); f(); persist(); render(); say(msg, () => { for (const [k, d] of old) put(k, d); persist(); render(); say('Undone.'); }); }
function say(m, undo) { clearTimeout(toastT); toast = undo || null; $('note').hidden = !m; $('note').innerHTML = m ? `<div class="in"><span>${esc(m)}</span>${undo ? '<button data-act="undo">Undo</button>' : '<button data-act="hush">OK</button>'}</div>` : ''; if (m) toastT = setTimeout(() => { $('note').hidden = true; }, 12000); }

/* ---- shared pieces ---- */
const chip = (g, v, on, label) => `<button type="button" data-act="chip" data-g="${g}" data-v="${esc(v)}" aria-pressed="${!!on}">${esc(label ?? v)}</button>`;
const tags = () => [...SYM, ...S.cfg.tags].filter(x => !S.cfg.hideTags.includes(x));
const shows = k => !S.cfg.hide.includes(k);
const PH = { period: '', early: 'Before your fertile days, energy often builds as bleeding ends.', fertile: 'You are in your estimated fertile days.', late: 'Fertile days have likely passed. PMS signs can show up in this stretch.' };

function hero() {
  const T = c.T, m = S.cfg.mode; let h, s, a = '';
  const log = `<button data-act="day" data-d="${T}">Log today</button>`, start = `<button class="go" data-act="start">${c.on ? 'Log period today' : 'Period started today'}</button>`;
  const flowing = (day(str(T))?.flow || 0) > 1;
  if (!S.cfg.setup) { h = 'Welcome'; s = 'Answer a few questions and your calendar is ready.'; }
  else if (m === 'pregnant') {
    const p = S.cfg.lmp ? E.pregnancy(S.cfg.lmp, T) : null; a = log;
    if (p && p.valid) { h = `${pl(p.weeks, 'week')}${p.days ? ' ' + pl(p.days, 'day') : ''} pregnant`; s = p.left >= 0 ? `Estimated due date ${fmt(p.due, full)}, ${pl(p.left, 'day')} to go. Your doctor's scan date replaces this one.` : `Your estimated due date was ${fmt(p.due)}. Check in with your doctor or midwife.`; }
    else { h = 'Pregnancy'; s = 'Add the first day of your last period under More to see your weeks and due date.'; }
  } else if (m === 'postpartum') { h = c.on ? `Bleeding, day ${c.day}` : 'Predictions are paused'; s = 'Cycles can take months to settle after a birth or while breastfeeding. Keep logging, and switch back under More when they return.'; a = start + log; }
  else if (!c.last) { h = 'Log your first period'; s = 'Add your last few periods and your dates appear here. Six gives a good estimate.'; a = `<button class="go" data-act="range">Add a period</button>` + log; }
  else if (!c.predicts) { h = 'Time for an update'; s = `Your last logged period began ${fmt(c.last.start, full)}. Add a newer one to get fresh dates.`; a = start + log; }
  else {
    const d = c.due - T, w = `likely ${fmt(c.due - c.spread)} to ${fmt(c.due + c.spread)}`, bc = m === 'bc' ? 'Bleed' : 'Period';
    if (c.on) { h = `${bc}, day ${c.day}`; s = `Next one expected around ${fmt(c.due)}, ${w}.`; }
    else if (d > 0) { h = `${bc} in about ${pl(d, 'day')}`; s = `Expected ${fmt(c.due, long)}, ${w}.`; }
    else if (!d) { h = `${bc} expected today`; s = `It could come any time from ${fmt(c.due - c.spread)} to ${fmt(c.due + c.spread)}.`; }
    else { h = `${bc} ${pl(-d, 'day')} late`; s = `It was expected ${fmt(c.due)}. ${-d <= c.spread ? 'That is within your usual range.' : 'Stress, illness and travel can delay a period. If pregnancy is possible, consider a test.'}`; }
    if (PH[c.phase] && !c.late) s += ' ' + PH[c.phase]; a = start + log;
  }
  if (S.cfg.setup) a += '<button data-act="explain">What is this?</button>';
  if (flowing && a) a = a.replace(start, '');
  $('head').textContent = h; $('sub').textContent = s; $('acts').innerHTML = a;
  $('hero').hidden = tab !== 'today'; if (tab === 'today') ring();
}
function ring() {
  const live = c.last && c.day <= 120 && !['pregnant', 'postpartum'].includes(S.cfg.mode), N = live ? Math.max(c.predicts ? c.due - c.last.start : c.L, c.day) : 28, at = live ? c.day - 1 : -1, w = Math.min(11, 340 / N); let s = '';
  for (let i = 0; i < N; i++) {
    const n = live ? c.last.start + i : null, t = i === at, p = live && (i <= c.last.end - c.last.start || (c.on && i < c.B));
    s += `<g transform="rotate(${i / N * 360} 180 180)"><path style="--i:${i}" d="M180 ${t ? 6 : 18}c${w} 12 ${w} 34 0 ${t ? 46 : 32}c${-w} ${t ? -12 : -6} ${-w} ${t ? -34 : -20} 0 ${t ? -46 : -32}z" fill="${n == null ? '#ffffff40' : p ? '#ff6f8f' : c.fert.has(n) ? '#ffcfae' : '#ffffff4d'}"${t ? ' stroke="#fff" stroke-width="4"' : ''}/></g>`;
  }
  const p = S.cfg.mode === 'pregnant' && S.cfg.lmp ? E.pregnancy(S.cfg.lmp, c.T) : null, big = p && p.valid ? ['Week', p.weeks] : live ? ['Cycle day', at + 1] : null;
  $('ring').innerHTML = s + (big ? `<text x="180" y="150" font-size="24">${big[0]}</text><text x="180" y="226" font-size="84">${big[1]}</text>` : '<text x="180" y="188" font-size="26">Your cycle</text>');
  $('ring').setAttribute('aria-label', big ? big.join(' ') : 'No cycle logged yet');
}
const dayLines = d => { const o = []; if (d.flow) o.push(FLOW[d.flow] + (d.flow > 1 ? ' flow' : '')); o.push(...d.sym, ...d.mood, ...d.meds); if (d.sex) o.push('Sex: ' + d.sex); if (d.temp != null) o.push(E.showTemp(d.temp, S.cfg.tunit) + '°' + S.cfg.tunit); if (d.opk) o.push('Ovulation test ' + d.opk); if (d.mucus) o.push('Mucus: ' + d.mucus); if (d.ptest) o.push('Pregnancy test ' + d.ptest); if (d.weight != null) o.push(E.showWeight(d.weight, S.cfg.wunit) + ' ' + S.cfg.wunit); if (d.sleep != null) o.push(d.sleep + ' h sleep'); if (d.water) o.push(pl(d.water, 'glass').replace('glasss', 'glasses') + ' of water'); if (d.ex || d.exmin) o.push([d.ex || 'Exercise', d.exmin && d.exmin + ' min'].filter(Boolean).join(', ')); if (d.notes) o.push(d.notes); return o; };

/* ---- views ---- */
const isiOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), standalone = navigator.standalone || !!window.Native || matchMedia('(display-mode: standalone)').matches;
const installBox = () => isiOS && !standalone ? `<div class="warn"><h3>Put this on your Home Screen first</h3><p style="margin-top:6px">In Safari, tap Share, then Add to Home Screen, and open it from the new icon. What you enter here in Safari does not carry over to it.</p></div>` : '';
const privacy = () => `<a href="${window.Native && canUpdate ? siteUrl : ''}privacy.html" style="color:inherit">Privacy policy</a>`;
function vToday() {
  if (!S.cfg.setup) return `<div class="sec"><div class="in">${installBox()}
<form data-form="setup"><fieldset><legend>First day of your last period</legend><input type="date" id="f-last" aria-label="First day of your last period" max="${str(c.T)}"><p class="small soft" style="margin-top:6px">A guess is fine. Leave it blank if you don't know, or if you will import from another app.</p></fieldset>
<div class="two" style="margin-top:16px"><label class="field">Usual cycle, days<input type="number" inputmode="numeric" id="f-cycle" min="15" max="90" value="28" required></label><label class="field">Usual period, days<input type="number" inputmode="numeric" id="f-period" min="1" max="14" value="5" required></label></div>
<label class="field" style="margin-top:16px">What fits you now<select id="f-mode">${Object.entries(MODES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
<p id="f-err" role="alert" style="margin-top:10px"></p><div class="row" style="margin-top:12px"><button class="go">Start</button>${Google.ready() ? '<button type="button" data-act="g-in">I already use this: sign in with Google</button>' : ''}</div></form><label class="field" style="margin-top:24px">Changing phones? Import your exported file<input type="file" id="restore" accept=".json,application/json"></label><p class="small soft">Cycle Tracker logs your periods and estimates when the next one is due. ${privacy()}</p></div></div>`;
  const d = day(str(c.T)), fl = E.flags(c, S.cfg, S.days), left = S.cfg.meds.filter(m => !d?.meds.includes(m)), y = day(str(c.T - 1));
  return `<div class="sec"><div class="in">${installBox()}${installBox() ? '<br>' : ''}<fieldset style="margin:0" data-k="${str(c.T)}"><legend>Flow today</legend><div class="chips">${FLOW.map((f, i) => chip('flow', i, (d?.flow || 0) === i, f)).join('')}</div></fieldset>
${shows('meds') && S.cfg.meds.length ? `<fieldset data-k="${str(c.T)}"><legend>${left.length ? 'Still to take' : 'All medication taken'}</legend><div class="chips">${S.cfg.meds.map(m => chip('meds', m, d?.meds.includes(m))).join('')}</div></fieldset>` : ''}
${shows('symptoms') ? `<fieldset data-k="${str(c.T)}"><legend>How do you feel?</legend><div class="chips">${top().slice(0, 6).map(s => chip('sym', s, d?.sym.includes(s))).join('')}<button data-act="day" data-d="${c.T}">More</button></div></fieldset>` : ''}
${d && dayLines(d).length ? `<p class="soft" style="margin-top:16px">Logged today: ${esc(dayLines(d).join(', '))}</p>` : ''}
${!y && c.last ? `<button class="link" data-act="day" data-d="${c.T - 1}">Fill in yesterday</button>` : ''}</div></div>
${fl.length ? `<div class="sec"><div class="in"><div class="warn"><h3>Worth mentioning to a doctor</h3><ul>${fl.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="small">This is a pattern in your entries, not a diagnosis.</p></div></div></div>` : ''}
${c.periods.length < 6 ? `<div class="sec"><div class="in"><h3>Get better predictions</h3><p style="margin:8px 0 12px">You have ${pl(c.periods.length, 'period')} logged. With 6, the expected dates get about as close as they can.</p><div class="row"><button class="go" data-act="range">Add a past period</button><button data-act="import">Import from another app</button></div></div></div>` : ''}
${c.predicts ? `<div class="sec"><div class="in"><h3>Coming up</h3>${upcoming().map(([n, t]) => `<div class="item"><span>${t}</span><b>${fmt(n, { weekday: 'short', month: 'short', day: 'numeric' })}</b></div>`).join('')}<button data-act="remind" style="margin-top:8px">Set reminders</button></div></div>` : ''}`;
}
function upcoming() { const o = []; if (c.showFert) { const s = [c.ov, ...c.starts.slice(1).map(s => s - c.lut)]; for (const v of s) { if (v - 5 > c.T) o.push([v - 5, 'Fertile days may start']); if (v >= c.T) o.push([v, 'Estimated ovulation']); } } c.starts.forEach(s => { if (s > c.T) o.push([s, 'Period expected']); }); return o.sort((a, b) => a[0] - b[0]).slice(0, 3); }
function counts() { const m = {}; for (const k in S.days) for (const s of day(k)?.sym || []) m[s] = (m[s] || 0) + 1; return m; }
function top() { const m = counts(); return tags().sort((a, b) => (m[b] || 0) - (m[a] || 0)); }
function monthDays(y, m) { const a = Date.UTC(y, m, 1) / E.DAY; return [a, Date.UTC(y, m + 1, 1) / E.DAY, new Date(a * E.DAY).getUTCDay()]; }
function vCal() {
  const [y, m] = view, T = c.T;
  if (yearView) return `<div class="sec"><div class="in"><div class="top"><h2>${y}</h2><button data-act="step" data-v="-12" aria-label="Previous year">‹</button><button data-act="mode">Month</button><button data-act="step" data-v="12" aria-label="Next year">›</button></div><div id="year" style="margin-top:16px">${[...Array(12).keys()].map(i => { const [a, z, o] = monthDays(y, i); let s = '<i class="n"></i>'.repeat(o); for (let n = a; n < z; n++) { const f = day(str(n))?.flow || 0; s += `<i class="${f > 1 ? 'p' : c.exp.has(n) ? 'e' : c.fert.has(n) ? 'fe' : ''}"></i>`; } return `<button data-act="month" data-v="${i}" aria-label="Open ${fmt(a, { month: 'long' })}"><b>${fmt(a, { month: 'long' })}</b><span class="mini">${s}</span></button>`; }).join('')}</div>${key()}</div></div>`;
  const [a, z, o] = monthDays(y, m); let g = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<span class="wd">${d}</span>`).join('') + '<span></span>'.repeat(o);
  for (let n = a; n < z; n++) {
    const e = day(str(n)), k = [], l = [fmt(n, long)];
    if (e?.flow) { k.push('f' + e.flow); l.push(FLOW[e.flow] + (e.flow > 1 ? ' flow' : '')); } else if (c.exp.has(n)) { k.push('exp'); l.push('period expected'); }
    if (!(e?.flow > 1) && c.fert.has(n)) { k.push('fert'); l.push(c.ovs.has(n) ? 'estimated ovulation' : 'fertile estimate'); if (c.ovs.has(n)) k.push('ov'); }
    if (e && dayLines({ ...e, flow: 0 }).length) { k.push('has'); l.push('has entries'); } if (n === T) { k.push('today'); l.push('today'); } if (n > T) k.push('fut');
    g += `<button data-act="day" data-d="${n}" class="${k.join(' ')}" aria-label="${esc(l.join(', '))}">${new Date(n * E.DAY).getUTCDate()}</button>`;
  }
  return `<div class="sec"><div class="in"><div class="top"><h2>${fmt(a, { month: 'long', year: 'numeric' })}</h2><button data-act="step" data-v="-1" aria-label="Previous month">‹</button><button data-act="now">Today</button><button data-act="step" data-v="1" aria-label="Next month">›</button></div><div class="grid" style="margin-top:12px">${g}</div>${key()}<div class="row" style="margin-top:18px"><button class="go" data-act="range">Add a period</button><button data-act="mode">Whole year</button></div></div></div>`;
}
const key = () => `<div class="key" style="margin-top:14px"><span><i style="background:var(--flow)"></i>Period</span>${yearView ? '' : '<span><i style="border:2px solid var(--flow)"></i>Spotting</span>'}<span><i style="border:2px dashed var(--flow)"></i>Expected</span>${c.showFert ? `<span><i class="fert"></i>Fertile estimate</span>${yearView ? '' : '<span><i class="fert" style="box-shadow:inset 0 0 0 2px #e8762f"></i>Ovulation</span>'}` : ''}</div>`;
function line(id, field, conv, unit) {
  const P = Object.keys(S.days).filter(k => day(k)?.[field] != null).sort().slice(-60).map(k => [num(k), conv(S.days[k][field])]); if (P.length < 2) return '';
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), a = xs[0], b = xs[xs.length - 1]; let lo = Math.min(...ys), hi = Math.max(...ys); if (hi === lo) { hi += .5; lo -= .5; }
  const X = x => 8 + (x - a) / (b - a) * 584, Y = v => 130 - (v - lo) / (hi - lo) * 105;
  return `<h3 style="margin-top:20px">${id}</h3><svg class="line" viewBox="0 0 600 170" role="img" aria-label="${id} from ${ys[0]} to ${ys[ys.length - 1]} ${unit}"><polyline points="${P.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="var(--flow)" stroke-width="3" stroke-linejoin="round"/><text x="8" y="14">High ${hi} ${unit}</text><text x="8" y="162">${fmt(a)}, low ${lo} ${unit}</text><text x="592" y="162" text-anchor="end">${fmt(b)}</text></svg>`;
}
/* which part of the cycle each symptom tends to fall in */
function pattern() {
  const m = {}, seg = ['the period', 'the week after', 'mid-cycle', 'the week before']; for (const x of c.cycles.filter(x => x.used)) for (let n = x.start; n < x.start + x.len; n++) for (const s of day(str(n))?.sym || []) { const i = n - x.start, g = i < c.B ? 0 : x.len - i <= 7 ? 3 : i < c.B + 6 ? 1 : 2; (m[s] ??= [0, 0, 0, 0])[g]++; }
  return Object.entries(m).map(([s, v]) => { const t = v.reduce((a, b) => a + b), i = v.indexOf(Math.max(...v)); return t >= 3 && v[i] / t >= .6 ? [s, seg[i], v[i], t] : null; }).filter(Boolean).sort((a, b) => b[3] - a[3]).slice(0, 5);
}
function vIns() {
  const cy = c.cycles.slice(-12).reverse(), mx = Math.max(35, ...cy.map(x => x.len)), cn = Object.entries(counts()).sort((a, b) => b[1] - a[1]).slice(0, 8), pt = pattern(), st = E.streak(S.days, c.T), v = c.max - c.min;
  return `<div class="sec"><div class="in"><h2>Your cycle</h2>${c.good.length ? `<div class="figs"><span><b>${pl(Math.round(c.avg), 'day')}</b>average cycle</span><span><b>${pl(c.B, 'day')}</b>average period</span><span><b>${c.min === c.max ? c.min : c.min + ' to ' + c.max}</b>range in days</span>${st > 1 ? `<span><b>${pl(st, 'day')}</b>logged in a row</span>` : ''}</div><p style="margin-top:12px">${c.good.length < 3 ? 'After 3 cycles this shows how regular you are.' : v <= 7 ? 'Your cycles are regular: they vary by ' + pl(v, 'day') + '.' : 'Your cycles vary by ' + pl(v, 'day') + ', so expected dates come with a wider range.'}</p>` : '<p>Averages appear once two periods are logged.</p>'}
${cy.length ? `<h3 style="margin-top:20px">Cycle lengths</h3>${cy.map(x => `<div class="bar${x.used ? '' : ' off'}"><span>${fmt(x.start, { month: 'short', day: 'numeric', year: '2-digit' })}</span><i style="width:${Math.min(100, x.len / mx * 100)}%"><u style="width:${(x.bleed || 0) / x.len * 100}%"></u></i><span>${pl(x.len, 'day')}</span></div>`).join('')}${cy.some(x => !x.used) ? '<p class="small soft" style="margin-top:8px">Faded cycles look like a period was not logged, so they are left out of your averages.</p>' : ''}` : ''}</div></div>
<div class="sec"><div class="in"><h2>Symptoms</h2>${cn.length ? cn.map(([k, n]) => `<div class="bar"><span>${esc(k)}</span><i style="width:${n / cn[0][1] * 100}%;background:var(--flow)"></i><span>${pl(n, 'day')}</span></div>`).join('') : '<p class="soft">Symptoms you log are counted here.</p>'}${pt.length ? `<h3 style="margin-top:20px">When they show up</h3>${pt.map(([s, g, a, t]) => `<p style="margin-top:6px">${esc(s)}: mostly during ${g} (${a} of ${t} days).</p>`).join('')}` : ''}
${line('Temperature', 'temp', x => E.showTemp(x, S.cfg.tunit), '°' + S.cfg.tunit)}${line('Weight', 'weight', x => E.showWeight(x, S.cfg.wunit), S.cfg.wunit)}${line('Sleep', 'sleep', x => x, 'hours')}</div></div>
${fold('hist', 'Period history: fix or add', `<button data-act="range">Add a period</button>${c.periods.slice().reverse().slice(0, 60).map(p => `<div class="item"><span>${fmt(p.start, full)}${p.end > p.start ? ' to ' + fmt(p.end) : ''}</span><button data-act="range" data-a="${p.start}" data-b="${p.end}">Edit</button></div>`).join('') || '<p class="soft">Nothing logged yet.</p>'}`)}
${fold('find', 'Search my entries', `<div class="two"><label class="field">Word<input type="search" id="q" value="${esc(q)}" placeholder="cramps"></label><label class="field">Year<select id="qy"><option value="">All years</option>${[...new Set(Object.keys(S.days).filter(day).map(k => k.slice(0, 4)))].sort().reverse().map(y => `<option${y === qy ? ' selected' : ''}>${y}</option>`).join('')}</select></label></div><div id="hits">${hits()}</div>`)}
${fold('rep', 'Report for a doctor', `<div class="row"><button data-act="report">Print or save as PDF</button><button data-act="csv">Spreadsheet file</button></div>`)}`;
}
function hits() { if (!q.trim() && !qy) return ''; const w = q.trim().toLowerCase(), r = Object.keys(S.days).filter(k => day(k) && (!qy || k.startsWith(qy)) && dayLines(S.days[k]).join(' ').toLowerCase().includes(w)).sort().reverse(); return (r.length ? '' : '<p class="soft" style="margin-top:10px">No entries match.</p>') + r.slice(0, 50).map(k => `<div class="item"><span><b>${fmt(num(k), full)}</b><br>${esc(dayLines(S.days[k]).join(', ').slice(0, 160))}</span><button data-act="day" data-d="${num(k)}">Open</button></div>`).join('') + (r.length > 50 ? `<p class="soft">Showing the newest 50 of ${r.length}.</p>` : ''); }
function gBox() {
  if (!Google.ready()) return '<p>Google saving is not set up for this copy yet. Entries stay on this phone, so export a copy now and then.</p>';
  if (!Google.linked()) return '<p>Sign in and your entries are also kept in your own Google account, in a private folder only this app can use. Then you can get them back on a new phone.</p><button class="go" data-act="g-in" style="margin-top:12px">Sign in with Google</button>';
  const t = local.get('cycle-synced');
  return `<p id="g-state">${esc(syncState || (Google.active() ? (dirty ? 'Changes are waiting to save.' : 'Saved to Google.') : 'Google needs a quick tap to reconnect. New entries are safe on this phone meanwhile.'))}</p>${t ? `<p class="small soft">Last saved to Google ${esc(new Date(+t).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }))}</p>` : ''}<div class="row" style="margin-top:12px"><button class="go" data-act="g-sync">${Google.active() ? 'Save now' : 'Reconnect and save'}</button><button data-act="g-out">Sign out</button></div>`;
}
function vMore() {
  const g = S.cfg, L = (k, l) => l.map((x, i) => `<div class="item"><span>${esc(x)}</span><button data-act="rm" data-g="${k}" data-v="${i}" aria-label="Remove ${esc(x)}">Remove</button></div>`).join('');
  return (upd ? uRow() : '') + fold('data', 'Save or move my data', `<h3>Google</h3><div style="margin-top:10px" id="gbox">${gBox()}</div><h3 style="margin-top:22px">Changing phones</h3><p>No Google account? Export makes one file. On the new phone, open this app and import it. Keep the file private.</p><div class="row"><button class="go" data-act="backup">Export my data</button><label class="field" style="width:100%">Import my data<input type="file" id="restore" accept=".json,application/json"></label><button data-act="import">Import from another app</button></div>`) + fold('cycle', 'My cycle', `<form data-form="cfg"><label class="field" style="margin-top:12px">What fits you now<select id="c-mode">${Object.entries(MODES).map(([k, v]) => `<option value="${k}"${g.mode === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
<label class="field" id="c-lmp-w" style="margin-top:12px"${g.mode === 'pregnant' ? '' : ' hidden'}>First day of last period before pregnancy<input type="date" id="c-lmp" max="${str(c.T)}" value="${g.lmp || (c.last ? str(c.last.start) : '')}"></label>
<div class="two" style="margin-top:12px"><label class="field">Usual cycle, days<input type="number" inputmode="numeric" id="c-cycle" min="15" max="90" value="${g.cycle}" required></label><label class="field">Usual period, days<input type="number" inputmode="numeric" id="c-period" min="1" max="14" value="${g.period}" required></label></div>
<label class="tick" style="margin-top:8px"><input type="checkbox" id="c-fert"${g.fert ? ' checked' : ''}>Show fertile days and ovulation</label><div class="two"><label class="field">Temperature<select id="c-tunit"><option${g.tunit === 'F' ? ' selected' : ''}>F</option><option${g.tunit === 'C' ? ' selected' : ''}>C</option></select></label><label class="field">Weight<select id="c-wunit"><option${g.wunit === 'lb' ? ' selected' : ''}>lb</option><option${g.wunit === 'kg' ? ' selected' : ''}>kg</option></select></label></div><button class="go" style="margin-top:14px">Save settings</button></form>`) + fold('rem', 'Reminders', `<p>Reminders go through your phone's own Calendar, which alerts you even when this app is closed.</p><button data-act="remind">Set reminders</button>`) + fold('meds', 'Medication and birth control', `${L('meds', g.meds) || '<p class="soft">Add a pill, patch, ring or any medicine to tick off each day.</p>'}<form class="row" data-form="meds" style="flex-wrap:nowrap"><input id="n-meds" maxlength="40" placeholder="Birth control pill" aria-label="Medication name"><button>Add</button></form>`) + fold('track', 'Choose what to track', `${Object.entries(TRACK).map(([k, v]) => `<label class="tick"><input type="checkbox" data-track="${k}"${shows(k) ? ' checked' : ''}>${v}</label>`).join('')}<h3 style="margin-top:12px">Your own symptoms or tags</h3>${L('tags', g.tags)}<form class="row" data-form="tags" style="flex-wrap:nowrap"><input id="n-tags" maxlength="40" placeholder="Migraine" aria-label="New tag"><button>Add</button></form><details><summary>Hide symptoms you never use</summary><div class="chips">${SYM.map(s => `<button data-act="hidetag" data-v="${esc(s)}" aria-pressed="${!g.hideTags.includes(s)}">${s}</button>`).join('')}</div></details>`) + fold('look', 'Colors, dark mode and text size', `<label class="field">Light or dark<select id="theme">${[['', 'Same as my phone'], ['light', 'Always light'], ['dark', 'Always dark']].map(([v, l]) => `<option value="${v}"${(local.get('cycle-theme') || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label><div class="chips">${Object.entries(COLORS).map(([k, v]) => `<button data-act="color" data-v="${k}" aria-pressed="${g.color === k}">${v}</button>`).join('')}</div><div class="row"><label class="field" style="width:100%">Text size<select id="tsize">${[['1', 'Normal'], ['1.15', 'Large'], ['1.3', 'Larger']].map(([v, l]) => `<option value="${v}"${(local.get('cycle-size') || '1') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label><label class="field" style="flex:1">Background photo<input type="file" id="photo" accept="image/*"></label>${local.get('cycle-photo') ? '<button data-act="nophoto">Remove photo</button>' : ''}</div>`) + fold('partner', 'Share with a partner', `<p>Sends a short message with your current day and expected dates. Symptoms and notes are never included.</p><button data-act="partner">Share my cycle</button>`) + fold('pin', 'PIN lock', `<p>Keeps someone holding your phone out of the app. It does not encrypt your entries.</p><button data-act="pin-set">${local.get('cycle-pin') ? 'Turn off PIN' : 'Set a PIN'}</button>`) + (window.Native && !upd ? uRow() : '') + fold('help', 'Help and when to see a doctor', `<button data-act="explain">What do the colors mean?</button><p>Expected dates come from your own recent cycles, so they get closer as you log. Fertile days are an estimate. Do not rely on them to prevent pregnancy.</p><h3>Call a doctor if</h3><ul style="margin:8px 0;padding-left:20px"><li>You soak a pad or tampon every hour for several hours. Get care right away.</li><li>Bleeding lasts more than 7 days.</li><li>Cycles are often under 21 or over 35 days (45 for teens).</li><li>Periods stop for 3 months, or you might be pregnant.</li><li>Pain keeps you from normal activities, or you bleed after menopause.</li></ul><p class="small soft">Based on guidance from the American College of Obstetricians and Gynecologists.</p><p>${privacy()}</p>`) + fold('del', 'Delete my data', `<p>Removes every entry from this phone${Google.linked() ? ' and from Google' : ''}.</p><button data-act="wipe">Delete everything</button>`);
}
const uRow = () => fold('upd', 'App updates', `<div id="ubox">${uInner()}</div>`);
const opened = new Set; document.addEventListener('toggle', e => { const k = e.target.dataset?.fold; if (k) e.target.open ? opened.add(k) : opened.delete(k); }, true);
const fold = (k, t, h) => `<div class="fold"><details data-fold="${k}"${opened.has(k) ? ' open' : ''}><summary>${t}</summary><div class="in">${h}</div></details></div>`;
function render(keep) {
  c = E.calc(S.days, S.cfg, today()); document.documentElement.dataset.color = S.cfg.color;
  const a = document.activeElement, id = a?.id, act = a?.dataset?.act && !$('dlg').contains(a) ? `[data-act="${a.dataset.act}"]${a.dataset.d ? `[data-d="${a.dataset.d}"]` : ''}${a.dataset.g ? `[data-g="${a.dataset.g}"]` : ''}${a.dataset.v ? `[data-v="${CSS.escape(a.dataset.v)}"]` : ''}` : '';
  hero(); const V = { today: vToday, cal: vCal, ins: vIns, more: vMore }; for (const k in V) { $('v-' + k).classList.toggle('on', k === tab); if (k !== tab) $('v-' + k).textContent = ''; }
  $('v-' + tab).innerHTML = V[tab]();
  if (document.activeElement === document.body && !$('dlg').open) { const t = id ? $('v-' + tab).querySelector('#' + CSS.escape(id)) : act ? document.querySelector(act) : null; if (t) t.focus({ preventScroll: true }); }
}
let motT = 0; function motion(m) { const a = $('app'); a.classList.remove('enter', 'next', 'prev'); void a.offsetWidth; a.classList.add(m); clearTimeout(motT); motT = setTimeout(() => a.classList.remove(m), 1100); }
function go(t) { motion('enter'); tab = t; for (const b of document.querySelectorAll('nav button')) b.dataset.v === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); $('note').hidden = true; render(); $('app').scrollTop = 0; }

/* ---- dialogs ---- */
let onClose = null;
function open(title, html, f) { onClose = f || null; $('dlg-t').textContent = title; $('dlg-s').textContent = ''; $('dlg-b').innerHTML = html; if (!$('dlg').open) $('dlg').showModal(); $('dlg-b').scrollTop = 0; }
$('dlg').addEventListener('close', () => { const f = onClose; onClose = null; f?.(); $('dlg-b').textContent = ''; render(); });
$('dlg').addEventListener('click', e => { if (e.target === $('dlg')) $('dlg').close(); });
const numIn = (id, label, v, a, b, step) => `<label class="field">${label}<input type="number" inputmode="decimal" id="${id}" min="${a}" max="${b}" step="${step}" value="${v ?? ''}"></label>`;
function openDay(n) {
  if (n > today()) { open(fmt(n, long), `<p style="margin-top:14px">${c.exp.has(n) ? 'Your period is expected around this day.' : c.fert.has(n) ? 'This is an estimated fertile day.' : 'Nothing is expected on this day.'} You can log it once it comes.</p>`); return; }
  sel = n; const k = str(n), d = day(k) || E.cleanDay({}), g = S.cfg, sec = (t, has, h) => `<details${has ? ' open' : ''}><summary>${t}</summary>${h}</details>`, set = (l, h) => `<fieldset><legend>${l}</legend><div class="chips">${h}</div></fieldset>`, cs = [...c.periods].reverse().find(p => p.start <= n), pick = (key, o) => o.map(v => chip(key, v, d[key] === v, v[0].toUpperCase() + v.slice(1))).join('');
  open(n === today() ? 'Today' : fmt(n, { weekday: 'short', month: 'short', day: 'numeric' }), `<div data-k="${k}">${cs && n - cs.start < 90 ? `<p class="soft" style="margin-top:10px">Cycle day ${n - cs.start + 1}</p>` : ''}
${set('Flow', FLOW.map((f, i) => chip('flow', i, d.flow === i, f)).join(''))}
${shows('symptoms') ? symSet(d, set) : ''}
${shows('mood') ? set('Mood', MOOD.map(s => chip('mood', s, d.mood.includes(s))).join('')) : ''}
${shows('meds') && (g.meds.length || d.meds.length) ? set('Taken today', [...new Set([...g.meds, ...d.meds])].map(s => chip('meds', s, d.meds.includes(s))).join('')) : ''}
${shows('notes') ? `<label class="field" style="margin-top:18px">Diary<textarea id="d-notes" maxlength="5000">${esc(d.notes)}</textarea></label>` : ''}
${shows('sex') ? sec('Sex', d.sex, `<div class="chips">${pick('sex', ['protected', 'unprotected', 'other'])}</div>`) : ''}
${shows('fertility') ? sec('Fertility signs', d.opk || d.mucus || d.ptest || d.temp != null, `${numIn('d-temp', 'Morning temperature, °' + g.tunit, E.showTemp(d.temp, g.tunit), g.tunit === 'F' ? 94 : 34, g.tunit === 'F' ? 107 : 41.9, .01)}${set('Ovulation test', pick('opk', ['negative', 'positive']))}${set('Cervical mucus', pick('mucus', ['dry', 'sticky', 'creamy', 'watery', 'egg white']))}${set('Pregnancy test', pick('ptest', ['negative', 'positive']))}`) : ''}
${shows('body') ? sec('Weight, sleep and water', d.weight != null || d.sleep != null || d.water, `<div class="two">${numIn('d-weight', 'Weight, ' + g.wunit, E.showWeight(d.weight, g.wunit), g.wunit === 'lb' ? 45 : 20.1, g.wunit === 'lb' ? 880 : 400, .1)}${numIn('d-sleep', 'Sleep, hours', d.sleep, 0, 24, .25)}${numIn('d-water', 'Water, glasses', d.water, 0, 40, 1)}</div>`) : ''}
${shows('exercise') ? sec('Exercise', d.ex || d.exmin, `<div class="two"><label class="field">Activity<input id="d-ex" maxlength="60" value="${esc(d.ex)}" placeholder="Walk"></label>${numIn('d-exmin', 'Minutes', d.exmin, 0, 1440, 1)}</div>`) : ''}
<p id="d-err" role="alert"></p><button data-act="clear" style="margin-top:18px">Clear this day</button></div>`, saveFields);
}
function symSet(d, set) { const all = [...new Set([...top(), ...d.sym])], a = all.filter((s, i) => i < 8 || d.sym.includes(s) || S.cfg.tags.includes(s)), b = all.filter(s => !a.includes(s)), h = l => l.map(s => chip('sym', s, d.sym.includes(s))).join(''); return set('Symptoms', h(a)) + (b.length ? `<details style="border:0;margin-top:4px"><summary>More symptoms</summary><div class="chips">${h(b)}</div></details>` : ''); }
/* typed fields save shortly after typing stops, and always when the sheet closes */
let fieldT = 0;
function saveFields() {
  clearTimeout(fieldT); if (!$('dlg-b').querySelector('[data-k]')) return; const k = $('dlg-b').querySelector('[data-k]').dataset.k, e = {}, bad = [];
  if ($('d-notes')) e.notes = $('d-notes').value; if ($('d-ex')) e.ex = $('d-ex').value.trim() || undefined;
  const was = day(k), shown = { temp: E.showTemp(was?.temp, S.cfg.tunit), weight: E.showWeight(was?.weight, S.cfg.wunit) };
  for (const f of ['temp', 'weight', 'sleep', 'water', 'exmin']) { const i = $('d-' + f); if (!i) continue; if (f in shown && i.value !== '' && +i.value === shown[f]) continue; if (!i.checkValidity() && !i.validity.stepMismatch) { bad.push(i.closest('label').firstChild.textContent); continue; } const v = i.value === '' ? undefined : +i.value; e[f] = v == null ? v : f === 'temp' ? E.readTemp(v, S.cfg.tunit) : f === 'weight' ? E.readWeight(v, S.cfg.wunit) : v; }
  if ($('d-err')) $('d-err').textContent = bad.length ? `Check the number for ${bad.join(' and ')}. It has not been saved.` : '';
  const o = day(k) || E.cleanDay({}), n = { ...o, ...e }, cmp = x => JSON.stringify(E.cleanDay({ ...x, t: 0 })); if (cmp(o) !== cmp(n)) { edit(k, x => Object.assign(x, e)); $('dlg-s').textContent = 'Saved'; }
}
$('dlg-b').addEventListener('input', e => { if (/^d-/.test(e.target.id)) { $('dlg-s').textContent = ''; clearTimeout(fieldT); fieldT = setTimeout(saveFields, 600); } });
function openRange(a, b) {
  const ed = a != null; open(ed ? 'Edit period' : 'Add a period', `<form data-form="range" data-a="${ed ? a : ''}" data-b="${ed ? b : ''}"><label class="field" style="margin-top:14px">First day<input type="date" id="r-a" max="${str(today())}" value="${ed ? str(a) : ''}" required></label><label class="field" style="margin-top:12px">Last day<input type="date" id="r-b" max="${str(today())}" value="${ed ? str(b) : ''}"></label><p class="small soft" style="margin-top:6px">Not sure of the last day? Leave it blank and your usual length is used.</p><p id="r-err" role="alert"></p><div class="row" style="margin-top:14px"><button class="go">Save</button>${ed ? '<button type="button" data-act="rm-range">Delete this period</button>' : ''}</div></form>`);
}
function openImport() {
  found = null; open('Import past periods', `<p style="margin-top:12px">Type or paste one period per line, or choose a file: the CSV another app exports, or export.xml from an unzipped Apple Health export. Period dates and flow come across.</p><label class="field" style="margin-top:14px">Type or paste<textarea id="i-text" style="min-height:130px" placeholder="11/28 to 12/2&#10;10/31 to 11/4"></textarea></label><label class="field" style="margin-top:12px">Or choose a file<input type="file" id="i-file" accept=".csv,.tsv,.txt,.xml,text/csv,text/plain,text/xml"></label><label class="field" style="margin-top:12px">Dates like 3/4 mean<select id="i-order"><option value="m">Month first: March 4</option><option value="d">Day first: 3 April</option></select></label><button class="go" data-act="i-find" style="margin-top:14px">Find periods</button><h3 id="i-head" style="margin-top:18px"></h3><p id="i-msg" role="status"></p><ul id="i-list" style="padding-left:20px"></ul><button class="go" data-act="i-add" id="i-add" hidden>Add these periods</button>`);
}
async function find() {
  const f = $('i-file').files[0], t = $('i-text').value, o = $('i-order').value, T = today(), msg = m => { if ($('i-msg')) $('i-msg').textContent = m; }; let x = { out: new Map, note: '' }; found = null; $('i-add').hidden = true; $('i-list').textContent = ''; $('i-head').textContent = '';
  if (!f && !t.trim()) return msg('Type some dates or choose a file first.');
  try {
    if (t.trim()) x = E.parse(E.withYear(t, o, T), o, S.cfg.period, T);
    else { const h = await f.slice(0, 4000).text(); if (/<\?xml|HealthData/.test(h)) { const dec = new TextDecoder; let tail = ''; for (let p = 0; p < f.size; p += 4194304) { const s = tail + dec.decode(await f.slice(p, p + 4194304).arrayBuffer(), { stream: true }), e = s.lastIndexOf('>') + 1; tail = s.slice(e); E.healthChunk(s.slice(0, e), x.out, T); msg(`Reading the file, ${Math.min(100, Math.round((p + 4194304) / f.size * 100))}%`); } } else if (!/^(PK|%PDF)/.test(h)) x = E.parse(await f.text(), o, S.cfg.period, T); }
  } catch { x = { out: new Map, note: '' }; }
  if (!$('i-msg')) return; const all = [...x.out.keys()].sort((a, b) => a - b), fresh = all.filter(n => !day(str(n))?.flow);
  if (!all.length) { $('i-head').textContent = 'No period dates found'; return msg('Check that it includes dates, such as 11/28/2026. A PDF, a zip or an iCloud backup cannot be read.'); }
  const R = []; for (const n of all) { const p = R[R.length - 1]; p && n - p[1] <= 3 ? p[1] = n : R.push([n, n]); }
  $('i-head').textContent = pl(R.length, 'period') + ' found'; msg((fresh.length ? 'Check the dates, then add them. Days you already logged stay as they are.' : 'All of these are already in your calendar.') + x.note);
  $('i-list').innerHTML = R.reverse().map(([a, b]) => `<li>${fmt(a, full)}${b > a ? ' to ' + fmt(b, full) : ''}</li>`).join(''); if (fresh.length) { found = fresh.map(n => [str(n), x.out.get(n)]); $('i-add').hidden = false; }
}
function openRemind() {
  const g = S.cfg; open('Reminders', `<p style="margin-top:12px">Choose what you want, then add them to your phone's Calendar. When your dates change a lot, delete the old ones there and add them again.</p>${c.predicts ? `<fieldset><legend>From your cycle, next 3 months</legend><label class="tick"><input type="checkbox" id="m-period" checked>Period coming, 2 days before</label><label class="tick"><input type="checkbox" id="m-late" checked>Period late, after 3 days</label>${c.showFert ? '<label class="tick"><input type="checkbox" id="m-fertile">Fertile days starting</label>' : ''}</fieldset>` : ''}<fieldset><legend>Your own</legend>${g.rem.map((r, i) => `<div class="item"><span>${esc(r.name)}<br><span class="small soft">${EVERY[r.every]}, from ${fmt(num(r.date))} at ${esc(r.time)}</span></span><button type="button" data-act="rm" data-g="rem" data-v="${i}" aria-label="Remove ${esc(r.name)}">Remove</button></div>`).join('')}<form data-form="rem"><label class="field">Name<input id="m-name" maxlength="60" list="m-list" placeholder="Take pill" required></label><datalist id="m-list"><option>Take pill<option>Change patch<option>Put in new ring<option>Take ring out<option>Breast self-check<option>Doctor visit</datalist><div class="two" style="margin-top:10px"><label class="field">First day<input type="date" id="m-date" value="${str(today())}" required></label><label class="field">Time<input type="time" id="m-time" value="21:00" required></label></div><label class="field" style="margin-top:10px">Repeats<select id="m-every">${Object.entries(EVERY).map(([k, v]) => `<option value="${k}"${k === 'day' ? ' selected' : ''}>${v}</option>`).join('')}</select></label><button style="margin-top:12px">Add this reminder</button></form></fieldset><button class="go" data-act="ics" style="margin-top:20px">Add to my Calendar</button>`);
}

/* ---- files and sharing ---- */
async function give(name, type, text) {
  if (window.Native) { Native.save(name, type, text); return false; }
  const f = new File([text], name, { type }); if (navigator.canShare?.({ files: [f] }) && isiOS) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); return true;
}
function openIcs(text) { if (window.Native) return Native.calendar(text); const u = URL.createObjectURL(new Blob([text], { type: 'text/calendar' })), a = document.createElement('a'); a.href = u; a.download = 'Cycle Tracker reminders.ics'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
function report() {
  const r = ([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`, cn = Object.entries(counts()).sort((a, b) => b[1] - a[1]).slice(0, 15);
  $('report').innerHTML = `<h1>Menstrual cycle report</h1><p>Prepared ${fmt(today(), full)} from self-logged entries.</p><h2>Summary</h2><table>${[['Last period began', c.last ? fmt(c.last.start, full) + (c.last.est ? ' (estimate)' : '') : 'Not logged'], ['Average cycle', c.good.length ? `${pl(Math.round(c.avg), 'day')} (${c.min} to ${c.max}, ${pl(c.good.length, 'cycle')})` : 'Not enough entries'], ['Period length', pl(c.B, 'day')], ['Current situation', MODES[S.cfg.mode]], ['Medication', esc(S.cfg.meds.join(', ')) || 'None listed']].map(r).join('')}</table><h2>Cycles</h2><table><tr><th>Began</th><th>Length</th><th>Bleeding</th></tr>${c.cycles.slice(-24).reverse().map(x => `<tr><td>${fmt(x.start, full)}</td><td>${pl(x.len, 'day')}${x.used ? '' : ' (possible unlogged period)'}</td><td>${x.bleed ? pl(x.bleed, 'day') : 'Not recorded'}</td></tr>`).join('')}</table><h2>Symptoms, days logged</h2><table>${cn.map(([a, b]) => r([esc(a), b])).join('') || '<tr><td>None logged</td></tr>'}</table>`; window.Native ? Native.print() : window.print();
}
async function photo(f) { try { const u = URL.createObjectURL(f), i = new Image; i.src = u; await i.decode(); const s = Math.min(1, 1000 / Math.max(i.width, i.height)), k = document.createElement('canvas'); k.width = i.width * s; k.height = i.height * s; k.getContext('2d').drawImage(i, 0, 0, k.width, k.height); URL.revokeObjectURL(u); if (!local.set('cycle-photo', k.toDataURL('image/jpeg', .8))) throw 0; bg(); render(); say('Photo added to your Today screen.'); } catch { say('That photo could not be used. Try a different one.'); } }
function bg() { const p = local.get('cycle-photo'), ok = p && /^data:image\/jpeg;base64,[\w+/=]+$/.test(p); $('hero').classList.toggle('photo', !!ok); $('hero').style.backgroundImage = ok ? `url(${p})` : ''; }

/* ---- Android app updates: read version.json on the site, download the new APK in the browser ---- */
const siteUrl = (window.CYCLE_CONFIG || {}).siteUrl || '', canUpdate = /^https:\/\/[\w.-]+\/([\w.-]+\/)*$/.test(siteUrl); let upd = null, updMsg = '';
async function checkUpdate(quiet) {
  if (!window.Native || !canUpdate) return; if (!quiet) { updMsg = 'Checking.'; ubox(); }
  try {
    const r = await fetch(siteUrl + 'version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0; const v = await r.json(); if (!Number.isInteger(v.code)) throw 0;
    local.set('cycle-checked', String(Date.now())); upd = v.code > Native.version() ? { name: String(v.name || '').slice(0, 20), notes: String(v.notes || '').slice(0, 300) } : null; updMsg = upd ? '' : 'You have the newest version.';
  } catch { updMsg = quiet ? '' : 'Could not check right now. Make sure you are online, then try again.'; }
  ubox(); const b = document.querySelector('nav [data-v=more]'); b.classList.toggle('dot', !!upd); if (upd) { b.setAttribute('aria-label', 'More, update ready'); opened.add('upd'); } else b.removeAttribute('aria-label');
}
const updBox = () => upd ? `<div class="warn"><h3>Version ${esc(upd.name)} is ready</h3>${upd.notes ? `<p style="margin-top:6px">${esc(upd.notes)}</p>` : ''}<p class="small" style="margin-top:6px">It downloads in your browser. Open the file and tap Update. Your entries stay.</p><button class="go" data-act="update" style="margin-top:10px">Update</button></div>` : '';
const uInner = () => !canUpdate ? '<p>Updates are not connected for this copy yet.</p>' : `<p>You have version ${esc(Native.versionName())}.</p>${updBox()}${updMsg ? `<p role="status" style="margin-top:8px">${esc(updMsg)}</p>` : ''}${upd ? '' : '<button data-act="check" style="margin-top:12px">Check for updates</button>'}`;
function ubox() { if ($('ubox')) $('ubox').innerHTML = uInner(); }

/* ---- Google ---- */
async function sync() {
  clearTimeout(syncT); if (syncing) { syncT = setTimeout(sync, 1500); return; } if (!Google.active()) return; saveFields(); syncing = true; dirty = false; syncState = 'Saving to Google.'; box(); let ok = false;
  try { await Google.sync(() => S, m => { S = E.merge(S, m); local.set('cycle-data', JSON.stringify(S)); }); local.set('cycle-synced', String(Date.now())); syncState = ''; ok = true; }
  catch (e) { dirty = true; syncState = e.signin ? '' : navigator.onLine === false ? 'You are offline. Entries are safe on this phone and save to Google later.' : 'Google could not be reached. Entries are safe on this phone. Try again in a moment.'; }
  syncing = false; if (ok && dirty) syncT = setTimeout(sync, 1500); if ($('dlg').open || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) box(); else render();
}
function box() { if ($('gbox')) $('gbox').innerHTML = gBox(); }

/* ---- PIN ---- */
const hash = async (p, salt) => { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(p), 'PBKDF2', false, ['deriveBits']); return [...new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, k, 256))].map(b => b.toString(16).padStart(2, '0')).join(''); };
function lock() { if (!local.get('cycle-pin')) return; $('lock').hidden = false; document.body.classList.add('locked'); if ($('dlg').open) $('dlg').close(); $('pin').value = ''; $('pin-e').textContent = ''; }
$('pin').addEventListener('input', async () => { const [salt, h, n] = (local.get('cycle-pin') || '').split(':'), v = $('pin').value; if (v.length < +n) return; if (await hash(v, salt) === h) { $('lock').hidden = true; document.body.classList.remove('locked'); $('pin').blur(); $('pin').value = ''; } else { $('pin').value = ''; $('pin-e').textContent = 'That PIN is not right. Try again.'; } });
/* the phone's file chooser hides the page for a moment; that is not leaving the app */
let picking = false; document.addEventListener('click', e => { if (e.target.matches?.('input[type=file]')) picking = true; });
let armed = '';
const confirm2 = (b, id, label, f) => { if (armed === id) { armed = ''; f(); return; } const old = b.textContent; armed = id; b.textContent = label; setTimeout(() => { if (armed === id) { armed = ''; b.textContent = old; } }, 5000); };
function wipeLocal() { S = E.clean({ wiped: stamp(), cfg: { t: tick } }); for (const k of ['cycle-photo', 'cycle-pin', 'cycle-synced']) local.set(k, null); local.set('cycle-data', JSON.stringify(S)); bg(); }

/* ---- actions ---- */
/* extras stay hidden until someone turns them on */
const simple = m => ({ hide: Object.keys(TRACK).filter(k => ['sex', 'fertility', 'body', 'exercise'].includes(k) && !(m === 'conceive' && ['sex', 'fertility'].includes(k))) });
function explain() {
  const r = (c, t) => `<i style="${c}"></i><span>${t}</span>`;
  open('What am I looking at?', `<p style="margin-top:14px">The big line at the top is the answer: when your next period is likely.</p><h3 style="margin-top:20px">The circle</h3><p style="margin-top:6px">Each petal is one day. It starts at the top with day 1 of your last period and goes around. The outlined petal is today.</p><h3 style="margin-top:20px">The colors</h3><div class="explain">${r('background:var(--flow)', '<b>Red:</b> your period')}${r('border:2px dashed var(--flow)', '<b>Dashed:</b> your next period is likely here')}${c.showFert ? r('background:var(--peach)', '<b>Peach:</b> days you are more likely to get pregnant') + r('background:var(--peach);box-shadow:inset 0 0 0 2px #e8762f', '<b>Orange outline:</b> ovulation, when an egg is likely released') : ''}</div><h3 style="margin-top:20px">What to do</h3><p style="margin-top:6px">Tap “Period started today” when it starts. Everything else is optional.</p><p class="small soft" style="margin-top:14px">These are estimates. Do not use them to prevent pregnancy.</p>`);
}
const A = {
  explain,
  tab: b => go(b.dataset.v), day: b => openDay(+b.dataset.d), close: () => $('dlg').close(), undo: () => { const f = toast; toast = null; f?.(); }, hush: () => { $('note').hidden = true; },
  start: () => { const k = str(today()); withUndo('Period logged for today.', [k], () => edit(k, e => { e.flow = 3; delete e.est; })); },
  chip(b) {
    const w = b.closest('[data-k]'), k = w.dataset.k, { g, v } = b.dataset, inDlg = $('dlg').contains(b); if (inDlg) saveFields();
    edit(k, e => { if (g === 'flow') { e.flow = +v; delete e.est; } else if (['sym', 'mood', 'meds'].includes(g)) e[g] = e[g].includes(v) ? e[g].filter(x => x !== v) : [...e[g], v]; else e[g] = e[g] === v ? undefined : v; });
    if (!inDlg) return render(); const d = day(k) || E.cleanDay({}); $('dlg-s').textContent = 'Saved';
    for (const x of w.querySelectorAll(`[data-act=chip][data-g="${g}"]`)) x.setAttribute('aria-pressed', g === 'flow' ? d.flow === +x.dataset.v : Array.isArray(d[g]) ? d[g].includes(x.dataset.v) : d[g] === x.dataset.v);
  },
  clear: b => { const k = b.closest('[data-k]').dataset.k; clearTimeout(fieldT); onClose = null; $('dlg').close(); withUndo('Day cleared.', [k], () => put(k, null)); },
  step: b => { const d = new Date(Date.UTC(view[0], view[1] + +b.dataset.v, 1)); view = [d.getUTCFullYear(), d.getUTCMonth()]; motion(+b.dataset.v > 0 ? 'next' : 'prev'); render(); }, now: () => { setView(today()); render(); }, mode: () => { yearView = !yearView; render(); }, month: b => { view[1] = +b.dataset.v; yearView = false; render(); },
  range: b => openRange(b.dataset.a ? +b.dataset.a : null, b.dataset.b ? +b.dataset.b : null), import: openImport, remind: openRemind,
  'rm-range': b => { const f = b.closest('form'), ks = []; for (let n = +f.dataset.a; n <= +f.dataset.b; n++) if (day(str(n))?.flow) ks.push(str(n)); $('dlg').close(); withUndo('Period deleted.', ks, () => ks.forEach(k => put(k, { ...day(k), flow: 0, est: false }))); },
  'i-find': async b => { b.disabled = true; await find(); b.disabled = false; },
  'i-add': () => { if (!found) return; const f = found; found = null; $('dlg').close(); withUndo(`${pl(f.length, 'day')} added. Your dates are updated.`, f.map(x => x[0]), () => { for (const [k, l] of f) put(k, { ...(day(k) || {}), flow: l }); if (!S.cfg.setup) cfg({ setup: true, ...simple('track') }); }); },
  rm: b => { const l = [...S.cfg[b.dataset.g]]; l.splice(+b.dataset.v, 1); cfg({ [b.dataset.g]: l }); b.dataset.g === 'rem' ? openRemind() : render(); },
  hidetag: b => { const h = S.cfg.hideTags, v = b.dataset.v; cfg({ hideTags: h.includes(v) ? h.filter(x => x !== v) : [...h, v] }); b.setAttribute('aria-pressed', !S.cfg.hideTags.includes(v)); },
  color: b => { cfg({ color: b.dataset.v }); render(); }, nophoto: () => { local.set('cycle-photo', null); bg(); render(); },
  report, csv: () => give(`Cycle Tracker entries ${str(today())}.csv`, 'text/csv', E.csv(Object.fromEntries(Object.entries(S.days).filter(([k]) => day(k))), S.cfg)),
  backup: async () => { if (await give(`Cycle Tracker backup ${str(today())}.json`, 'application/json', JSON.stringify({ app: 'cycle-tracker', ...S }))) say('Exported. Keep the file somewhere private.'); },
  ics: () => { const o = {}; for (const k of ['period', 'late', 'fertile']) o[k] = !!$('m-' + k)?.checked; const r = E.ics(c, S.cfg, o, new Date().toISOString().replace(/[-:]|\.\d+/g, '')); if (!r.count) { $('dlg-s').textContent = 'Choose a reminder first'; return; } openIcs(r.text); },
  partner: async () => { const T = c.T, m = !c.predicts ? $('head').textContent : [`Cycle day ${c.day}.`, c.late ? `Period is ${pl(c.late, 'day')} late.` : `Next period expected around ${fmt(c.due, long)}.`, c.showFert && c.ov >= T ? `Estimated fertile days: ${fmt(c.ov - 5)} to ${fmt(c.ov)}.` : ''].filter(Boolean).join(' '); try { if (window.Native) return Native.share(m); if (navigator.share) return await navigator.share({ text: m }); await navigator.clipboard.writeText(m); say('Copied. Paste it into a message.'); } catch (e) { if (e.name !== 'AbortError') say(m); } },
  'pin-set': () => { if (local.get('cycle-pin')) { local.set('cycle-pin', null); render(); return say('PIN turned off.'); } open('Set a PIN', `<form data-form="pin"><label class="field" style="margin-top:14px">New PIN, 4 to 8 digits<input id="p-1" type="password" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" autocomplete="off" required></label><label class="field" style="margin-top:12px">Enter it again<input id="p-2" type="password" inputmode="numeric" maxlength="8" autocomplete="off" required></label><p id="p-err" role="alert"></p><p class="small soft" style="margin-top:8px">If you forget it, the only way in is to erase this phone's entries.</p><button class="go" style="margin-top:12px">Turn on PIN</button></form>`); },
  'pin-forgot': b => confirm2(b, 'pin', 'Tap again to erase this phone and start over', () => { local.set('cycle-data', null); for (const k of ['cycle-photo', 'cycle-pin', 'cycle-synced']) local.set(k, null); Google.signOut(); location.reload(); }),
  check: () => checkUpdate(false), update: () => Native.browse(siteUrl + 'Cycle-Tracker.apk'),
  'g-in': () => Google.signIn(), 'g-sync': () => Google.active() ? sync() : Google.signIn(), 'g-out': () => { Google.signOut(); syncState = ''; render(); say('Signed out. Your entries are still on this phone and in Google.'); },
  wipe: b => { if (Google.linked() && !Google.active()) { say('Reconnect to Google first, so the copy there can be deleted too.'); return; } confirm2(b, 'wipe', 'Tap again to delete everything', async () => { if (syncing) return say('Still saving. Try again in a moment.'); clearTimeout(syncT); if (Google.linked()) { try { syncing = true; await Google.erase(); } catch { syncing = false; return say('Google could not be reached, so nothing was deleted. Try again when you are online.'); } syncing = false; Google.signOut(); } wipeLocal(); go('today'); say('Everything was deleted.'); }); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) A[b.dataset.act]?.(b); });
const F = {
  setup() { const l = $('f-last').value; if (l && (!E.isDay(l) || num(l) > today())) { $('f-err').textContent = 'Choose today or an earlier date.'; return; } const p = +$('f-period').value, mode = $('f-mode').value; cfg({ setup: true, ...simple(mode), cycle: +$('f-cycle').value, period: p, mode, lmp: mode === 'pregnant' ? l : '' }); if (l) { for (let i = 0; i < p && num(l) + i <= today(); i++) put(str(num(l) + i), { flow: 3, est: true }); persist(); } go('today'); },
  cfg() { const mode = $('c-mode').value; cfg({ mode, lmp: mode === 'pregnant' ? $('c-lmp').value : S.cfg.lmp, cycle: +$('c-cycle').value, period: +$('c-period').value, fert: $('c-fert').checked, tunit: $('c-tunit').value, wunit: $('c-wunit').value }); render(); say('Settings saved.'); },
  meds: () => add('meds'), tags: () => add('tags'),
  rem() { cfg({ rem: [...S.cfg.rem, { name: $('m-name').value.trim(), date: $('m-date').value, time: $('m-time').value.slice(0, 5), every: $('m-every').value }] }); openRemind(); $('dlg-s').textContent = 'Added below'; },
  async pin() { const p = $('p-1').value; if (p !== $('p-2').value) { $('p-err').textContent = 'The two PINs do not match.'; return; } const s = Math.random().toString(36).slice(2); local.set('cycle-pin', `${s}:${await hash(p, s)}:${p.length}`); $('dlg').close(); say('PIN is on. The app locks when you leave it.'); },
  range(f) {
    const a = $('r-a').value, T = today(), er = m => { $('r-err').textContent = m; }; if (!E.isDay(a) || num(a) > T) return er('Choose a first day that is not in the future.');
    const s = num(a), b = $('r-b').value, e = b ? num(b) : Math.min(T, s + c.B - 1), est = !b; if (e < s) return er('The last day is before the first day.'); if (e > T) return er('The last day is in the future. Leave it blank if it is still going.'); if (e - s > 20) return er('That is more than 3 weeks. Check the dates.');
    const old = f.dataset.a ? [+f.dataset.a, +f.dataset.b] : null, ks = new Set; for (let n = s; n <= e; n++) ks.add(str(n)); if (old) for (let n = old[0]; n <= old[1]; n++) ks.add(str(n));
    $('dlg').close(); withUndo('Period saved.', [...ks], () => { for (const k of ks) { const n = num(k), d = day(k), into = n >= s && n <= e; if (into) put(k, { ...(d || {}), flow: d?.flow > 1 ? d.flow : 3, est: est && n > s ? true : est && !(d?.flow > 1) }); else if (d) put(k, { ...d, flow: 0, est: false }); } });
  }
};
function add(g) { const v = $('n-' + g).value.trim(); if (!v) return; if ([...S.cfg[g], ...(g === 'tags' ? SYM : [])].some(x => x.toLowerCase() === v.toLowerCase())) return say(`${v} is already on the list.`); cfg({ [g]: [...S.cfg[g], v] }); render(); $('n-' + g)?.focus(); }
document.addEventListener('submit', e => { e.preventDefault(); F[e.target.dataset.form]?.(e.target); });
document.addEventListener('change', async e => {
  const t = e.target; if (t.dataset.track) cfg({ hide: t.checked ? S.cfg.hide.filter(x => x !== t.dataset.track) : [...S.cfg.hide, t.dataset.track] });
  else if (t.id === 'theme') { local.set('cycle-theme', t.value || null); theme(); }
  else if (t.id === 'tsize') { local.set('cycle-size', t.value); size(); }
  else if (t.id === 'c-mode') $('c-lmp-w').hidden = t.value !== 'pregnant'; else if (t.id === 'photo' && t.files[0]) photo(t.files[0]); else if (t.id === 'qy') { qy = t.value; $('hits').innerHTML = hits(); }
  else if (t.id === 'restore' && t.files[0]) { try { const b = JSON.parse(await t.files[0].text()); if (b.app !== 'cycle-tracker') throw 0; b.wiped = 0; for (const [k, d] of Object.entries(b.days || {})) if (d && !d.del) { if (S.days[k]?.del) d.t = stamp(); else if (S.wiped && !(d.t > S.wiped)) d.t = S.wiped + 1; } if (b.cfg && !S.cfg.setup) b.cfg.t = stamp(); S = E.merge(S, b); persist(); render(); say('Your data was imported and combined with what was here.'); } catch { say('That file is not a backup from this app.'); } t.value = ''; }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { q = e.target.value; $('hits').innerHTML = hits(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) { saveFields(); if (Google.active() && dirty) sync(); if (!picking) lock(); } else { setTimeout(() => { picking = false; }, 500); if (today() !== seen) { seen = today(); setView(seen); if (!$('dlg').open) render(); } if (Google.active()) sync(); } });
addEventListener('pagehide', saveFields); addEventListener('online', () => sync());
addEventListener('storage', e => { if (e.key === 'cycle-data' && e.newValue) { S = E.merge(S, load()); if (!$('dlg').open) render(); } });
setInterval(() => { if (!document.hidden && today() !== seen && !$('dlg').open) { seen = today(); setView(seen); render(); } }, 60000);

function size() { const z = ['1.15', '1.3'].includes(local.get('cycle-size')) ? local.get('cycle-size') : ''; $('app').style.zoom = z; $('dlg-b').style.zoom = z; }
function theme() { const t = local.get('cycle-theme'); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }
/* behave like an app: no pinch or double-tap zoom (text size is a setting instead) */
for (const g of ['gesturestart', 'gesturechange']) document.addEventListener(g, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
/* Android's back button: close what is open, else go to Today, else leave */
window.appBack = () => { if (!$('lock').hidden) return false; if ($('dlg').open) { $('dlg').close(); return true; } if (tab !== 'today') { go('today'); return true; } return false; };
/* swipe the calendar sideways to change month */
let sx = 0, sy = 0, one = false;
$('v-cal').addEventListener('touchstart', e => { one = e.touches.length === 1; sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
$('v-cal').addEventListener('touchend', e => { const x = e.changedTouches[0].clientX - sx, y = e.changedTouches[0].clientY - sy; if (one && Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y)) A.step({ dataset: { v: (x < 0 ? 1 : -1) * (yearView ? 12 : 1) } }); one = false; }, { passive: true });
size(); theme(); bg(); motion('enter'); render(); lock(); const m = Google.take(); if (m) say(m); if (Google.active()) sync(); if (Date.now() - (+local.get('cycle-checked') || 0) > 864e5) checkUpdate(true);
navigator.storage?.persist?.().catch(() => {}); if (!window.Native && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
