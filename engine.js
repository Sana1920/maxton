// Auswertekern – reine Funktionen ohne Abhängigkeiten von der Oberfläche.
// Jede Methode bekommt die Tage eines Zyklus und einen Kontext und liefert
// eine Auswertung mit Begründung zurück.

export const MUCUS_ORDER = { 't': 0, 'ø': 1, 'f': 2, 'S': 3, 'S+': 4 };

export const MUCUS_LABEL = {
  't': 'trocken',
  'ø': 'nichts gefühlt, nichts gesehen',
  'f': 'feucht',
  'S': 'Schleim: dicklich, weißlich, klebrig',
  'S+': 'Schleim: glasig, spinnbar oder nass/glitschig',
};

// Empfinden: t (trocken), ø (nichts), f (feucht), n (nass/glitschig/rutschig)
// Aussehen: none (nichts gesehen), S, S+
export function mucusCategory(feeling, appearance) {
  if (!feeling && !appearance) return null;
  if (appearance === 'S+' || feeling === 'n') return 'S+';
  if (appearance === 'S') return 'S';
  if (feeling === 'f') return 'f';
  if (feeling === 'ø') return 'ø';
  if (feeling === 't') return 't';
  if (appearance === 'none') return 'ø';
  return null;
}

const h = (t) => Math.round(t * 100); // Temperatur in Hundertstel, um Rundungsfehler zu vermeiden
export const fmtTemp = (v100) => (v100 / 100).toFixed(2).replace('.', ',');

// ---------------------------------------------------------------- Temperatur
// Sensiplan: Eine erste höhere Messung liegt über allen 6 vorangehenden Werten.
// Die Hilfslinie liegt auf dem höchsten dieser 6 Werte.
// Normalfall: 3 aufeinanderfolgende höhere Messungen über der Hilfslinie,
//   die dritte mindestens 0,20 °C darüber.
// Ausnahme 1: Liegt die dritte nicht 0,20 °C darüber, muss eine vierte Messung
//   über der Hilfslinie liegen.
// Ausnahme 2: Eine der höheren Messungen darf auf oder unter die Hilfslinie
//   fallen; sie zählt nicht mit. Die dritte gezählte Messung muss 0,20 °C darüber liegen.
// Die beiden Ausnahmen dürfen nicht kombiniert werden.
// Ausgeklammerte (gestörte) und fehlende Werte werden übersprungen.
export function evaluateTemperature(days) {
  const vals = days
    .filter((d) => d.temp != null && !d.excluded)
    .map((d) => ({ cd: d.cycleDay, v: h(d.temp) }));

  for (let i = 6; i < vals.length; i++) {
    const lows = vals.slice(i - 6, i);
    const cover = Math.max(...lows.map((x) => x.v));
    if (vals[i].v <= cover) continue;
    const res = checkHighs(vals, i, cover);
    if (res.status === 'failed') continue;
    return {
      ...res,
      firstHigher: vals[i].cd,
      cover,
      lows: lows.map((x) => x.cd),
    };
  }
  return { status: 'none' };
}

function checkHighs(vals, i, cover) {
  const highs = [vals[i]];
  let dropped = null;
  let j = i + 1;
  while (highs.length < 3) {
    if (j >= vals.length) {
      return { status: 'pending', highs: highs.map((x) => x.cd), dropped: dropped && dropped.cd };
    }
    const x = vals[j];
    if (x.v > cover) highs.push(x);
    else {
      if (dropped) return { status: 'failed' };
      dropped = x;
    }
    j++;
  }
  const third = highs[2];
  if (third.v >= cover + 20) {
    return {
      status: 'confirmed',
      rule: dropped ? 'ausnahme2' : 'normal',
      confirmDay: third.cd,
      highs: highs.map((x) => x.cd),
      dropped: dropped && dropped.cd,
    };
  }
  if (dropped) return { status: 'failed' }; // Ausnahmen nicht kombinierbar
  if (j >= vals.length) {
    return { status: 'pending', rule: 'ausnahme1', highs: highs.map((x) => x.cd), dropped: null, waitingFourth: true };
  }
  const fourth = vals[j];
  if (fourth.v > cover) {
    return {
      status: 'confirmed',
      rule: 'ausnahme1',
      confirmDay: fourth.cd,
      highs: [...highs, fourth].map((x) => x.cd),
      dropped: null,
    };
  }
  return { status: 'failed' };
}

// ---------------------------------------------------------------- Schleim
// Höhepunkt = letzter Tag mit der individuell besten Schleimqualität (mind. f).
// Ausgewertet am Abend des 3. Tages danach, wenn diese 3 Tage beobachtet
// wurden und eine geringere Qualität zeigen. Kehrt die beste Qualität zurück,
// verschiebt sich der Höhepunkt.
export function evaluateMucus(days) {
  let best = -1;
  let peak = null;
  for (const d of days) {
    if (!d.mucus) continue;
    const q = MUCUS_ORDER[d.mucus];
    if (q >= 2 && q >= best) {
      best = q;
      peak = d.cycleDay;
    }
  }
  if (peak == null) return { status: 'none' };
  const after = [1, 2, 3].map((k) => days.find((d) => d.cycleDay === peak + k));
  const observed = after.filter((d) => d && d.mucus).length;
  const peakQuality = Object.keys(MUCUS_ORDER).find((k) => MUCUS_ORDER[k] === best);
  if (observed < 3) {
    const missing = after.some((d, idx) => !(d && d.mucus) && days.some((x) => x.cycleDay > peak + idx + 1 && x.mucus));
    return { status: 'pending', peak, peakQuality, observedAfter: observed, gap: missing };
  }
  return { status: 'confirmed', peak, peakQuality, confirmDay: peak + 3 };
}

// ---------------------------------------------------------------- Zyklusbeginn
// 5-Tage-Regel: Tag 1–5 gelten als unfruchtbar.
// Minus-8-Regel: frühester erster höherer Wert (Zyklustag) minus 8.
//   Gilt nach 12 dokumentierten Zyklen – oder sofort, wenn schon vorher ein
//   erster höherer Wert am 12. Zyklustag oder früher aufgetreten ist.
// Sobald f, S oder S+ beobachtet wird, beginnt die fruchtbare Zeit sofort.
// Erster Zyklus nach hormoneller Verhütung: keine unfruchtbaren Tage am Anfang.
export function evaluateStart(days, ctx = {}) {
  if (ctx.afterHormonal) {
    return { rule: 'keine', limit: 0, lastDay: 0, endedByMucus: null };
  }
  let rule = '5tage';
  let limit = 5;
  const efh = ctx.earliestFirstHigher;
  if (efh != null && ((ctx.completedCycles || 0) >= 12 || efh <= 12)) {
    rule = 'minus8';
    limit = efh - 8;
    if ((ctx.completedCycles || 0) < 12) limit = Math.min(limit, 5);
  }
  limit = Math.max(0, limit);
  let lastDay = limit;
  let endedByMucus = null;
  for (const d of days) {
    if (d.cycleDay > limit) break;
    if (d.mucus && MUCUS_ORDER[d.mucus] >= 2) {
      lastDay = d.cycleDay - 1;
      endedByMucus = d.cycleDay;
      break;
    }
  }
  return { rule, limit, lastDay, endedByMucus };
}

// ---------------------------------------------------------------- Gesamt
export function evaluateSensiplan(days, ctx = {}) {
  const temp = evaluateTemperature(days);
  const mucus = evaluateMucus(days);
  const start = evaluateStart(days, ctx);

  let infertileFrom = null; // ab dem Abend dieses Zyklustages
  if (temp.status === 'confirmed' && mucus.status === 'confirmed') {
    infertileFrom = Math.max(temp.confirmDay, mucus.confirmDay);
  }

  const lastCd = days.length ? days[days.length - 1].cycleDay : 0;
  const status = {};
  for (let cd = 1; cd <= lastCd; cd++) {
    if (cd <= start.lastDay) status[cd] = 'infertile';
    else if (infertileFrom != null && cd === infertileFrom) status[cd] = 'evening';
    else if (infertileFrom != null && cd > infertileFrom) status[cd] = 'infertile';
    else status[cd] = 'fertile';
  }

  return { method: 'sensiplan', temp, mucus, start, infertileFrom, status, notes: explain(temp, mucus, start, infertileFrom) };
}

const RULE_TEXT = {
  normal: 'Normalfall',
  ausnahme1: 'Ausnahme 1 (vierte Messung über der Hilfslinie)',
  ausnahme2: 'Ausnahme 2 (ein Wert auf/unter der Hilfslinie zählt nicht)',
};

function explain(temp, mucus, start, infertileFrom) {
  const n = [];
  if (start.rule === 'keine') n.push({ k: 'start', t: 'Erster Zyklus nach hormoneller Verhütung: Am Zyklusanfang gelten keine Tage als unfruchtbar.' });
  else {
    const r = start.rule === '5tage' ? '5-Tage-Regel' : `Minus-8-Regel (frühester erster höherer Wert − 8 = ZT ${start.limit})`;
    if (start.endedByMucus) n.push({ k: 'start', t: `${r}: Unfruchtbar bis ZT ${start.lastDay}. Ab ZT ${start.endedByMucus} fruchtbar, weil Schleim bzw. ein feuchtes Gefühl beobachtet wurde.` });
    else n.push({ k: 'start', t: `${r}: ZT 1–${start.limit} gelten als unfruchtbar, solange kein Schleim und kein feuchtes Gefühl beobachtet wird.` });
  }

  if (temp.status === 'none') n.push({ k: 'temp', t: 'Temperatur: Noch keine erste höhere Messung. Dafür braucht es mindestens 6 gültige Werte davor.' });
  else {
    const base = `Erste höhere Messung an ZT ${temp.firstHigher}, Hilfslinie bei ${fmtTemp(temp.cover)} °C (höchster der 6 Werte davor).`;
    if (temp.status === 'confirmed') n.push({ k: 'temp', t: `Temperatur ausgewertet am Abend von ZT ${temp.confirmDay}. ${base} Regel: ${RULE_TEXT[temp.rule]}.` });
    else if (temp.waitingFourth) n.push({ k: 'temp', t: `Temperatur: ${base} Die dritte höhere Messung liegt keine 0,20 °C über der Hilfslinie – es braucht eine vierte Messung über der Hilfslinie (Ausnahme 1).` });
    else n.push({ k: 'temp', t: `Temperatur: ${base} ${temp.highs.length} von 3 höheren Messungen vorhanden.` });
  }

  if (mucus.status === 'none') n.push({ k: 'mucus', t: 'Schleim: Noch kein Höhepunkt erkennbar.' });
  else if (mucus.status === 'pending') n.push({ k: 'mucus', t: `Schleim: Möglicher Höhepunkt an ZT ${mucus.peak} (${mucus.peakQuality}). Es braucht 3 beobachtete Tage danach mit geringerer Qualität (${mucus.observedAfter} von 3).${mucus.gap ? ' Achtung: Ein Tag nach dem Höhepunkt ist nicht eingetragen.' : ''}` });
  else n.push({ k: 'mucus', t: `Schleim: Höhepunkt an ZT ${mucus.peak} (${mucus.peakQuality}), ausgewertet am Abend von ZT ${mucus.confirmDay}.` });

  if (infertileFrom != null) n.push({ k: 'result', t: `Doppelte Kontrolle erfüllt: unfruchtbar ab dem Abend von ZT ${infertileFrom} bis zur nächsten Menstruation.` });
  else n.push({ k: 'result', t: 'Die Zeit nach dem Eisprung gilt erst als unfruchtbar, wenn Temperatur und Schleim beide ausgewertet sind (doppelte Kontrolle).' });
  return n;
}

// ---------------------------------------------------------------- Methoden
export const METHODS = [
  {
    id: 'sensiplan',
    name: 'Sensiplan',
    available: true,
    description: 'Symptothermale Methode der Arbeitsgruppe NFP. Doppelte Kontrolle aus Temperatur und Zervixschleim, Zyklusbeginn nach 5-Tage- oder Minus-8-Regel.',
    evaluate: evaluateSensiplan,
  },
  {
    id: 'roetzer',
    name: 'Rötzer (INER)',
    available: false,
    description: 'Symptothermale Methode nach Josef Rötzer. In Vorbereitung.',
  },
  {
    id: 'doppelcheck',
    name: 'Doppel-Check',
    available: false,
    description: 'Symptothermale Variante mit Doppel-Check-Regel für den Zyklusbeginn. In Vorbereitung.',
  },
];

export function getMethod(id) {
  return METHODS.find((m) => m.id === id && m.available) || METHODS[0];
}
