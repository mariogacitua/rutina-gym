// Fechas, plan semanal y racha. Los días son claves 'AAAA-MM-DD' en hora local.
// Las cuentas se hacen a mediodía: en Chile el cambio de hora ocurre a medianoche y esa hora puede no existir.
import { dayAfter } from './logic.js';

export const key = (t) => {
  const d = new Date(t);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};
export const toDate = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (k, n) => { const d = toDate(k); d.setDate(d.getDate() + n); return key(d); };

/** Una sesión pertenece al día en que empezó, aunque termine pasada la medianoche. */
export function byDate(sessions) {
  const map = new Map();
  for (const s of sessions) {
    const k = key(s.startedAt);
    map.set(k, [...(map.get(k) ?? []), s]);
  }
  return map;
}

/** El plan guarda desde cuándo rige: cambiar los días no reescribe la racha pasada. */
export const planAt = (plan, k) => plan.findLast((p) => p.from <= k)?.days ?? [];
export const isPlanned = (plan, k) => planAt(plan, k).includes(toDate(k).getDay());

export function setPlan(plan, days, today) {
  return [...plan.filter((p) => p.from < today), { from: today, days: [...days].sort() }];
}

/** Días entrenados seguidos. El descanso no corta; faltar a un día planificado sí. Hoy todavía no es falta. */
export function streak(sessions, plan, today) {
  const done = byDate(sessions);
  const first = [...done.keys()].sort()[0];
  if (!first) return 0;
  let n = 0;
  for (let k = today; k >= first; k = addDays(k, -1)) {
    if (done.has(k)) n++;
    else if (k < today && isPlanned(plan, k)) break;
  }
  return n;
}

/** Días planificados sin entrenar desde la última sesión, del más antiguo al más nuevo. */
export function missedSince(sessions, plan, today) {
  if (!plan.length) return [];
  const done = byDate(sessions);
  const out = [];
  for (let k = addDays(today, -1), i = 0; i < 60 && k >= plan[0].from && !done.has(k); k = addDays(k, -1), i++) {
    if (isPlanned(plan, k)) out.unshift(k);
  }
  return out;
}

/** Reparte la rutina, desde la sesión pendiente, en las próximas fechas planificadas. */
export function upcoming({ days, nextDayId, plan, sessions }, today, until) {
  if (!nextDayId || !planAt(plan, today).length) return [];
  const out = [];
  let id = nextDayId;
  for (let k = byDate(sessions).has(today) ? addDays(today, 1) : today; k <= until; k = addDays(k, 1)) {
    if (!isPlanned(plan, k)) continue;
    out.push({ key: k, dayId: id });
    id = dayAfter(days, id);
  }
  return out;
}

/** Celdas del mes, de lunes a domingo; null para los huecos. */
export function monthCells(year, month) {
  const first = new Date(year, month, 1, 12);
  const total = new Date(year, month + 1, 0, 12).getDate();
  const gap = (first.getDay() + 6) % 7;
  return [...Array(gap).fill(null), ...Array.from({ length: total }, (_, i) => key(new Date(year, month, i + 1, 12)))];
}

/** "A: Pecho", "Día A" -> A; "Piernas" -> P */
export const shortLabel = (name) => (name.match(/^(?:d[ií]a\s+)?([\p{L}\d])(?![\p{L}\d])/iu)?.[1] ?? name[0] ?? '?').toUpperCase();
