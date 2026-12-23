// Reglas del entrenamiento. Funciones puras: sin DOM, sin almacenamiento, sin reloj propio.
import { CATALOG, guessImage } from './catalog.js';

export const GROUPS = ['Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps', 'Piernas', 'Glúteos', 'Pantorrillas', 'Abdomen', 'Otro'];

export const DEFAULT_SETTINGS = {
  restSet: 30,        // descanso entre mini series (s)
  restEx: 180,        // descanso entre ejercicios (s)
  countInitial: false, // ¿la serie inicial suma a la meta?
  step: 2.5,          // salto de peso (kg)
  easyMinis: 2,       // llegar a la meta en esta cantidad de mini series, o menos, es "fácil"
  sound: true,
  vibrate: true,
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const num = (v, def, min, max) => {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v;
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
const int = (v, def, min, max) => Math.round(num(v, def, min, max));
const str = (v, def, max = 60) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : def);
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === 'object' ? v : {});

export function normalizeExercise(e) {
  e = obj(e);
  return {
    id: str(e.id, uid()),
    name: str(e.name, 'Ejercicio'),
    group: GROUPS.includes(e.group) ? e.group : 'Otro',
    weight: num(e.weight, 0, 0, 999),
    initial: int(e.initial, 12, 1, 100),
    target: int(e.target, 22, 1, 300),
    pairId: typeof e.pairId === 'string' ? e.pairId : null,
    // Sin el campo: ejercicio creado antes de que hubiera imágenes. null: el usuario eligió no tener.
    img: e.img === undefined ? guessImage(e.name) : CATALOG.some((c) => c.id === e.img) ? e.img : null,
    snooze: typeof e.snooze === 'string' ? e.snooze : null, // sesión en que se dijo "ahora no" a subir el peso
  };
}

function normalizeSets(sets) {
  return arr(sets).map((s) => ({
    reps: int(obj(s).reps, 0, 0, 200),
    weight: num(obj(s).weight, 0, 0, 999),
    kind: obj(s).kind === 'initial' ? 'initial' : 'mini',
  }));
}

function normalizeSession(s) {
  s = obj(s);
  return {
    id: str(s.id, uid()),
    dayId: str(s.dayId, ''),
    dayName: str(s.dayName, 'Sesión'),
    startedAt: num(s.startedAt, 0, 0, 1e14),
    finishedAt: num(s.finishedAt, num(s.startedAt, 0, 0, 1e14), 0, 1e14),
    countInitial: !!s.countInitial,
    manual: !!s.manual,     // marcada en el calendario, sin series
    advanced: !!s.advanced, // marcarla hizo avanzar la rutina
    items: arr(s.items).map((i) => {
      const e = normalizeExercise({ ...obj(i), id: obj(i).exId });
      return { exId: e.id, name: e.name, group: e.group, initial: e.initial, target: e.target, sets: normalizeSets(obj(i).sets) };
    }),
  };
}

function normalizeActive(w) {
  if (!w || typeof w !== 'object' || !Array.isArray(w.items) || !w.items.length) return null;
  const items = w.items.map((i) => {
    const e = normalizeExercise({ ...obj(i), id: obj(i).exId });
    return {
      exId: e.id, name: e.name, group: e.group, weight: e.weight, initial: e.initial, target: e.target, pairId: e.pairId, img: e.img,
      sets: normalizeSets(obj(i).sets),
      status: ['pending', 'done', 'skipped'].includes(obj(i).status) ? i.status : 'pending',
    };
  });
  const idx = (v) => (Number.isInteger(v) && v >= 0 && v < items.length ? v : null);
  const t = obj(w.timer);
  const timer = Number.isFinite(t.endsAt) && t.total > 0 ? { endsAt: t.endsAt, total: t.total } : null;
  let phase = ['set', 'restSet', 'restEx', 'summary'].includes(w.phase) ? w.phase : 'set';
  if (phase.startsWith('rest') && !timer) phase = 'set';
  const next = idx(w.next);
  if (phase === 'restEx' && next === null) phase = 'summary';
  return {
    dayId: str(w.dayId, ''), dayName: str(w.dayName, 'Sesión'), startedAt: num(w.startedAt, Date.now(), 0, 1e14),
    countInitial: !!w.countInitial, items, current: idx(w.current) ?? 0, phase, next, offer: idx(w.offer), timer,
  };
}

function normalizePlan(plan) {
  return arr(plan)
    .filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(obj(p).from))
    .map((p) => ({ from: p.from, days: [...new Set(arr(p.days).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() }))
    .sort((a, b) => (a.from < b.from ? -1 : 1));
}

/** Acepta cualquier cosa (disco dañado, respaldo ajeno) y devuelve un estado usable. */
export function normalizeState(raw) {
  raw = obj(raw);
  const s = obj(raw.settings);
  const days = arr(raw.days).map((d) => {
    d = obj(d);
    const exercises = arr(d.exercises).map(normalizeExercise);
    fixPairs(exercises);
    return { id: str(d.id, uid()), name: str(d.name, 'Día'), exercises };
  });
  return {
    version: 1,
    settings: {
      restSet: int(s.restSet, 30, 5, 600),
      restEx: int(s.restEx, 180, 5, 1800),
      countInitial: !!s.countInitial,
      step: num(s.step, 2.5, 0.25, 50),
      easyMinis: int(s.easyMinis, 2, 1, 10),
      sound: s.sound !== false,
      vibrate: s.vibrate !== false,
    },
    days,
    nextDayId: days.some((d) => d.id === raw.nextDayId) ? raw.nextDayId : days[0]?.id ?? null,
    plan: normalizePlan(raw.plan),
    active: normalizeActive(raw.active),
    sessions: arr(raw.sessions).map(normalizeSession),
  };
}

/** Un archivo sirve como respaldo si lo generó esta app. */
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('El archivo no es un respaldo válido.'); }
  if (!data || data.app !== 'rutina-gym' || !data.state || !Array.isArray(data.state.days)) {
    throw new Error('El archivo no es un respaldo de Rutina Gym.');
  }
  return normalizeState(data.state);
}

// ---------- Rutina ----------

/** Quita parejas rotas: la relación siempre es mutua. */
export function fixPairs(exercises) {
  for (const e of exercises) {
    const p = exercises.find((x) => x.id === e.pairId);
    if (!p || p === e || p.pairId !== e.id) e.pairId = null;
  }
}

export function setPair(exercises, id, pairId) {
  for (const e of exercises) if (e.pairId === id || (pairId && e.pairId === pairId)) e.pairId = null;
  const a = exercises.find((e) => e.id === id);
  const b = exercises.find((e) => e.id === pairId);
  if (a) a.pairId = b ? b.id : null;
  if (a && b) b.pairId = a.id;
}

export function dayAfter(days, dayId) {
  if (!days.length) return null;
  return days[(days.findIndex((d) => d.id === dayId) + 1) % days.length].id;
}

// ---------- Entrenamiento ----------

export function createWorkout(day, settings, now) {
  return {
    dayId: day.id, dayName: day.name, startedAt: now, countInitial: settings.countInitial,
    items: day.exercises.map((e) => ({
      exId: e.id, name: e.name, group: e.group, weight: e.weight, initial: e.initial, target: e.target, pairId: e.pairId, img: e.img ?? null,
      sets: [], status: 'pending',
    })),
    current: 0, phase: 'set', next: null, offer: null, timer: null,
  };
}

/** Repeticiones que cuentan hacia la meta. */
export const effective = (item, countInitial) =>
  item.sets.reduce((n, s) => n + (s.kind === 'mini' || countInitial ? s.reps : 0), 0);

/**
 * Número con que parte el contador. Es solo un punto de partida: las mini series son de lo que salga.
 * Usa la misma mini serie de la sesión anterior, sin pasar de la última de hoy (el cansancio solo baja).
 */
export function suggestedReps(item, sessions = []) {
  const k = item.sets.length;
  if (!k) return item.initial;
  const before = sessions.findLast((s) => s.items.some((i) => i.exId === item.exId))
    ?.items.find((i) => i.exId === item.exId).sets[k]?.reps;
  const last = item.sets[k - 1];
  const today = last.kind === 'mini' ? last.reps : Math.max(1, Math.round(last.reps / 2));
  if (!before) return today;
  return last.kind === 'mini' ? Math.min(before, today) : before;
}

const timer = (seconds, now) => ({ endsAt: now + seconds * 1000, total: seconds });

/** Siguiente pendiente después del actual, dando la vuelta al final. */
function nextPending(w) {
  const n = w.items.length;
  for (let k = 1; k <= n; k++) {
    const i = (w.current + k) % n;
    if (w.items[i].status === 'pending') return i;
  }
  return null;
}

function toRestEx(w, settings, now) {
  w.next = nextPending(w);
  if (w.next === null) { w.phase = 'summary'; w.timer = null; w.offer = null; return; }
  const p = w.items.findIndex((i) => i.exId === w.items[w.current].pairId);
  w.offer = p >= 0 && w.items[p].status === 'pending' ? p : null;
  w.phase = 'restEx';
  w.timer = timer(settings.restEx, now);
}

export function registerSet(w, reps, settings, now) {
  const item = w.items[w.current];
  item.sets.push({ reps, weight: item.weight, kind: item.sets.length ? 'mini' : 'initial' });
  if (effective(item, w.countInitial) >= item.target) {
    item.status = 'done';
    toRestEx(w, settings, now);
  } else {
    w.phase = 'restSet';
    w.timer = timer(settings.restSet, now);
  }
}

/** Cierra el ejercicio antes de la meta. Sin series queda como saltado y no hay descanso que hacer. */
export function endExercise(w, settings, now) {
  const item = w.items[w.current];
  if (item.sets.length) { item.status = 'done'; toRestEx(w, settings, now); return; }
  item.status = 'skipped';
  const n = nextPending(w);
  if (n === null) { w.phase = 'summary'; w.timer = null; w.next = null; w.offer = null; } else goTo(w, n);
}

export function goTo(w, idx) {
  if (w.items[idx].status !== 'pending') w.items[idx].status = 'pending';
  w.current = idx;
  w.phase = 'set';
  w.timer = null;
  w.next = null;
  w.offer = null;
}

/** Fin del descanso, porque se cumplió o porque se saltó. */
export function endRest(w) {
  if (w.phase === 'restEx') goTo(w, w.next);
  else if (w.phase === 'restSet') { w.phase = 'set'; w.timer = null; }
}

export const remaining = (w, now) => (w.timer ? Math.max(0, w.timer.endsAt - now) : 0);

/** Devuelve la sesión para el historial, o null si no se registró nada. */
export function toSession(w, now) {
  const items = w.items.filter((i) => i.sets.length)
    .map(({ exId, name, group, initial, target, sets }) => ({ exId, name, group, initial, target, sets }));
  if (!items.length) return null;
  return { id: uid(), dayId: w.dayId, dayName: w.dayName, startedAt: w.startedAt, finishedAt: now, countInitial: w.countInitial, items };
}

export function exampleDays() {
  const ex = (name, group, weight) => ({ id: uid(), name, group, weight, initial: 12, target: 22, pairId: null, img: guessImage(name) });
  const day = (name, exercises, pairs) => {
    for (const [a, b] of pairs) setPair(exercises, exercises[a].id, exercises[b].id);
    return { id: uid(), name, exercises };
  };
  return [
    day('A: Pecho y espalda', [ex('Press banca', 'Pecho', 40), ex('Remo sentado en polea', 'Espalda', 40), ex('Press inclinado con mancuernas', 'Pecho', 14), ex('Jalón al pecho', 'Espalda', 45)], [[0, 1], [2, 3]]),
    day('B: Piernas', [ex('Prensa de piernas', 'Piernas', 100), ex('Curl femoral acostado', 'Piernas', 30), ex('Pantorrillas de pie en máquina', 'Pantorrillas', 40)], []),
    day('C: Hombros y brazos', [ex('Press militar', 'Hombros', 25), ex('Curl con mancuernas', 'Bíceps', 10), ex('Extensión de tríceps en polea', 'Tríceps', 20)], [[1, 2]]),
  ];
}

/** Marca un día como entrenado sin registrar series. Si era la sesión pendiente, la rutina avanza. */
export function addManual(state, day, at) {
  const advanced = day.id === state.nextDayId;
  state.sessions.push({ id: uid(), dayId: day.id, dayName: day.name, startedAt: at, finishedAt: at, countInitial: false, manual: true, advanced, items: [] });
  state.sessions.sort((a, b) => a.startedAt - b.startedAt);
  if (advanced) state.nextDayId = dayAfter(state.days, day.id);
  return advanced;
}

/** Quita una marca y devuelve la rutina atrás, salvo que ya haya seguido avanzando. */
export function removeManual(state, id) {
  const s = state.sessions.find((x) => x.id === id && x.manual);
  if (!s) return;
  state.sessions = state.sessions.filter((x) => x !== s);
  if (s.advanced && state.days.some((d) => d.id === s.dayId) && state.nextDayId === dayAfter(state.days, s.dayId)) state.nextDayId = s.dayId;
}
