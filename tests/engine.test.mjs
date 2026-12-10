import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTemperature, evaluateMucus, evaluateStart, evaluateSensiplan, mucusCategory } from '../engine.js';

const mk = (temps, mucus = []) => temps.map((t, i) => ({ cycleDay: i + 1, temp: t, excluded: false, mucus: mucus[i] ?? null }));

const LOW = [36.45, 36.5, 36.4, 36.55, 36.5, 36.45, 36.5, 36.4, 36.5, 36.45, 36.5, 36.45];

test('Normalfall: 3 höhere, dritte >= 0,20 über Hilfslinie', () => {
  const r = evaluateTemperature(mk([...LOW, 36.6, 36.7, 36.75, 36.8]));
  assert.equal(r.status, 'confirmed');
  assert.equal(r.rule, 'normal');
  assert.equal(r.firstHigher, 13);
  assert.equal(r.cover, 3650); // höchster der 6 Werte davor (ZT 7–12)
  assert.equal(r.confirmDay, 15);
});

test('Genau 0,20 über der Hilfslinie reicht', () => {
  const r = evaluateTemperature(mk([...LOW, 36.55, 36.6, 36.7]));
  assert.equal(r.status, 'confirmed');
  assert.equal(r.rule, 'normal');
});

test('Ausnahme 1: dritte < 0,20 → vierte über Hilfslinie', () => {
  const r = evaluateTemperature(mk([...LOW, 36.6, 36.6, 36.65, 36.55]));
  assert.equal(r.status, 'confirmed');
  assert.equal(r.rule, 'ausnahme1');
  assert.equal(r.confirmDay, 16);
});

test('Ausnahme 1 wartet auf vierte Messung', () => {
  const r = evaluateTemperature(mk([...LOW, 36.6, 36.6, 36.65]));
  assert.equal(r.status, 'pending');
  assert.equal(r.waitingFourth, true);
});

test('Ausnahme 2: ein Wert fällt auf die Hilfslinie', () => {
  const r = evaluateTemperature(mk([...LOW, 36.6, 36.5, 36.65, 36.75]));
  assert.equal(r.status, 'confirmed');
  assert.equal(r.rule, 'ausnahme2');
  assert.equal(r.dropped, 14);
  assert.equal(r.confirmDay, 16);
});

test('Ausnahmen nicht kombinierbar', () => {
  // Wert fällt ab, dritte gezählte nur +0,15 → keine Auswertung über diesen Anstieg
  const r = evaluateTemperature(mk([...LOW, 36.6, 36.5, 36.6, 36.65, 36.65]));
  assert.notEqual(r.status, 'confirmed');
});

test('Ausgeklammerte Werte werden übersprungen', () => {
  const days = mk([...LOW, 37.1, 36.6, 36.7, 36.75]);
  days[12].excluded = true; // Fieberwert
  const r = evaluateTemperature(days);
  assert.equal(r.firstHigher, 14);
  assert.equal(r.confirmDay, 16);
});

test('Ausreißer ohne Ausklammern führt zu neuem Anlauf', () => {
  // Einzelner hoher Wert, danach zwei tiefe → scheitert, später echter Anstieg
  const temps = [...LOW, 36.8, 36.45, 36.4, 36.5, 36.45, 36.5, 36.5, 36.45, 36.65, 36.7, 36.75];
  const r = evaluateTemperature(mk(temps));
  assert.equal(r.status, 'confirmed');
  assert.equal(r.firstHigher, 21);
  assert.equal(r.cover, 3650);
});

test('Schleimkategorie aus Empfinden und Aussehen', () => {
  assert.equal(mucusCategory('t', 'none'), 't');
  assert.equal(mucusCategory('ø', 'none'), 'ø');
  assert.equal(mucusCategory('f', 'none'), 'f');
  assert.equal(mucusCategory('ø', 'S'), 'S');
  assert.equal(mucusCategory('f', 'S+'), 'S+');
  assert.equal(mucusCategory('n', 'S'), 'S+');
  assert.equal(mucusCategory(null, null), null);
});

test('Schleimhöhepunkt + 3', () => {
  const m = ['t', 't', 't', 't', 't', 'ø', 'f', 'S', 'S', 'S+', 'S+', 'S', 'f', 'ø', 'ø'];
  const r = evaluateMucus(mk(new Array(15).fill(null), m));
  assert.equal(r.status, 'confirmed');
  assert.equal(r.peak, 11);
  assert.equal(r.confirmDay, 14);
});

test('Höhepunkt verschiebt sich, wenn beste Qualität zurückkehrt', () => {
  const m = ['t', 't', 'S', 'S+', 'S', 'f', 'S+', 'S', 'ø', 'ø'];
  const r = evaluateMucus(mk(new Array(10).fill(null), m));
  assert.equal(r.peak, 7);
  assert.equal(r.confirmDay, 10);
});

test('Höhepunkt unbestätigt bei fehlender Beobachtung', () => {
  const m = ['t', 't', 'S', 'S+', null, 'S', 'ø'];
  const r = evaluateMucus(mk(new Array(7).fill(null), m));
  assert.equal(r.status, 'pending');
  assert.equal(r.gap, true);
});

test('5-Tage-Regel, beendet durch frühen Schleim', () => {
  const r1 = evaluateStart(mk(new Array(8).fill(null), ['t', 't', 't', 't', 't', 't']));
  assert.equal(r1.lastDay, 5);
  const r2 = evaluateStart(mk(new Array(8).fill(null), ['t', 't', 'f']));
  assert.equal(r2.lastDay, 2);
});

test('Minus-8-Regel', () => {
  // Nach 12 Zyklen, frühester erster höherer Wert ZT 15 → ZT 1–7
  assert.equal(evaluateStart(mk(new Array(10).fill(null)), { completedCycles: 12, earliestFirstHigher: 15 }).lastDay, 7);
  // Vor 12 Zyklen, aber erster höherer Wert ZT 12 → ZT 1–4
  assert.equal(evaluateStart(mk(new Array(10).fill(null)), { completedCycles: 3, earliestFirstHigher: 12 }).lastDay, 4);
  // Vor 12 Zyklen, ZT 16 → weiter 5-Tage-Regel
  const r = evaluateStart(mk(new Array(10).fill(null)), { completedCycles: 3, earliestFirstHigher: 16 });
  assert.equal(r.rule, '5tage');
  assert.equal(r.lastDay, 5);
});

test('Nach hormoneller Verhütung keine unfruchtbaren Tage am Anfang', () => {
  assert.equal(evaluateStart(mk(new Array(10).fill(null)), { afterHormonal: true }).lastDay, 0);
});

test('Doppelte Kontrolle: späteres Zeichen entscheidet', () => {
  const temps = [...LOW, 36.6, 36.7, 36.75, 36.8, 36.8, 36.75];
  const m = ['t', 't', 't', 't', 't', 'ø', 'ø', 'f', 'S', 'S', 'S+', 'S+', 'S+', 'S', 'ø', 'ø', 'ø', 'ø'];
  const r = evaluateSensiplan(mk(temps, m));
  assert.equal(r.temp.confirmDay, 15);
  assert.equal(r.mucus.confirmDay, 16);
  assert.equal(r.infertileFrom, 16);
  assert.equal(r.status[5], 'infertile');
  assert.equal(r.status[6], 'fertile');
  assert.equal(r.status[16], 'evening');
  assert.equal(r.status[17], 'infertile');
});
