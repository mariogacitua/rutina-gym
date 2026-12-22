import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/calendar.js';
import * as L from '../js/logic.js';

// 2026-12-21 es lunes
const plan = [{ from: '2026-12-01', days: [1, 3, 5] }];
const s = (...ks) => ks.map((k) => ({ startedAt: C.toDate(k).getTime() }));

test('racha: el descanso no corta y faltar a un día planificado sí', () => {
  assert.equal(C.streak(s('2026-12-16', '2026-12-18', '2026-12-21'), plan, '2026-12-22'), 3);
  assert.equal(C.streak(s('2026-12-14', '2026-12-18', '2026-12-21'), plan, '2026-12-22'), 2);
  assert.equal(C.streak(s('2026-12-18'), plan, '2026-12-22'), 0);
  assert.equal(C.streak([], plan, '2026-12-22'), 0);
});

test('racha: hoy planificado y aún sin entrenar no la corta; un día extra suma', () => {
  assert.equal(C.streak(s('2026-12-18', '2026-12-21'), plan, '2026-12-23'), 2);
  assert.equal(C.streak(s('2026-12-21', '2026-12-22'), plan, '2026-12-22'), 2);
});

test('cambiar los días no altera la racha pasada', () => {
  const next = C.setPlan(plan, [2, 4], '2026-12-22');
  assert.equal(C.streak(s('2026-12-18', '2026-12-21'), next, '2026-12-22'), 2);
  assert.equal(C.setPlan(next, [6], '2026-12-22').length, 2);
});

test('la sesión perdida pasa al siguiente día en vez de perderse', () => {
  const days = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const st = { days, nextDayId: 'b', plan, sessions: s('2026-12-18') }; // faltó el lunes 21
  assert.deepEqual(C.missedSince(st.sessions, plan, '2026-12-22'), ['2026-12-21']);
  assert.deepEqual(C.upcoming(st, '2026-12-22', '2026-12-28').map((u) => u.key + u.dayId), ['2026-12-23b', '2026-12-25c', '2026-12-28a']);
});

test('si hoy ya entrenó, lo próximo parte mañana', () => {
  const st = { days: [{ id: 'a' }, { id: 'b' }], nextDayId: 'b', plan, sessions: s('2026-12-21') };
  assert.equal(C.upcoming(st, '2026-12-21', '2026-12-24')[0].key, '2026-12-23');
  assert.deepEqual(C.upcoming({ ...st, plan: [] }, '2026-12-21', '2026-12-24'), []);
});

test('cambio de hora: ningún día se repite ni se salta en todo el año', () => {
  let k = '2026-01-01';
  const seen = new Set();
  for (let i = 0; i < 365; i++) { seen.add(k); k = C.addDays(k, 1); }
  assert.equal(seen.size, 365);
  assert.equal(k, '2027-01-01');
  assert.equal(C.addDays('2026-01-01', -1), '2025-12-31');
});

test('mes de lunes a domingo y etiquetas', () => {
  const c = C.monthCells(2026, 11);
  assert.equal(c.indexOf('2026-12-01'), 1);
  assert.equal(c.at(-1), '2026-12-31');
  assert.deepEqual(['A: Pecho', 'Día B', 'Piernas', 'C', 'Día de pierna'].map(C.shortLabel), ['A', 'B', 'P', 'C', 'D']);
});

test('marcar y desmarcar a mano mueve la rutina ida y vuelta', () => {
  const st = L.normalizeState({ days: L.exampleDays() });
  const [a, b] = st.days;
  assert.equal(L.addManual(st, a, C.toDate('2026-12-21').getTime()), true);
  assert.equal(st.nextDayId, b.id);
  assert.deepEqual(L.normalizeState(st), st);
  L.removeManual(st, st.sessions[0].id);
  assert.equal(st.nextDayId, a.id);
  assert.equal(L.addManual(st, b, 1), false);
  assert.equal(st.nextDayId, a.id);
});

test('plan dañado en un respaldo se sanea', () => {
  const st = L.normalizeState({ plan: [{ from: 'x' }, null, { from: '2026-12-01', days: [1, 1, 9, 'a'] }] });
  assert.deepEqual(st.plan, [{ from: '2026-12-01', days: [1] }]);
});
