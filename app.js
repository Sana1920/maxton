import { METHODS, getMethod, mucusCategory, MUCUS_LABEL, fmtTemp } from './engine.js';
import { ONBOARDING, LEXIKON } from './help.js';

const APP_VERSION = '0.1.0';

// ================================================================ Datum
const pad = (n) => String(n).padStart(2, '0');
function todayISO() {
  const n = new Date();
  return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
}
const toUTC = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const addDays = (s, k) => new Date(toUTC(s) + k * 864e5).toISOString().slice(0, 10);
const diffDays = (a, b) => Math.round((toUTC(a) - toUTC(b)) / 864e5);
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const fmtLong = (s) => { const d = new Date(toUTC(s)); return `${WD[d.getUTCDay()]}, ${d.getUTCDate()}. ${MON[d.getUTCMonth()]}`; };
const fmtShort = (s) => { const [y, m, d] = s.split('-'); return `${d}.${m}.`; };
const fmtFull = (s) => { const [y, m, d] = s.split('-'); return `${d}.${m}.${y}`; };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ================================================================ Speicher
const DB_NAME = 'zyklusblatt';
const STORE = 'kv';
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function loadData() {
  try {
    const db = await openDB();
    return await new Promise((res, rej) => {
      const q = db.transaction(STORE).objectStore(STORE).get('data');
      q.onsuccess = () => res(q.result || null);
      q.onerror = () => rej(q.error);
    });
  } catch (e) {
    try { return JSON.parse(localStorage.getItem('zyklusblatt-data')); } catch { return null; }
  }
}
async function persist() {
  const copy = JSON.parse(JSON.stringify(data));
  try {
    const db = await openDB();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(copy, 'data');
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  } catch (e) {
    try { localStorage.setItem('zyklusblatt-data', JSON.stringify(copy)); } catch { toast('Speichern fehlgeschlagen'); }
  }
}

const DEFAULT_SETTINGS = {
  method: 'sensiplan',
  enabledMethods: ['sensiplan'],
  site: 'oral',
  priorCycles: 0,
  priorEarliest: null,
  onboarded: false,
  lastExport: null,
};
let data = { settings: { ...DEFAULT_SETTINGS }, days: {}, cycleStarts: [], cycleFlags: {} };
const ui = { tab: 'heute', date: todayISO(), cycleIdx: null, persisted: null };

// ================================================================ Zyklen und Auswertung
function buildCycles() {
  const starts = [...data.cycleStarts].sort();
  const today = todayISO();
  const lastData = Object.keys(data.days).sort().pop() || today;
  const horizon = lastData > today ? lastData : today;
  return starts.map((s, k) => {
    const next = starts[k + 1];
    let end = next ? addDays(next, -1) : horizon;
    if (end < s) end = s;
    const len = diffDays(end, s) + 1;
    const days = [];
    for (let i = 0; i < len; i++) {
      const date = addDays(s, i);
      const e = data.days[date] || {};
      days.push({ cycleDay: i + 1, date, temp: e.temp ?? null, excluded: !!e.excluded, mucus: mucusCategory(e.feeling, e.appearance), entry: e });
    }
    return { index: k, start: s, end, complete: !!next, days, afterHormonal: !!(data.cycleFlags[s] && data.cycleFlags[s].afterHormonal) };
  });
}

function evaluateAll() {
  const cs = buildCycles();
  const method = getMethod(data.settings.method);
  let completed = Number(data.settings.priorCycles) || 0;
  let earliest = data.settings.priorEarliest ? Number(data.settings.priorEarliest) : null;
  for (const c of cs) {
    c.ctx = { completedCycles: completed, earliestFirstHigher: earliest, afterHormonal: c.afterHormonal };
    c.ev = method.evaluate(c.days, c.ctx);
    if (c.complete && c.ev.temp.status === 'confirmed') {
      completed++;
      earliest = earliest == null ? c.ev.temp.firstHigher : Math.min(earliest, c.ev.temp.firstHigher);
    }
  }
  cs.completedCount = completed;
  cs.earliest = earliest;
  return cs;
}

const cycleFor = (cs, date) => cs.find((c) => c.start <= date && date <= c.end) || null;

const STATUS_TEXT = { fertile: 'Fruchtbar', infertile: 'Unfruchtbar', evening: 'Ab heute Abend unfruchtbar' };

// ================================================================ Darstellung
const view = document.getElementById('view');
const sheet = document.getElementById('sheet');

function render() {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === ui.tab));
  const cs = evaluateAll();
  if (ui.tab === 'heute') view.innerHTML = renderHeute(cs);
  else if (ui.tab === 'kurve') {
    view.innerHTML = renderKurve(cs);
    const w = document.getElementById('chartwrap');
    if (w) w.scrollLeft = w.scrollWidth; // neueste Tage zeigen
  }
  else if (ui.tab === 'zyklen') view.innerHTML = renderZyklen(cs);
  else view.innerHTML = renderMehr(cs);
}

const icon = {
  left: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
};

function seg(field, value, options, cls = '') {
  return `<div class="seg ${cls}">${options.map(([v, label, sub]) =>
    `<button data-action="set" data-field="${field}" data-value="${v}" class="${value === v ? 'on' : ''}" aria-pressed="${value === v}">${label}${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div>`;
}

function learningPhase(cs) {
  return (cs.completedCount || 0) < 3;
}

// ---------------------------------------------------------------- Heute
function renderHeute(cs) {
  const date = ui.date;
  const today = todayISO();
  const e = data.days[date] || {};
  const c = cycleFor(cs, date);
  const cd = c ? diffDays(date, c.start) + 1 : null;
  const st = c && c.ev.status[cd];
  const isStart = data.cycleStarts.includes(date);
  const cat = mucusCategory(e.feeling, e.appearance);

  let banner = '';
  const hasData = Object.keys(data.days).length > 0;
  const last = data.settings.lastExport;
  if (hasData && (!last || diffDays(today, last.slice(0, 10)) >= 14)) {
    banner = `<div class="banner noprint"><span class="grow">${last ? `Letzte Sicherung vor ${diffDays(today, last.slice(0, 10))} Tagen.` : 'Du hast deine Daten noch nicht gesichert.'}</span><button class="btn" data-action="export-json">Sichern</button></div>`;
  }

  const showNewCycleHint = !isStart && ['leicht', 'mittel', 'stark'].includes(e.bleeding) && (!cd || cd > 10);

  return `
  <div class="head">
    <button class="iconbtn" data-action="day" data-delta="-1" aria-label="Vorheriger Tag">${icon.left}</button>
    <div class="title"><h1>${cd ? `Zyklustag ${cd}` : 'Kein Zyklus'}</h1><small>${date === today ? 'Heute, ' : ''}${fmtLong(date)}</small></div>
    <button class="iconbtn" data-action="day" data-delta="1" aria-label="Nächster Tag" ${date >= today ? 'disabled' : ''}>${icon.right}</button>
  </div>
  <div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap">
    ${st ? `<span class="status ${st}">${STATUS_TEXT[st]}</span>` : `<span class="status none">Noch nicht ausgewertet</span>`}
    ${learningPhase(cs) ? `<button class="status none" style="border:0;cursor:pointer" data-action="help" data-id="grenzen">Lernphase</button>` : ''}
  </div>
  ${banner}
  ${showNewCycleHint ? `<div class="banner"><span class="grow">Beginnt heute deine Menstruation?</span><button class="btn" data-action="cycle-start">Neuer Zyklus</button></div>` : ''}

  <div class="card">
    <div class="label">Temperatur <button class="help" data-action="help" data-id="temp" aria-label="Hilfe Temperatur">?</button></div>
    <input class="temp-input" id="temp" inputmode="decimal" autocomplete="off" placeholder="36,50" value="${e.temp != null ? fmtTemp(Math.round(e.temp * 100)) : ''}" aria-label="Temperatur in Grad Celsius">
    <div class="err" id="temp-err" hidden></div>
    <div class="row" style="margin-top:8px;flex-wrap:wrap">
      <label class="row muted" style="font-size:14px">Uhrzeit <input type="time" id="time" value="${esc(e.time || '')}"></label>
      <span class="grow"></span>
      <span class="muted" style="font-size:14px">${{ oral: 'oral', vaginal: 'vaginal', rektal: 'rektal' }[data.settings.site]}</span>
    </div>
    <div class="toggle"><label for="disturbed">Störung (z. B. kurze Nacht, Alkohol, krank)</label><input type="checkbox" id="disturbed" ${e.disturbed ? 'checked' : ''}></div>
    ${e.disturbed ? `
      <input type="text" id="disturbNote" placeholder="Was war los?" value="${esc(e.disturbNote || '')}" style="width:100%;font:inherit;padding:8px 10px;border-radius:var(--radius);border:0.5px solid var(--line-strong);background:var(--bg);color:var(--text)">
      <div class="toggle"><label for="excluded">Wert ausklammern <button class="help" data-action="help" data-id="stoerung" aria-label="Hilfe Ausklammern">?</button></label><input type="checkbox" id="excluded" ${e.excluded ? 'checked' : ''}></div>` : ''}

    <div class="label">Zervixschleim – Empfinden <button class="help" data-action="help" data-id="schleim" aria-label="Hilfe Schleim">?</button></div>
    ${seg('feeling', e.feeling, [['t', 't', 'trocken'], ['ø', 'ø', 'nichts'], ['f', 'f', 'feucht'], ['n', 'nass', 'glitschig']])}
    <div class="label">Zervixschleim – Aussehen</div>
    ${seg('appearance', e.appearance, [['none', 'nichts', 'gesehen'], ['S', 'S', 'dicklich, weißlich'], ['S+', 'S+', 'glasig, spinnbar']])}
    ${cat ? `<p class="muted" style="font-size:13px;margin:8px 0 0">Eintrag für die Kurve: <span class="chip">${cat}</span> ${esc(MUCUS_LABEL[cat])}</p>` : ''}

    <div class="label">Blutung</div>
    ${seg('bleeding', e.bleeding, [['schmier', 'Schmier'], ['leicht', 'leicht'], ['mittel', 'mittel'], ['stark', 'stark']])}

    <details ${e.lh || e.sex || e.note ? 'open' : ''}>
      <summary>Weitere Angaben</summary>
      <div class="label">LH-Test</div>
      ${seg('lh', e.lh, [['neg', 'negativ'], ['pos', 'positiv']])}
      <div class="toggle"><label for="sex">Geschlechtsverkehr</label><input type="checkbox" id="sex" ${e.sex ? 'checked' : ''}></div>
      <div class="label">Notiz</div>
      <textarea id="note" placeholder="Mittelschmerz, Stimmung, Medikamente …">${esc(e.note || '')}</textarea>
    </details>

    <div class="toggle" style="margin-top:10px">
      ${isStart
        ? `<span>Hier beginnt Zyklus ${data.cycleStarts.slice().sort().indexOf(date) + 1}</span><button class="btn" data-action="cycle-unstart">Entfernen</button>`
        : `<span class="muted" style="font-size:14px">Erster Tag einer echten Menstruation?</span><button class="btn" data-action="cycle-start">Neuer Zyklus beginnt hier</button>`}
    </div>
  </div>`;
}

function updateEntry(date, patch) {
  const e = { ...(data.days[date] || {}), ...patch };
  for (const k of Object.keys(e)) if (e[k] === null || e[k] === '' || e[k] === false || e[k] === undefined) delete e[k];
  if (!e.disturbed) { delete e.disturbNote; }
  if (Object.keys(e).length) data.days[date] = e; else delete data.days[date];
  persist();
}

function parseTemp(str) {
  const s = String(str).trim().replace(',', '.');
  if (!s) return { value: null };
  if (!/^\d{2}(\.\d{1,2})?$/.test(s)) return { error: 'Bitte als Zahl eingeben, z. B. 36,45' };
  const v = Number(s);
  if (v < 35 || v > 39) return { error: 'Der Wert sollte zwischen 35,00 und 39,00 °C liegen' };
  return { value: Math.round(v * 100) / 100 };
}

// ---------------------------------------------------------------- Kurve
function renderKurve(cs) {
  if (!cs.length) return `<h1>Kurve</h1><div class="card"><p>Noch kein Zyklus erfasst. Markiere unter „Heute“ den ersten Tag deiner Menstruation.</p></div>`;
  if (ui.cycleIdx == null || ui.cycleIdx >= cs.length) ui.cycleIdx = cs.length - 1;
  const c = cs[ui.cycleIdx];
  const ev = c.ev;
  const today = todayISO();
  const isCurrent = !c.complete;
  const cdToday = isCurrent ? diffDays(today, c.start) + 1 : null;
  const st = cdToday && ev.status[cdToday];
  let summary;
  if (isCurrent && st) summary = `<span class="status ${st}">Heute: ${STATUS_TEXT[st]}</span>`;
  else if (ev.infertileFrom) summary = `<span class="status infertile">Unfruchtbar ab ZT ${ev.infertileFrom} abends</span>`;
  else summary = `<span class="status none">Keine Auswertung nach dem Eisprung</span>`;

  return `
  <div class="head">
    <button class="iconbtn" data-action="cycle" data-delta="-1" aria-label="Vorheriger Zyklus" ${ui.cycleIdx === 0 ? 'disabled' : ''}>${icon.left}</button>
    <div class="title"><h1>Zyklus ${c.index + 1}</h1><small>${fmtFull(c.start)} – ${c.complete ? fmtFull(c.end) : 'heute'} · ${c.days.length} Tage · ${getMethod(data.settings.method).name}</small></div>
    <button class="iconbtn" data-action="cycle" data-delta="1" aria-label="Nächster Zyklus" ${ui.cycleIdx === cs.length - 1 ? 'disabled' : ''}>${icon.right}</button>
  </div>
  <div class="card">
    <div class="chartwrap" id="chartwrap">${chartSVG(c, today)}</div>
    <div class="legend">
      <span><i style="background:var(--infertile-bg);border:1px solid var(--infertile)"></i>unfruchtbar</span>
      <span><i style="background:var(--fertile-bg);border:1px solid var(--fertile)"></i>fruchtbar</span>
      <span><i style="background:var(--cover);height:2px;border-radius:0"></i>Hilfslinie</span>
      <span>○ ausgeklammert</span>
    </div>
  </div>
  <div class="card">
    <div style="margin-bottom:10px">${summary}</div>
    <ul class="notes">${ev.notes.map((n) => `<li>${esc(n.t)}</li>`).join('')}</ul>
    <p class="muted" style="font-size:13px;margin:10px 0 0">Tippe auf einen Tag in der Kurve, um ihn zu bearbeiten. <button class="help" style="width:auto;padding:0 8px;border-radius:10px" data-action="help" data-id="hilfslinie">Regeln</button></p>
  </div>
  <button class="btn block noprint" data-action="print">Kurve drucken oder als PDF sichern</button>`;
}

function chartSVG(c, today) {
  const ev = c.ev;
  const days = c.days;
  const n = Math.max(days.length, 24);
  const colW = 24, left = 44, top = 18;
  const temps = days.filter((d) => d.temp != null).map((d) => d.temp);
  let lo = 36.2, hi = 37.0;
  if (temps.length) {
    lo = Math.min(lo, Math.floor((Math.min(...temps) - 0.05) * 20) / 20);
    hi = Math.max(hi, Math.ceil((Math.max(...temps) + 0.05) * 20) / 20);
  }
  const rowH = 11;
  const steps = Math.round((hi - lo) / 0.05);
  const plotH = steps * rowH;
  const y = (t) => top + ((hi - t) / 0.05) * rowH;
  const x = (cd) => left + (cd - 0.5) * colW;
  const W = left + n * colW + 6;
  const rowY0 = top + plotH + 8;
  const R = 18;
  const rows = ['Datum', 'ZT', 'Schleim', 'HP', 'Blutung', 'Status'];
  const H = rowY0 + rows.length * R + 4;
  const s = [];
  s.push(`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Zykluskurve" xmlns="http://www.w3.org/2000/svg">`);

  // Hintergrund nach Status
  for (const d of days) {
    const stt = ev.status[d.cycleDay];
    if (!stt) continue;
    const fill = stt === 'infertile' ? 'var(--infertile-bg)' : 'none';
    if (fill !== 'none') s.push(`<rect x="${left + (d.cycleDay - 1) * colW}" y="${top}" width="${colW}" height="${plotH}" fill="${fill}" opacity="0.55"/>`);
  }
  // Heute
  if (!c.complete) {
    const cdT = diffDays(today, c.start) + 1;
    if (cdT >= 1 && cdT <= n) s.push(`<rect x="${left + (cdT - 1) * colW}" y="${top - 14}" width="${colW}" height="${H - top + 10}" fill="var(--accent)" opacity="0.08"/>`);
  }
  // Raster
  for (let i = 0; i <= steps; i++) {
    const t = hi - i * 0.05;
    const major = Math.round(t * 100) % 10 === 0;
    s.push(`<line x1="${left}" x2="${left + n * colW}" y1="${top + i * rowH}" y2="${top + i * rowH}" stroke="var(--line${major ? '-strong' : ''})" stroke-width="${major ? 0.6 : 0.4}"/>`);
    if (major) s.push(`<text x="${left - 6}" y="${top + i * rowH + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${t.toFixed(1).replace('.', ',')}</text>`);
  }
  for (let i = 0; i <= n; i++) s.push(`<line x1="${left + i * colW}" x2="${left + i * colW}" y1="${top}" y2="${H - 4}" stroke="var(--line)" stroke-width="0.4"/>`);

  // Hilfslinie
  const tp = ev.temp;
  if (tp && tp.cover) {
    const x1 = left + (tp.lows[0] - 1) * colW;
    s.push(`<line x1="${x1}" x2="${left + n * colW}" y1="${y(tp.cover / 100)}" y2="${y(tp.cover / 100)}" stroke="var(--cover)" stroke-width="1.5" stroke-dasharray="5 3"/>`);
  }
  // Temperaturlinie
  const valid = days.filter((d) => d.temp != null && !d.excluded);
  if (valid.length > 1) s.push(`<polyline fill="none" stroke="var(--temp)" stroke-width="1.6" points="${valid.map((d) => `${x(d.cycleDay)},${y(d.temp)}`).join(' ')}"/>`);
  const highs = tp && tp.highs ? tp.highs : [];
  for (const d of days) {
    if (d.temp == null) continue;
    if (d.excluded) s.push(`<circle cx="${x(d.cycleDay)}" cy="${y(d.temp)}" r="3.5" fill="var(--card)" stroke="var(--temp)" stroke-width="1.4"/>`);
    else s.push(`<circle cx="${x(d.cycleDay)}" cy="${y(d.temp)}" r="${highs.includes(d.cycleDay) ? 4.2 : 3.4}" fill="var(--temp)"/>`);
    const hi_ = highs.indexOf(d.cycleDay);
    if (hi_ >= 0 && !d.excluded) s.push(`<text x="${x(d.cycleDay)}" y="${y(d.temp) - 8}" text-anchor="middle" font-size="11" font-weight="600" fill="var(--temp)">${hi_ + 1}</text>`);
  }

  // Zeilen unten
  rows.forEach((r, i) => s.push(`<text x="${left - 6}" y="${rowY0 + i * R + 13}" text-anchor="end" font-size="10" fill="var(--muted)">${r}</text>`));
  const peak = ev.mucus && ev.mucus.peak;
  for (let cd = 1; cd <= n; cd++) {
    const d = days[cd - 1];
    const cx = x(cd);
    const date = d ? d.date : addDays(c.start, cd - 1);
    s.push(`<text x="${cx}" y="${rowY0 + 13}" text-anchor="middle" font-size="10" fill="var(--muted)">${Number(date.slice(8))}</text>`);
    s.push(`<text x="${cx}" y="${rowY0 + R + 13}" text-anchor="middle" font-size="11" fill="var(--text)">${cd}</text>`);
    if (d && d.mucus) s.push(`<text x="${cx}" y="${rowY0 + 2 * R + 13}" text-anchor="middle" font-size="11" font-weight="${d.mucus === 'S+' ? 700 : 400}" fill="var(--text)">${d.mucus}</text>`);
    if (peak) {
      const k = cd - peak;
      const lab = k === 0 ? 'HP' : k >= 1 && k <= 3 ? String(k) : '';
      if (lab) s.push(`<text x="${cx}" y="${rowY0 + 3 * R + 13}" text-anchor="middle" font-size="10" font-weight="600" fill="var(--accent)">${lab}</text>`);
    }
    const bl = d && d.entry.bleeding;
    if (bl) {
      const hgt = { schmier: 3, leicht: 7, mittel: 11, stark: 14 }[bl];
      s.push(`<rect x="${cx - 6}" y="${rowY0 + 5 * R - 2 - hgt}" width="12" height="${hgt}" rx="2" fill="#c0392b" opacity="${bl === 'schmier' ? 0.5 : 0.85}"/>`);
    }
    const stt = d && ev.status[cd];
    if (stt) {
      const yy = rowY0 + 5 * R + 3, ww = colW - 4, xx = left + (cd - 1) * colW + 2;
      if (stt === 'evening') {
        s.push(`<rect x="${xx}" y="${yy}" width="${ww / 2}" height="12" fill="var(--fertile)" opacity="0.75"/><rect x="${xx + ww / 2}" y="${yy}" width="${ww / 2}" height="12" fill="var(--infertile)" opacity="0.75"/>`);
      } else {
        s.push(`<rect x="${xx}" y="${yy}" width="${ww}" height="12" rx="3" fill="var(--${stt === 'infertile' ? 'infertile' : 'fertile'})" opacity="0.75"/>`);
      }
    }
    if (d) s.push(`<rect x="${left + (cd - 1) * colW}" y="0" width="${colW}" height="${H}" fill="transparent" style="cursor:pointer" data-action="goto" data-date="${date}"><title>${fmtFull(date)}</title></rect>`);
  }
  s.push('</svg>');
  return s.join('');
}

// ---------------------------------------------------------------- Zyklen
function renderZyklen(cs) {
  const done = cs.filter((c) => c.complete);
  const lens = done.map((c) => c.days.length);
  const avg = lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : null;
  const startRule = cs.length ? cs[cs.length - 1].ev.start : null;
  const ruleText = !startRule ? '–' : startRule.rule === 'keine' ? 'keine' : startRule.rule === '5tage' ? '5-Tage' : `Minus-8 (ZT 1–${startRule.limit})`;
  return `
  <h1>Zyklen</h1>
  <div class="card">
    <div class="stats">
      <div class="stat"><b>${cs.length}</b><span>Zyklen erfasst</span></div>
      <div class="stat"><b>${avg ?? '–'}</b><span>Ø Zykluslänge (Tage)</span></div>
      <div class="stat"><b>${lens.length ? `${Math.min(...lens)}–${Math.max(...lens)}` : '–'}</b><span>kürzester – längster</span></div>
      <div class="stat"><b>${cs.earliest ?? '–'}</b><span>frühester erster höherer Wert (ZT)</span></div>
    </div>
    <p class="muted" style="font-size:13px;margin:10px 0 0">Regel für den Zyklusbeginn: <b>${ruleText}</b> · ${cs.completedCount} von 12 Zyklen mit Temperaturauswertung für die Minus-8-Regel <button class="help" data-action="help" data-id="start" aria-label="Hilfe">?</button></p>
  </div>
  <div class="card">
    ${cs.length ? `<ul class="list">${cs.slice().reverse().map((c) => {
      const ev = c.ev;
      const bits = [];
      if (ev.temp.status === 'confirmed') bits.push(`1. höherer Wert ZT ${ev.temp.firstHigher}`);
      if (ev.mucus.status === 'confirmed') bits.push(`HP ZT ${ev.mucus.peak}`);
      if (ev.infertileFrom) bits.push(`unfruchtbar ab ZT ${ev.infertileFrom}`);
      return `<li data-action="open-cycle" data-idx="${c.index}"><div class="row between"><b>Zyklus ${c.index + 1}</b><span class="muted">${c.complete ? `${c.days.length} Tage` : 'läuft'}</span></div>
      <div class="muted" style="font-size:14px">${fmtFull(c.start)} – ${c.complete ? fmtFull(c.end) : 'heute'}${c.afterHormonal ? ' · nach hormoneller Verhütung' : ''}</div>
      ${bits.length ? `<div style="font-size:14px">${bits.join(' · ')}</div>` : ''}</li>`;
    }).join('')}</ul>` : '<p>Noch keine Zyklen.</p>'}
  </div>`;
}

// ---------------------------------------------------------------- Mehr
function renderMehr(cs) {
  const s = data.settings;
  const cur = cs.length ? cs[cs.length - 1] : null;
  return `
  <h1>Mehr</h1>
  <div class="card">
    <h2>Methoden</h2>
    <p class="muted" style="font-size:13px">Aktiviere die Methoden, die du nutzen möchtest, und wähle, nach welcher ausgewertet wird.</p>
    ${METHODS.map((m) => {
      const enabled = s.enabledMethods.includes(m.id);
      return `<div class="toggle" style="align-items:flex-start">
        <div class="grow"><label class="row"><input type="radio" name="method" data-action="method" value="${m.id}" ${s.method === m.id ? 'checked' : ''} ${!m.available || !enabled ? 'disabled' : ''}> <b>${m.name}</b>${m.available ? '' : ' <small>· in Vorbereitung</small>'}</label>
        <div class="muted" style="font-size:13px">${m.description}</div></div>
        <input type="checkbox" data-action="enable-method" value="${m.id}" ${enabled ? 'checked' : ''} ${!m.available ? 'disabled' : ''} aria-label="${m.name} aktivieren">
      </div>`;
    }).join('')}
  </div>

  <div class="card">
    <h2>Messung und Vorerfahrung</h2>
    <div class="toggle"><label for="site">Messort</label>
      <select id="site">${['oral', 'vaginal', 'rektal'].map((v) => `<option value="${v}" ${s.site === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    ${cur ? `<div class="toggle"><label for="afterHormonal">Aktueller Zyklus ist der erste nach hormoneller Verhütung</label><input type="checkbox" id="afterHormonal" ${cur.afterHormonal ? 'checked' : ''}></div>` : ''}
    <details>
      <summary>Frühere Zyklen von Papier oder aus einem Kurs</summary>
      <p class="muted" style="font-size:13px;margin-top:8px">Nur ausfüllen, wenn du ausgewertete Kurven aus der Zeit vor dieser App hast. Das beeinflusst die Minus-8-Regel.</p>
      <div class="toggle"><label for="priorCycles">Anzahl ausgewerteter Zyklen</label><input type="number" id="priorCycles" min="0" max="200" style="width:90px" value="${s.priorCycles || ''}"></div>
      <div class="toggle"><label for="priorEarliest">Frühester erster höherer Wert (Zyklustag)</label><input type="number" id="priorEarliest" min="6" max="40" style="width:90px" value="${s.priorEarliest || ''}"></div>
    </details>
  </div>

  <div class="card">
    <h2>Daten</h2>
    <p class="muted" style="font-size:13px">Deine Daten liegen nur auf diesem Gerät${ui.persisted === true ? ' und sind als dauerhaft gespeichert markiert' : ''}. ${s.lastExport ? `Letzte Sicherung: ${fmtFull(s.lastExport.slice(0, 10))}.` : 'Noch keine Sicherung.'}</p>
    <div style="display:grid;gap:8px">
      <button class="btn block primary" data-action="export-json">Sicherung exportieren (JSON)</button>
      <button class="btn block" data-action="import">Sicherung importieren</button>
      <button class="btn block" data-action="export-csv">Als Tabelle exportieren (CSV)</button>
    </div>
    <input type="file" id="importfile" accept="application/json,.json" hidden>
  </div>

  <div class="card">
    <h2>Einweisung und Lexikon</h2>
    <ul class="list">
      <li data-action="onboarding">Einweisung erneut ansehen</li>
      ${LEXIKON.map((l) => `<li data-action="help" data-id="${l.id}">${l.title}</li>`).join('')}
    </ul>
  </div>

  <div class="card">
    <button class="btn block danger" data-action="wipe">Alle Daten löschen</button>
    <p class="muted" style="font-size:12px;margin:10px 0 0;text-align:center">Zyklusblatt ${APP_VERSION} · Keine Verbindung zu Servern, keine Werbung, kein Tracking.<br>Kein Medizinprodukt und kein Ersatz für einen NFP-Kurs.</p>
  </div>`;
}

// ================================================================ Sheets (Dialoge)
function openSheet(html, full = false) {
  sheet.innerHTML = `<div class="panel ${full ? 'full' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  sheet.hidden = false;
}
function closeSheet() { sheet.hidden = true; sheet.innerHTML = ''; }
sheet.addEventListener('click', (e) => { if (e.target === sheet && data.settings.onboarded) closeSheet(); });

function showHelp(id) {
  const item = LEXIKON.find((l) => l.id === id);
  if (!item) return;
  openSheet(`<h1>${item.title}</h1><div style="margin-top:10px">${item.body.startsWith('<') ? item.body : `<p>${item.body}</p>`}</div><button class="btn block" style="margin-top:12px" data-sheet="close">Schließen</button>`);
}

function confirmSheet(title, text, okLabel, onOk, danger = false) {
  openSheet(`<h1>${title}</h1><p style="margin-top:8px">${text}</p><div style="display:grid;gap:8px;margin-top:14px">
    <button class="btn block ${danger ? 'danger' : 'primary'}" data-sheet="ok">${okLabel}</button><button class="btn block" data-sheet="close">Abbrechen</button></div>`);
  sheet._ok = onOk;
}

let onbStep = 0;
function showOnboarding(step = 0) {
  onbStep = step;
  const total = ONBOARDING.length + (data.settings.onboarded ? 0 : 1);
  const dots = `<div class="dots">${Array.from({ length: total }, (_, i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>`;
  if (step < ONBOARDING.length) {
    const sl = ONBOARDING[step];
    openSheet(`<div style="flex:1;overflow-y:auto"><h1>${sl.title}</h1><div style="margin-top:12px">${sl.body}</div></div>${dots}
      <div class="row">${step > 0 ? '<button class="btn" data-sheet="onb-back">Zurück</button>' : ''}<span class="grow"></span>
      <button class="btn primary" data-sheet="onb-next">${step === total - 1 ? 'Fertig' : 'Weiter'}</button></div>`, true);
  } else {
    openSheet(`<div style="flex:1;overflow-y:auto"><h1>Los geht's</h1>
      <p style="margin-top:12px">Wann hat deine letzte Menstruation begonnen? Das ist Tag 1 deines aktuellen Zyklus.</p>
      <input type="date" id="onb-start" max="${todayISO()}" value="${todayISO()}" style="width:100%">
      <div class="err" id="onb-err" hidden></div>
      <div class="toggle" style="margin-top:14px"><label for="onb-hormonal">Hast du in diesem oder im letzten Zyklus hormonell verhütet (Pille, Hormonspirale, Ring …)?</label><input type="checkbox" id="onb-hormonal"></div>
      <div class="toggle"><label for="onb-site">Wo misst du?</label><select id="onb-site"><option value="oral" selected>oral</option><option value="vaginal">vaginal</option><option value="rektal">rektal</option></select></div>
      </div>${dots}
      <div class="row"><button class="btn" data-sheet="onb-back">Zurück</button><span class="grow"></span><button class="btn primary" data-sheet="onb-finish">Starten</button></div>`, true);
  }
}

sheet.addEventListener('click', (e) => {
  const b = e.target.closest('[data-sheet]');
  if (!b) return;
  const a = b.dataset.sheet;
  if (a === 'close') closeSheet();
  else if (a === 'ok') { const f = sheet._ok; closeSheet(); f && f(); }
  else if (a === 'onb-next') {
    if (onbStep + 1 < ONBOARDING.length || !data.settings.onboarded) showOnboarding(onbStep + 1);
    else closeSheet();
  } else if (a === 'onb-back') showOnboarding(Math.max(0, onbStep - 1));
  else if (a === 'onb-finish') {
    const v = document.getElementById('onb-start').value;
    const err = document.getElementById('onb-err');
    if (!v || v > todayISO()) { err.textContent = 'Bitte ein Datum bis heute wählen.'; err.hidden = false; return; }
    if (!data.cycleStarts.includes(v)) data.cycleStarts.push(v);
    if (document.getElementById('onb-hormonal').checked) data.cycleFlags[v] = { afterHormonal: true };
    data.settings.site = document.getElementById('onb-site').value;
    data.settings.onboarded = true;
    persist();
    closeSheet();
    ui.tab = 'heute';
    ui.date = todayISO();
    render();
  }
});

// ================================================================ Export / Import
async function shareOrDownload(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  return true;
}

async function exportJSON() {
  const payload = { app: 'zyklusblatt', format: 1, exportedAt: new Date().toISOString(), ...data };
  const ok = await shareOrDownload(`zyklusblatt-sicherung-${todayISO()}.json`, JSON.stringify(payload, null, 1), 'application/json');
  if (ok) { data.settings.lastExport = new Date().toISOString(); persist(); render(); toast('Sicherung erstellt'); }
}

function exportCSV() {
  const cs = evaluateAll();
  const head = ['Datum', 'Zyklus', 'Zyklustag', 'Temperatur', 'Uhrzeit', 'Störung', 'Ausgeklammert', 'Empfinden', 'Aussehen', 'Schleim', 'Blutung', 'LH', 'Verkehr', 'Status', 'Notiz'];
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [head.join(';')];
  for (const c of cs) for (const d of c.days) {
    const e = d.entry;
    lines.push([d.date, c.index + 1, d.cycleDay, e.temp != null ? String(e.temp).replace('.', ',') : '', e.time, e.disturbed ? (e.disturbNote || 'ja') : '', e.excluded ? 'ja' : '',
      e.feeling, e.appearance, d.mucus, e.bleeding, e.lh, e.sex ? 'ja' : '', STATUS_TEXT[c.ev.status[d.cycleDay]] || '', e.note].map(q).join(';'));
  }
  shareOrDownload(`zyklusblatt-${todayISO()}.csv`, '﻿' + lines.join('\r\n'), 'text/csv');
}

function importJSON(file) {
  const r = new FileReader();
  r.onload = () => {
    let obj;
    try { obj = JSON.parse(r.result); } catch { toast('Die Datei ist keine gültige Sicherung.'); return; }
    if (!obj || obj.app !== 'zyklusblatt' || typeof obj.days !== 'object' || !Array.isArray(obj.cycleStarts)) { toast('Die Datei ist keine Zyklusblatt-Sicherung.'); return; }
    const nDays = Object.keys(obj.days).length;
    confirmSheet('Sicherung importieren?', `Die Sicherung enthält ${obj.cycleStarts.length} Zyklen und ${nDays} Tageseinträge. Deine aktuellen Daten werden dabei ersetzt.`, 'Importieren', () => {
      data = { settings: { ...DEFAULT_SETTINGS, ...(obj.settings || {}), onboarded: true }, days: obj.days, cycleStarts: obj.cycleStarts, cycleFlags: obj.cycleFlags || {} };
      persist(); ui.cycleIdx = null; render(); toast('Import abgeschlossen');
    });
  };
  r.readAsText(file);
}

let toastTimer;
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.setAttribute('role', 'status');
    t.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--tabbar) + 20px + env(safe-area-inset-bottom));background:var(--text);color:var(--bg);padding:10px 16px;border-radius:999px;font-size:14px;z-index:20;transition:opacity .2s';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.style.opacity = '0'; }, 2200);
}

// ================================================================ Ereignisse
document.getElementById('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  ui.tab = b.dataset.tab;
  if (ui.tab === 'kurve') ui.cycleIdx = null;
  render();
  window.scrollTo(0, 0);
});

view.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  if (a === 'day') {
    const nd = addDays(ui.date, Number(el.dataset.delta));
    if (nd <= todayISO()) { ui.date = nd; render(); }
  } else if (a === 'set') {
    const f = el.dataset.field;
    const cur = (data.days[ui.date] || {})[f];
    updateEntry(ui.date, { [f]: cur === el.dataset.value ? null : el.dataset.value });
    render();
  } else if (a === 'help') { e.preventDefault(); showHelp(el.dataset.id); }
  else if (a === 'cycle-start') {
    if (!data.cycleStarts.includes(ui.date)) data.cycleStarts.push(ui.date);
    data.cycleStarts.sort();
    persist(); render(); toast('Neuer Zyklus angelegt');
  } else if (a === 'cycle-unstart') {
    confirmSheet('Zyklusbeginn entfernen?', 'Die Einträge bleiben erhalten und werden dem vorherigen Zyklus zugeordnet.', 'Entfernen', () => {
      data.cycleStarts = data.cycleStarts.filter((d) => d !== ui.date);
      delete data.cycleFlags[ui.date];
      persist(); render();
    }, true);
  } else if (a === 'cycle') {
    ui.cycleIdx += Number(el.dataset.delta); render();
  } else if (a === 'goto') {
    ui.date = el.dataset.date; ui.tab = 'heute'; render(); window.scrollTo(0, 0);
  } else if (a === 'open-cycle') {
    ui.tab = 'kurve'; render(); ui.cycleIdx = Number(el.dataset.idx); render(); window.scrollTo(0, 0);
  } else if (a === 'print') window.print();
  else if (a === 'export-json') exportJSON();
  else if (a === 'export-csv') exportCSV();
  else if (a === 'import') document.getElementById('importfile').click();
  else if (a === 'onboarding') showOnboarding(0);
  else if (a === 'wipe') {
    confirmSheet('Alle Daten löschen?', 'Alle Zyklen, Einträge und Einstellungen werden von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen. Exportiere vorher eine Sicherung, falls du sie noch brauchst.', 'Endgültig löschen', () => {
      data = { settings: { ...DEFAULT_SETTINGS }, days: {}, cycleStarts: [], cycleFlags: {} };
      persist(); ui.tab = 'heute'; render(); showOnboarding(0);
    }, true);
  }
});

view.addEventListener('change', (e) => {
  const t = e.target;
  const id = t.id;
  if (id === 'temp') {
    const r = parseTemp(t.value);
    const err = document.getElementById('temp-err');
    if (r.error) { err.textContent = r.error; err.hidden = false; return; }
    err.hidden = true;
    const patch = { temp: r.value };
    const cur = data.days[ui.date] || {};
    if (r.value != null && !cur.time) {
      const n = new Date();
      if (ui.date === todayISO()) patch.time = `${pad(n.getHours())}:${pad(n.getMinutes())}`;
    }
    updateEntry(ui.date, patch); render();
  } else if (id === 'time') updateEntry(ui.date, { time: t.value });
  else if (id === 'disturbed') { updateEntry(ui.date, { disturbed: t.checked, ...(t.checked ? {} : { excluded: false }) }); render(); }
  else if (id === 'disturbNote') updateEntry(ui.date, { disturbNote: t.value.trim() });
  else if (id === 'excluded') { updateEntry(ui.date, { excluded: t.checked }); render(); }
  else if (id === 'sex') updateEntry(ui.date, { sex: t.checked });
  else if (id === 'note') updateEntry(ui.date, { note: t.value.trim() });
  else if (id === 'site') {
    data.settings.site = t.value; persist();
    toast('Wechsle den Messort möglichst nur zu Beginn eines Zyklus.');
  } else if (id === 'afterHormonal') {
    const cs = buildCycles();
    const cur = cs[cs.length - 1];
    if (t.checked) data.cycleFlags[cur.start] = { afterHormonal: true }; else delete data.cycleFlags[cur.start];
    persist();
  } else if (id === 'priorCycles') { data.settings.priorCycles = Math.max(0, Number(t.value) || 0); persist(); }
  else if (id === 'priorEarliest') { const v = Number(t.value); data.settings.priorEarliest = v >= 6 && v <= 40 ? v : null; persist(); }
  else if (id === 'importfile') { if (t.files[0]) importJSON(t.files[0]); t.value = ''; }
  else if (t.dataset.action === 'enable-method') {
    const set = new Set(data.settings.enabledMethods);
    if (t.checked) set.add(t.value); else set.delete(t.value);
    if (!set.size) { t.checked = true; toast('Mindestens eine Methode muss aktiv sein.'); return; }
    data.settings.enabledMethods = [...set];
    if (!set.has(data.settings.method)) data.settings.method = [...set][0];
    persist(); render();
  } else if (t.dataset.action === 'method') { data.settings.method = t.value; persist(); render(); }
});

// Temperatur mit Enter bestätigen
view.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'temp') e.target.blur(); });

// ================================================================ Start
async function init() {
  const saved = await loadData();
  if (saved) data = { ...data, ...saved, settings: { ...DEFAULT_SETTINGS, ...(saved.settings || {}) } };
  render();
  if (!data.settings.onboarded) showOnboarding(0);
  try {
    if (navigator.storage && navigator.storage.persist) ui.persisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch { /* nicht unterstützt */ }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  // Nach Mitternacht oder beim Zurückkehren zur App auf heute springen
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ui.tab === 'heute' && ui.date < todayISO() && !document.activeElement?.matches('input,textarea')) {
      ui.date = todayISO(); render();
    }
  });
}
init();
