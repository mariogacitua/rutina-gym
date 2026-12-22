import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { readFileSync, existsSync } from 'node:fs';
import { CATALOG, searchCatalog } from '../js/catalog.js';

const S = L.DEFAULT_SETTINGS;
const T = 1_000_000;
const start = (settings = S) => L.createWorkout(L.exampleDays()[0], settings, T);

test('las 12 iniciales no cuentan: 12 + 8 + 8 + 8 termina el ejercicio', () => {
  const w = start();
  L.registerSet(w, 12, S, T);
  assert.equal(L.effective(w.items[0], false), 0);
  assert.equal(w.phase, 'restSet');
  assert.equal(L.remaining(w, T), 30_000);
  for (const r of [8, 8]) { L.endRest(w); L.registerSet(w, r, S, T); assert.equal(w.phase, 'restSet'); }
  L.endRest(w); L.registerSet(w, 8, S, T);
  assert.equal(L.effective(w.items[0], false), 24);
  assert.equal(w.items[0].status, 'done');
  assert.equal(w.phase, 'restEx');
  assert.equal(L.remaining(w, T), 180_000);
});

test('con el ajuste activado las 12 sí cuentan', () => {
  const s = { ...S, countInitial: true };
  const w = start(s);
  for (const r of [12, 6, 4]) { L.registerSet(w, r, s, T); if (w.phase === 'restSet') L.endRest(w); }
  assert.equal(w.items[0].status, 'done');
});

const finish = (w) => { for (const r of [12, 12, 12]) { L.registerSet(w, r, S, T); if (w.phase === 'restSet') L.endRest(w); } };

test('propone el pareado, y al volver no lo repite', () => {
  const w = start();
  L.goTo(w, 2); finish(w);
  assert.equal(w.offer, 3);
  L.goTo(w, w.offer); finish(w);
  assert.equal(w.offer, null);
  assert.equal(w.next, 0);
  assert.equal(L.remaining(w, T), 180_000);
});

test('al completar o saltar todo llega al resumen', () => {
  const w = start();
  finish(w); L.endRest(w); assert.equal(w.current, 1);
  finish(w); L.endRest(w);
  L.endExercise(w, S, T);
  assert.equal(w.items[2].status, 'skipped');
  assert.equal(w.phase, 'set');
  finish(w);
  assert.equal(w.phase, 'summary');
  assert.equal(L.toSession(w, T).items.length, 3);
});

test('sin series no hay sesión', () => assert.equal(L.toSession(start(), T), null));

test('la rutina avanza en orden y da la vuelta', () => {
  const d = L.exampleDays();
  assert.equal(L.dayAfter(d, d[0].id), d[1].id);
  assert.equal(L.dayAfter(d, d[2].id), d[0].id);
});

test('cambiar de pareja deshace la anterior', () => {
  const e = L.exampleDays()[0].exercises;
  L.setPair(e, e[0].id, e[2].id);
  assert.deepEqual(e.map((x) => x.pairId), [e[2].id, null, e[0].id, null]);
  L.setPair(e, e[0].id, null);
  assert.ok(e.every((x) => x.pairId === null));
});

test('respaldo: ida y vuelta completa, con entrenamiento en curso', () => {
  const days = L.exampleDays();
  const w = L.createWorkout(days[0], S, T); L.registerSet(w, 12, S, T);
  const s = L.normalizeState({ days, settings: S, active: w, sessions: [L.toSession(w, T)] });
  assert.deepEqual(L.parseBackup(JSON.stringify({ app: 'rutina-gym', state: s })), s);
  assert.equal(s.active.phase, 'restSet');
});

test('respaldo: rechaza archivos ajenos y sanea valores raros', () => {
  assert.throws(() => L.parseBackup('hola'));
  assert.throws(() => L.parseBackup('{"days":[]}'));
  const s = L.parseBackup(JSON.stringify({ app: 'rutina-gym', state: { days: [null, { exercises: [{ weight: '12,5', target: -4 }] }], active: { items: [] }, sessions: [null] } }));
  assert.equal(s.days[1].exercises[0].weight, 12.5);
  assert.equal(s.days[1].exercises[0].target, 1);
  assert.equal(s.active, null);
});

test('imágenes: la rutina de ejemplo las trae, las antiguas se completan y se respeta quitarla', () => {
  assert.ok(L.exampleDays().every((d) => d.exercises.every((e) => e.img)));
  assert.equal(L.normalizeExercise({ name: 'Extensión de Tríceps' }).img, 'triceps-pushdown-with-cable');
  assert.equal(L.normalizeExercise({ name: 'Press banca', img: null }).img, null);
  assert.equal(L.normalizeExercise({ name: 'Algo mío' }).img, null);
  assert.equal(L.normalizeExercise({ name: 'x', img: '"><script>' }).img, null);
});

test('catálogo: archivos presentes, grupos válidos y búsqueda sin acentos', () => {
  const list = JSON.parse(readFileSync(new URL('../img/list.json', import.meta.url)));
  assert.equal(list.length, CATALOG.length * 2);
  for (const f of list) assert.ok(existsSync(new URL('../img/' + f, import.meta.url)), f);
  assert.ok(CATALOG.every((c) => L.GROUPS.includes(c.group)));
  assert.ok(searchCatalog({ q: 'triceps maquina', machine: true }).length >= 1);
});

test('mini series de cualquier cantidad: sigue con 30 s hasta sumar al menos 22', () => {
  const w = start();
  L.registerSet(w, 12, S, T);
  for (const r of [7, 6, 5, 3]) {
    L.endRest(w); L.registerSet(w, r, S, T);
    assert.equal(w.phase, 'restSet');
    assert.equal(L.remaining(w, T), 30_000);
  }
  L.endRest(w); L.registerSet(w, 1, S, T); // 22 justos
  assert.equal(w.phase, 'restEx');
});

test('sugerencia: sesión anterior como guía, sin pasar de lo último de hoy', () => {
  const mini = (reps) => ({ reps, weight: 0, kind: 'mini' });
  const ini = { reps: 12, weight: 0, kind: 'initial' };
  const past = [{ items: [{ exId: 'a', sets: [ini, mini(7), mini(6), mini(5)] }] }];
  const at = (...sets) => ({ exId: 'a', initial: 12, sets });
  assert.equal(L.suggestedReps(at(), past), 12);
  assert.equal(L.suggestedReps(at(ini), past), 7);
  assert.equal(L.suggestedReps(at(ini, mini(5)), past), 5);
  assert.equal(L.suggestedReps(at(ini, mini(9)), past), 6);
  assert.equal(L.suggestedReps(at(ini)), 6);
});
