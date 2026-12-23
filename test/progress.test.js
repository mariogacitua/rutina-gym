import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/progress.js';
import * as L from '../js/logic.js';

const S = L.DEFAULT_SETTINGS;
const ex = (o = {}) => ({ id: 'x', name: 'Prensa', weight: 100, snooze: null, ...o });
let n = 0;
const ses = (reps, weight = 100, o = {}) => ({
  id: 's' + ++n, startedAt: n * 864e5, countInitial: false,
  items: [{ exId: 'x', name: 'Prensa', group: 'Piernas', initial: 12, target: 22, sets: reps.map((r, i) => ({ reps: r, weight, kind: i ? 'mini' : 'initial' })) }], ...o,
});

test('sugiere subir tras dos sesiones fáciles seguidas', () => {
  assert.equal(P.suggestWeight(ex(), [ses([12, 12, 10]), ses([12, 11, 11])], S), 102.5);
  assert.equal(P.suggestWeight(ex(), [ses([12, 12, 10])], S), null);
});

test('no sugiere si costó: más mini series, inicial incompleta, sin llegar a la meta u otro peso', () => {
  const ok = [12, 11, 11];
  for (const bad of [[12, 8, 8, 8], [10, 12, 12], [12, 10, 10]]) {
    assert.equal(P.suggestWeight(ex(), [ses(ok), ses(bad)], S), null);
    assert.equal(P.suggestWeight(ex(), [ses(bad), ses(ok)], S), null);
  }
  assert.equal(P.suggestWeight(ex(), [ses(ok, 95), ses(ok)], S), null);
  assert.equal(P.suggestWeight(ex({ weight: 0 }), [ses(ok, 0), ses(ok, 0)], S), null);
});

test('la exigencia es configurable', () => {
  const two = [ses([12, 8, 8, 6]), ses([12, 8, 7, 7])];
  assert.equal(P.suggestWeight(ex(), two, S), null);
  assert.equal(P.suggestWeight(ex(), two, { ...S, easyMinis: 3 }), 102.5);
});

test('sesiones de otros días o marcadas a mano no cortan la cuenta; "ahora no" dura hasta la próxima vez', () => {
  const list = [ses([12, 11, 11]), ses([], 0, { items: [] }), ses([12, 11, 11]), ses([], 0, { items: [] })];
  const e = ex();
  assert.equal(P.suggestWeight(e, list, S), 102.5);
  P.snooze(e, list);
  assert.equal(P.suggestWeight(e, list, S), null);
  assert.equal(P.suggestWeight(e, [...list, ses([12, 11, 11])], S), 102.5);
  assert.equal(L.normalizeExercise(e).snooze, e.snooze);
});

test('historia: junta por nombre, sigue el renombre y ordena por lo más reciente', () => {
  const a = ses([12, 8, 8, 6], 100);
  const b = ses([12, 9, 8, 5], 105);
  b.items[0].exId = 'otro'; b.items[0].name = 'PRENSA ';
  const c = ses([12, 22], 20);
  c.items[0].exId = 'z'; c.items[0].name = 'Remo';
  const h = P.exerciseHistory({ days: [], sessions: [c, b, a] });
  assert.deepEqual(h.map((x) => x.points.length), [1, 2]);
  assert.deepEqual(h[1].points.map((p) => p.weight), [100, 105]);
  const r = P.exerciseHistory({ days: [{ exercises: [{ id: 'x', name: 'Prensa 45', group: 'Piernas', img: null }] }], sessions: [a] });
  assert.equal(r[0].name, 'Prensa 45');
});

test('promedio por mini serie, sin contar la inicial', () => {
  assert.equal(P.itemStats(ses([12, 8, 7, 7]).items[0], false).avg, 7.3);
  assert.equal(P.itemStats(ses([12, 8, 7, 7]).items[0], true).avg, 7.3);
  assert.equal(P.itemStats(ses([12]).items[0], false).avg, 0);
});

test('gráfico: marcas redondas que cubren los datos y un solo punto centrado', () => {
  for (const [a, b] of [[40, 47.5], [100, 100], [0, 0], [18, 31], [2.5, 3]]) {
    const t = P.niceTicks(a, b);
    assert.ok(t[0] <= a && t.at(-1) >= b && t.length >= 2 && t.length <= 6, `${a}-${b}: ${t}`);
  }
  const pad = { left: 40, right: 10, top: 10, bottom: 20 };
  const one = P.layout([{ t: 5, weight: 40 }], 'weight', 340, 200, pad);
  assert.equal(one.xy[0][0], 185);
  assert.ok(one.xy.flat().every(Number.isFinite));
});
