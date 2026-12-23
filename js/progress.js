// Progreso por ejercicio, sugerencia de peso y geometría del gráfico. Sin DOM.
import { effective } from './logic.js';
import { guessImage } from './catalog.js';

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Resumen de lo hecho en un ejercicio durante una sesión. */
export function itemStats(item, countInitial) {
  const eff = effective(item, countInitial);
  const minis = item.sets.filter((s) => s.kind === 'mini').length;
  return {
    weight: Math.max(0, ...item.sets.map((s) => s.weight)),
    eff,
    minis,
    // El total siempre ronda la meta, así que no muestra avance. Este promedio sí: más por mini serie es más fuerza.
    avg: minis ? Math.round((item.sets.reduce((n, s) => n + (s.kind === 'mini' ? s.reps : 0), 0) / minis) * 10) / 10 : 0,
    initialOk: (item.sets[0]?.reps ?? 0) >= item.initial,
    reached: eff >= item.target,
  };
}

/**
 * Historia de cada ejercicio, el más reciente primero. Se junta por nombre: el mismo ejercicio en dos días
 * de la rutina es una sola curva, y si lo renombras en la rutina arrastra su historia.
 */
export function exerciseHistory(state) {
  const current = new Map(state.days.flatMap((d) => d.exercises.map((e) => [e.id, e])));
  const map = new Map();
  for (const s of [...state.sessions].sort((a, b) => a.startedAt - b.startedAt)) {
    for (const i of s.items) {
      if (!i.sets.length) continue;
      const ex = current.get(i.exId);
      const name = ex?.name ?? i.name;
      const k = plain(name);
      if (!map.has(k)) map.set(k, { key: k, points: [] });
      const h = map.get(k);
      Object.assign(h, { name, group: ex?.group ?? i.group, img: ex ? ex.img : guessImage(i.name) });
      h.points.push({ t: s.startedAt, reps: i.sets.map((x) => x.reps), ...itemStats(i, s.countInitial) });
    }
  }
  return [...map.values()].sort((a, b) => b.points.at(-1).t - a.points.at(-1).t);
}

/** Últimas dos veces de un ejercicio, la más nueva primero. */
function lastTwo(ex, sessions) {
  const out = [];
  for (let n = sessions.length - 1; n >= 0 && out.length < 2; n--) {
    const item = sessions[n].items.find((i) => i.exId === ex.id && i.sets.length);
    if (item) out.push({ session: sessions[n], item });
  }
  return out;
}

/**
 * Peso sugerido, o null. Hay que hacer la serie inicial completa y llegar a la meta en pocas mini series,
 * dos sesiones seguidas y con el peso actual.
 */
export function suggestWeight(ex, sessions, settings) {
  if (!ex.weight) return null; // peso corporal o sin definir
  const two = lastTwo(ex, sessions);
  if (two.length < 2 || ex.snooze === two[0].session.id) return null;
  const easy = two.every(({ session, item }) => {
    const s = itemStats(item, session.countInitial);
    return s.initialOk && s.reached && s.minis <= settings.easyMinis && item.sets.every((x) => x.weight === ex.weight);
  });
  return easy ? Math.round((ex.weight + settings.step) * 100) / 100 : null;
}

/** "Ahora no": no insistir hasta que vuelva a hacer el ejercicio. */
export function snooze(ex, sessions) {
  ex.snooze = lastTwo(ex, sessions)[0]?.session.id ?? null;
}

/** Marcas redondas que cubren [min, max]. */
export function niceTicks(min, max, count = 4) {
  if (min === max) { const pad = Math.max(1, min * 0.1); min = Math.max(0, min - pad); max += pad; }
  const raw = (max - min) / (count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw - 1e-9);
  const out = [];
  for (let v = Math.floor(min / step + 1e-9) * step; ; v += step) {
    out.push(Math.round(v * 1000) / 1000);
    if (v >= max - 1e-9) return out;
  }
}

/** Coordenadas del gráfico. El eje horizontal es tiempo real: una pausa larga se ve larga. */
export function layout(points, metric, width, height, pad) {
  const values = points.map((p) => p[metric]);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const [t0, t1] = [points[0].t, points.at(-1).t];
  const x = (t) => (t1 === t0 ? (pad.left + width - pad.right) / 2 : pad.left + ((t - t0) / (t1 - t0)) * (width - pad.left - pad.right));
  const y = (v) => pad.top + (1 - (v - ticks[0]) / (ticks.at(-1) - ticks[0])) * (height - pad.top - pad.bottom);
  return { xy: points.map((p) => [x(p.t), y(p[metric])]), ticks: ticks.map((v) => ({ v, y: y(v) })) };
}
