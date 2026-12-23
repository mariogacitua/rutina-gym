import * as L from './logic.js';
import { CATALOG, searchCatalog } from './catalog.js';
import * as C from './calendar.js';
import * as P from './progress.js';
import { load, save, persist, exportBackup } from './store.js';
import * as alerts from './alerts.js';

let state = load();
let tab = 'hoy';
let training = !!state.active; // un entrenamiento a medias se retoma solo
let reps = 0;                  // repeticiones en pantalla, aún sin registrar
let undo = [];
let lastSecond = null;
let editing = null;            // { dayId, ex, isNew }
let histView = 'ejercicios';
let histLimit = 20;
let chart = null;               // { ex, metric, i } del ejercicio abierto en Historial
let month = null;               // { y, m } visible en el calendario
let pick = { q: '', group: '', machine: true }; // filtros del catálogo

const $ = (s, root = document) => root.querySelector(s);
const app = $('#app');
const sheet = $('#sheet');
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const kg = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const clock = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const dayById = (id) => state.days.find((d) => d.id === id);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function commit() {
  if (!save(state)) toast('No se pudo guardar. Exporta un respaldo ahora.');
}

let toastTimer;
function toast(text, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${action ? `<button data-act="${action.act}">${esc(action.label)}</button>` : ''}`;
  t.classList.add('on');
  clearTimeout(toastTimer);
  if (!action) toastTimer = setTimeout(() => t.classList.remove('on'), 3500);
}

// ---------- Hoja inferior ----------
function openSheet(html) { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
function closeSheet() { if (sheet.open) sheet.close(); }

let onConfirm = null;
function ask({ title, text, yes, danger, run }) {
  onConfirm = run;
  openSheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p>
    <div class="stack"><button class="btn ${danger ? 'danger' : 'primary'}" data-act="confirm">${esc(yes)}</button>
    <button class="btn" data-act="close">Volver</button></div>`);
}

// ---------- Pantallas ----------
function render() {
  const inTraining = training && state.active;
  document.body.classList.toggle('training', !!inTraining);
  alerts.keepAwake(!!inTraining);
  if (inTraining) { renderTraining(); return; }
  const views = { hoy: viewHoy, calendario: viewCalendario, historial: viewHistorial, rutina: viewRutina, ajustes: viewAjustes };
  app.innerHTML = `<main>${views[tab]()}</main>
    <nav>${[['hoy', 'Hoy'], ['calendario', 'Calendario'], ['historial', 'Historial'], ['rutina', 'Rutina'], ['ajustes', 'Ajustes']].map(([id, label]) =>
      `<button data-act="tab" data-id="${id}" ${tab === id ? 'aria-current="page"' : ''}>${label}</button>`).join('')}</nav>`;
}

const thumb = (img) => (img ? `<img class="thumb" src="img/${img}-1.webp" alt="" loading="lazy">` : '<span class="thumb none"></span>');
/** Las dos posiciones del ejercicio alternándose. */
const motion = (img, name) => `<span class="motion"><img src="img/${img}-1.webp" alt="${esc(name)}, posición inicial"><img src="img/${img}-2.webp" alt="${esc(name)}, posición final"></span>`;

const exLine = (e, exercises) => {
  const p = exercises.find((x) => x.id === e.pairId);
  return `<span class="ex">${thumb(e.img)}<span><b>${esc(e.name)}</b><small>${esc(e.group)}, ${kg(e.weight)} kg, ${e.initial} + ${e.target}</small>${p ? `<small class="pair">En pareja con ${esc(p.name)}</small>` : ''}</span></span>`;
};

const today = () => C.key(Date.now());
const longDate = (k) => C.toDate(k).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
const DAYS = [[1, 'L', 'lunes'], [2, 'M', 'martes'], [3, 'M', 'miércoles'], [4, 'J', 'jueves'], [5, 'V', 'viernes'], [6, 'S', 'sábado'], [0, 'D', 'domingo']];

function whenText(k) {
  if (k === C.addDays(today(), 1)) return 'mañana';
  return k <= C.addDays(today(), 6) ? `el ${C.toDate(k).toLocaleDateString('es-CL', { weekday: 'long' })}` : `el ${longDate(k)}`;
}

/** Encabezado de Hoy según el plan: toca, descanso, o ya entrenaste. */
function todayStatus() {
  const t = today();
  const next = C.upcoming(state, t, C.addDays(t, 14))[0];
  const missed = C.missedSince(state.sessions, state.plan, t);
  const trained = C.byDate(state.sessions).has(t);
  const lead = trained ? `Hoy ya entrenaste. Sigue${next ? ` ${whenText(next.key)}` : ''}`
    : next && next.key !== t ? `Hoy descansas. Sigue ${whenText(next.key)}` : 'Hoy toca';
  const note = missed.length ? `${missed.length === 1 ? `El ${longDate(missed[0])} no entrenaste` : `Llevas ${missed.length} días planificados sin entrenar`}. No perdiste nada: esta es la sesión que quedó pendiente.` : '';
  return { lead, note };
}

function streakBox() {
  if (!state.plan.length) return '';
  const n = C.streak(state.sessions, state.plan, today());
  const m = today().slice(0, 7);
  const inMonth = [...C.byDate(state.sessions).keys()].filter((k) => k.startsWith(m)).length;
  return `<div class="stats"><p><b>${n}</b>${n === 1 ? 'día de racha' : 'días de racha'}</p><p><b>${inMonth}</b>${inMonth === 1 ? 'día este mes' : 'días este mes'}</p></div>`;
}

function weekPicker() {
  const on = C.planAt(state.plan, today());
  return `<div class="week" role="group" aria-label="Días en que entrenas">${DAYS.map(([d, l, name]) =>
    `<button data-act="weekday" data-d="${d}" aria-label="${name}" aria-pressed="${on.includes(d)}">${l}</button>`).join('')}</div>`;
}

function viewCalendario() {
  const t = today();
  month ??= { y: C.toDate(t).getFullYear(), m: C.toDate(t).getMonth() };
  const { y, m } = month;
  const cells = C.monthCells(y, m);
  const done = C.byDate(state.sessions);
  const ahead = C.upcoming(state, t, cells.at(-1) > t ? cells.at(-1) : t);
  const plan = new Map(ahead.map((u) => [u.key, dayById(u.dayId)]));
  const next = C.upcoming(state, t, C.addDays(t, 28)).slice(0, 4);
  const has = C.planAt(state.plan, t).length > 0;
  const title = new Date(y, m, 1, 12).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });

  const cell = (k) => {
    if (!k) return '<span></span>';
    const s = done.get(k);
    const p = plan.get(k);
    const missed = !s && k < t && C.isPlanned(state.plan, k);
    const kind = s ? 'done' : missed ? 'missed' : p ? 'plan' : '';
    const label = s ? C.shortLabel(s.at(-1).dayName) : missed ? '✕' : p ? C.shortLabel(p.name) : '';
    const say = s ? `entrenaste ${s.at(-1).dayName}` : missed ? 'no entrenaste' : p ? `toca ${p.name}` : 'sin entrenamiento';
    return `<button class="${kind}${k === t ? ' today' : ''}" data-act="cal-day" data-k="${k}" aria-label="${esc(`${longDate(k)}, ${say}`)}">
      <i>${Number(k.slice(8))}</i><b>${esc(label)}</b></button>`;
  };

  return `<h1>Calendario</h1>${streakBox()}
    <h2>Días en que entrenas</h2>${has ? '' : '<p>Elígelos para ver qué toca cada fecha y llevar tu racha.</p>'}${weekPicker()}
    <div class="month"><button data-act="month" data-by="-1" aria-label="Mes anterior">‹</button><h2>${title}</h2><button data-act="month" data-by="1" aria-label="Mes siguiente">›</button></div>
    <div class="cal">${DAYS.map(([, l]) => `<span class="dow" aria-hidden="true">${l}</span>`).join('')}${cells.map(cell).join('')}</div>
    <p class="legend"><span class="done">Entrenaste</span><span class="plan">Toca</span><span class="missed">Faltaste</span></p>
    <p class="muted">Toca un día pasado para marcarlo como entrenado.</p>
    ${next.length ? `<h2>Próximas sesiones</h2><ol class="list">${next.map((u) => `<li><b>${esc(dayById(u.dayId).name)}</b><small>${u.key === t ? 'Hoy' : longDate(u.key)}</small></li>`).join('')}</ol>` : ''}`;
}

const sessionItems = (s) => `<ol class="list">${s.items.map((i) => `<li><b>${esc(i.name)}</b><small>${kg(i.sets.at(-1)?.weight ?? 0)} kg, ${i.sets.map((x) => x.reps).join(' + ')}</small></li>`).join('')}</ol>`;

// ---------- Historial ----------
const shortDate = (t) => new Date(t).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
const minutes = (s) => Math.max(1, Math.round((s.finishedAt - s.startedAt) / 60000));

function viewHistorial() {
  const tabs = `<div class="seg" role="group" aria-label="Ver por">${[['ejercicios', 'Ejercicios'], ['sesiones', 'Sesiones']].map(([id, l]) =>
    `<button data-act="hist-view" data-id="${id}" aria-pressed="${histView === id}">${l}</button>`).join('')}</div>`;
  if (!state.sessions.length) return '<h1>Historial</h1><p>Aquí verás tus sesiones y cómo avanzas en cada ejercicio. Aparecen cuando guardas tu primer entrenamiento.</p>';

  if (histView === 'sesiones') {
    const all = [...state.sessions].reverse();
    return `<h1>Historial</h1>${tabs}<ol class="list">${all.slice(0, histLimit).map((s) => `<li><button data-act="session" data-id="${esc(s.id)}">
      <b>${esc(s.dayName)}</b><small class="cap">${longDate(C.key(s.startedAt))}</small><small>${s.manual ? 'Marcada a mano' : `${plural(s.items.length, 'ejercicio', 'ejercicios')}, ${minutes(s)} min`}</small></button></li>`).join('')}</ol>
      ${all.length > histLimit ? '<button class="btn" data-act="hist-more">Ver más</button>' : ''}`;
  }
  const list = P.exerciseHistory(state);
  return `<h1>Historial</h1>${tabs}${list.length ? `<ol class="list">${list.map((h) => {
    const a = h.points[0];
    const b = h.points.at(-1);
    const change = Math.round((b.weight - a.weight) * 100) / 100;
    return `<li><button data-act="progress" data-key="${esc(h.key)}"><span class="ex">${thumb(h.img)}<span><b>${esc(h.name)}</b>
      <small>${kg(b.weight)} kg, ${b.reps.join(' + ')}</small>${change ? `<small class="${change > 0 ? 'pair' : ''}">${change > 0 ? 'Subiste' : 'Bajaste'} ${kg(Math.abs(change))} kg desde el ${shortDate(a.t)}</small>` : ''}</span></span></button></li>`;
  }).join('')}</ol>` : '<p>Tus sesiones marcadas a mano no tienen series. Entrena con la app para ver tu progreso.</p>'}`;
}

function openProgress(key) {
  const ex = P.exerciseHistory(state).find((h) => h.key === key);
  if (!ex) return;
  const bodyweight = ex.points.every((p) => !p.weight);
  chart = { ex, metric: bodyweight ? 'avg' : 'weight', i: ex.points.length - 1 };
  const best = ex.points.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.avg > a.avg) ? b : a));
  openSheet(`<h2>${esc(ex.name)}</h2>
    <div class="stats"><p><b>${bodyweight ? kg(best.avg) : kg(best.weight)}</b>${bodyweight ? 'reps por mini serie, tu mejor' : 'kg, mejor peso'}</p><p><b>${ex.points.length}</b>${ex.points.length === 1 ? 'sesión' : 'sesiones'}</p></div>
    <div class="seg" role="group" aria-label="Medida del gráfico">${[['weight', 'Peso'], ['avg', 'Reps por mini serie']].map(([id, l]) => `<button data-act="metric" data-id="${id}">${l}</button>`).join('')}</div>
    <div id="chart"></div>
    <table><thead><tr><th>Fecha</th><th>Peso</th><th>Series</th></tr></thead><tbody>${[...ex.points].reverse().map((p) =>
      `<tr><td>${shortDate(p.t)}</td><td>${kg(p.weight)} kg</td><td>${p.reps.join(' + ')}</td></tr>`).join('')}</tbody></table>
    <button class="btn" data-act="close">Cerrar</button>`);
  drawChart();
}

function drawChart() {
  const { ex, metric, i } = chart;
  const box = $('#chart');
  const W = Math.max(260, box.clientWidth);
  const H = 210;
  const pad = { left: 44, right: 16, top: 14, bottom: 28 };
  const g = P.layout(ex.points, metric, W, H, pad);
  const p = ex.points[i];
  const [px, py] = g.xy[i];
  const n = ex.points.length;
  for (const b of sheet.querySelectorAll('[data-act=metric]')) b.setAttribute('aria-pressed', b.dataset.id === metric);
  const dots = n <= 25 ? g.xy.map(([x, y]) => `<circle class="dot" cx="${x}" cy="${y}" r="4.5"/>`).join('') : '';
  box.innerHTML = `<p class="readout" aria-live="polite"><b>${metric === 'weight' ? `${kg(p.weight)} kg` : p.minis ? `${kg(p.avg)} por mini serie` : 'Sin mini series'}</b>
      <span>${shortDate(p.t)}: ${metric === 'weight' ? '' : `${kg(p.weight)} kg, `}${p.reps.join(' + ')}</span></p>
    <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" tabindex="0" role="img" aria-label="${metric === 'weight' ? 'Peso' : 'Repeticiones por mini serie'} en cada sesión. Usa las flechas para recorrer.">
      ${g.ticks.map((t) => `<line class="grid" x1="${pad.left}" x2="${W - pad.right}" y1="${t.y}" y2="${t.y}"/><text x="${pad.left - 8}" y="${t.y + 5}" text-anchor="end">${kg(t.v)}</text>`).join('')}
      <line class="cross" x1="${px}" x2="${px}" y1="${pad.top}" y2="${H - pad.bottom}"/>
      <polyline points="${g.xy.map((c) => c.join(',')).join(' ')}"/>${dots}<circle class="dot sel" cx="${px}" cy="${py}" r="8"/>
      ${n > 1 ? `<text x="${pad.left}" y="${H - 6}">${shortDate(ex.points[0].t)}</text><text x="${W - pad.right}" y="${H - 6}" text-anchor="end">${shortDate(ex.points[n - 1].t)}</text>`
        : `<text x="${px}" y="${H - 6}" text-anchor="middle">${shortDate(p.t)}</text>`}
    </svg>${n > 1 ? '<p class="muted">Desliza sobre el gráfico para ver cada sesión.</p>' : '<p class="muted">Con la próxima sesión empieza a dibujarse la curva.</p>'}`;
  chart.xs = g.xy.map((c) => c[0]);
}

/** Selecciona la sesión más cercana al dedo. */
function chartPointer(ev) {
  const svg = ev.target.closest?.('#chart svg');
  if (!svg || !chart || (ev.type === 'pointermove' && ev.pointerType !== 'mouse' && !ev.pressure)) return;
  const r = svg.getBoundingClientRect();
  const x = (ev.clientX - r.left) * (svg.viewBox.baseVal.width / r.width);
  const i = chart.xs.reduce((best, v, k) => (Math.abs(v - x) < Math.abs(chart.xs[best] - x) ? k : best), 0);
  if (i !== chart.i) { chart.i = i; drawChart(); }
}

function raiseCards(day) {
  return day.exercises.map((e) => {
    const w = P.suggestWeight(e, state.sessions, state.settings);
    return w === null ? '' : `<section class="raise"><p><b>${esc(e.name)}: sube a ${kg(w)} kg</b>Llegaste fácil a la meta con ${kg(e.weight)} kg en tus últimas dos sesiones.</p>
      <div class="row"><button class="btn" data-act="raise-no" data-id="${esc(e.id)}">Ahora no</button><button class="btn primary" data-act="raise" data-id="${esc(e.id)}">Subir</button></div></section>`;
  }).join('');
}

function openCalDay(k) {
  const sessions = C.byDate(state.sessions).get(k) ?? [];
  const title = `<h2 class="cap">${longDate(k)}</h2>`;
  const close = '<button class="btn" data-act="close">Cerrar</button>';
  if (sessions.length) {
    openSheet(`${title}${sessions.map((s) => `<p><b>${esc(s.dayName)}</b></p>${s.items.length
      ? sessionItems(s)
      : `<p class="muted">Marcado a mano, sin series registradas.</p><button class="btn danger" data-act="unmark" data-id="${esc(s.id)}">Quitar marca</button>`}`).join('')}${close}`);
  } else if (k > today()) {
    const u = C.upcoming(state, today(), k).find((x) => x.key === k);
    openSheet(`${title}<p>${u ? `Toca ${esc(dayById(u.dayId).name)}, si no te saltas ninguna sesión antes.` : 'Día de descanso.'}</p>${close}`);
  } else if (!state.days.length) {
    openSheet(`${title}<p>Primero crea tu rutina para poder marcar qué entrenaste.</p>${close}`);
  } else {
    openSheet(`${title}<p>¿Entrenaste ese día sin usar la app? Elige qué hiciste para marcarlo.</p><div class="stack">${state.days.map((d) =>
      `<button class="btn" data-act="mark" data-k="${k}" data-id="${esc(d.id)}">${esc(d.name)}${d.id === state.nextDayId ? '<small>Es la sesión pendiente: la rutina avanzará</small>' : ''}</button>`).join('')}${close}</div>`);
  }
}

function viewHoy() {
  if (!state.days.length) {
    return `<h1>Arma tu rutina</h1><p>Crea tus días con sus ejercicios, o parte de un ejemplo y cámbialo a tu gusto.</p>
      <div class="stack"><button class="btn primary" data-act="new-day">Crear mi primer día</button>
      <button class="btn" data-act="example">Cargar rutina de ejemplo</button></div>`;
  }
  const day = dayById(state.nextDayId);
  const last = state.sessions.at(-1);
  const others = state.days.filter((d) => d !== day);
  const { lead, note } = todayStatus();
  return `<p class="lead">${lead}</p><h1>${esc(day.name)}</h1>${note ? `<p>${note}</p>` : ''}
    ${state.plan.length ? streakBox() : '<button class="btn" data-act="tab" data-id="calendario">Elegir mis días de entrenamiento</button>'}
    ${state.active ? '' : raiseCards(day)}
    ${day.exercises.length ? `<ol class="list">${day.exercises.map((e) => `<li>${exLine(e, day.exercises)}</li>`).join('')}</ol>`
      : '<p>Este día aún no tiene ejercicios. Agrégalos en Rutina.</p>'}
    ${last ? `<p class="muted">Última sesión: ${esc(last.dayName)}, ${longDate(C.key(last.startedAt))}.</p>` : ''}
    ${others.length ? `<h2>Hacer otro día</h2><div class="chips">${others.map((d) => `<button data-act="pick-day" data-id="${esc(d.id)}">${esc(d.name)}</button>`).join('')}</div>` : ''}
    <div class="dock">${state.active ? '<button class="btn primary huge" data-act="resume">Continuar entrenamiento</button>'
      : `<button class="btn primary huge" data-act="start" ${day.exercises.length ? '' : 'disabled'}>Empezar</button>`}</div>`;
}

function viewRutina() {
  return `<h1>Rutina</h1>${state.days.map((d) => `
    <section class="day"><header><h2>${esc(d.name)}</h2><button class="link" data-act="edit-day" data-id="${esc(d.id)}">Editar día</button></header>
      <ol class="list">${d.exercises.map((e) => `<li><button data-act="edit-ex" data-day="${esc(d.id)}" data-id="${esc(e.id)}">${exLine(e, d.exercises)}</button></li>`).join('')}</ol>
      <button class="btn" data-act="new-ex" data-day="${esc(d.id)}">Agregar ejercicio</button></section>`).join('')}
    <div class="stack"><button class="btn primary" data-act="new-day">Agregar día</button>
    ${state.days.length ? '' : '<button class="btn" data-act="example">Cargar rutina de ejemplo</button>'}</div>`;
}

const stepper = (name, label, value, step, unit = '') => `
  <div class="field"><label for="f-${name}">${label}</label><div class="stepper">
    <button type="button" data-act="step" data-for="f-${name}" data-by="${-step}" aria-label="Bajar ${label}">−</button>
    <input id="f-${name}" name="${name}" inputmode="decimal" autocomplete="off" value="${kg(value)}"><span>${unit}</span>
    <button type="button" data-act="step" data-for="f-${name}" data-by="${step}" aria-label="Subir ${label}">+</button></div></div>`;
const toggle = (name, label, on, note = '') => `
  <label class="toggle"><span>${label}${note ? `<small>${note}</small>` : ''}</span><input type="checkbox" name="${name}" ${on ? 'checked' : ''}></label>`;

function viewAjustes() {
  const s = state.settings;
  return `<h1>Ajustes</h1><form id="settings">
    ${stepper('restSet', 'Descanso entre mini series', s.restSet, 5, 's')}
    ${stepper('restEx', 'Descanso entre ejercicios', s.restEx, 15, 's')}
    ${stepper('step', 'Salto de peso', s.step, 0.5, 'kg')}
    ${stepper('easyMinis', 'Sugerir más peso si llego a la meta en', s.easyMinis, 1, 'mini series o menos')}
    ${toggle('sound', 'Sonido', s.sound)}
    ${toggle('vibrate', 'Vibración', s.vibrate, alerts.canVibrate() ? '' : 'Este navegador no permite vibrar')}
    ${toggle('countInitial', 'La serie inicial suma a la meta', s.countInitial, 'Rige desde el próximo entrenamiento')}
    </form><button class="btn" data-act="test-alarm">Probar aviso</button>
    <h2>Respaldo</h2><p>Tus datos viven solo en este teléfono. Guarda una copia de vez en cuando.</p>
    <div class="stack"><button class="btn" data-act="export">Exportar respaldo</button>
    <button class="btn" data-act="import">Importar respaldo</button></div>
    <h2>Instalar en el celular</h2><p>Android: menú de Chrome, “Agregar a pantalla principal”. iPhone: en Safari, Compartir, “Agregar a inicio”.</p>
    <p class="muted">Ilustraciones: <a href="https://github.com/everkinetic/data" target="_blank" rel="noopener">Everkinetic</a>, licencia <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noopener">CC BY-SA 4.0</a>, reducidas de tamaño.</p>
    <p class="muted">${plural(state.sessions.length, 'sesión guardada', 'sesiones guardadas')}</p>`;
}

function renderTraining() {
  const w = state.active;
  if (w.phase === 'summary') return renderSummary(w);
  const item = w.items[w.current];
  const done = L.effective(item, w.countInitial);
  const rest = w.phase !== 'set';
  const first = !item.sets.length;
  const sets = item.sets.map((s) => `<span class="${s.kind}">${s.reps}</span>`).join('');
  const missing = Math.max(0, item.target - done);

  let body;
  let controls;
  if (rest) {
    const offer = w.offer !== null ? w.items[w.offer] : null;
    const next = w.next !== null ? w.items[w.next] : null;
    body = `<p class="what">${w.phase === 'restSet' ? 'Descansa' : `${esc(item.name)} listo`}</p>
      <p class="big" id="clock" role="timer">${clock(L.remaining(w, Date.now()))}</p>
      <p class="sub">${w.phase === 'restSet' ? `Llevas ${done} de ${item.target}, faltan ${missing}` : `${done} repeticiones efectivas`}</p>`;
    controls = `${offer ? `<div class="offer"><p>Hazlo durante este descanso</p>
        <button class="btn primary huge" data-act="goto" data-i="${w.offer}"><span class="ex">${offer.img ? thumb(offer.img) : ''}<span>${esc(offer.name)}<small>${esc(offer.group)}, ${kg(offer.weight)} kg</small></span></span></button></div>` : ''}
      ${w.phase === 'restEx' && next && w.next !== w.offer ? `<p class="next">Después: <b>${esc(next.name)}</b>, ${kg(next.weight)} kg</p>` : ''}
      <div class="row"><button class="btn" data-act="plus15">+15 s</button><button class="btn ${offer ? '' : 'primary'}" data-act="skip-rest">Saltar</button></div>`;
  } else {
    body = `<p class="what">${first ? 'Serie inicial' : `Mini serie ${item.sets.length}, al fallo`}</p>
      <p class="big">${reps}</p>
      <p class="sub">${first ? `Después, ${item.target} efectivas en mini series` : `Llevas ${done} de ${item.target}, faltan ${missing}`}</p>`;
    controls = `<div class="row reps"><button class="btn" data-act="rep" data-by="-1" aria-label="Una repetición menos">−</button>
        <button class="btn" data-act="rep" data-by="1" aria-label="Una repetición más">+</button></div>
      <button class="btn primary huge" data-act="log">Listo, ${plural(reps, 'repetición', 'repeticiones')}</button>`;
  }
  app.innerHTML = `<div class="train ${rest ? 'rest' : 'work'}">
    <header><button class="btn slim" data-act="leave">Salir</button>
      <button class="btn slim" data-act="queue">Ejercicio ${w.current + 1} de ${w.items.length}</button>
      <button class="btn slim" data-act="undo" ${undo.length ? '' : 'disabled'}>Deshacer</button></header>
    <div class="title"><h1>${esc(item.name)}</h1><button class="weight" data-act="weight">${kg(item.weight)} kg</button></div>
    <section class="tank"><div class="level" id="level"></div>
      ${!rest && item.img ? `<button class="demo" data-act="demo" aria-label="Ver ejercicio en grande">${motion(item.img, item.name)}</button>` : ''}<div class="content">${body}</div></section>
    <div class="goal"><div class="bar"><i style="width:${Math.min(100, (done / item.target) * 100)}%"></i></div>
      <div class="sets">${sets || '<em>Aún sin series</em>'}</div></div>
    <div class="controls">${controls}</div></div>`;
  lastSecond = null;
  tickTimer();
}

function renderSummary(w) {
  const did = w.items.filter((i) => i.sets.length);
  app.innerHTML = `<main class="summary"><h1>Entrenamiento completo</h1>
    <p>${esc(w.dayName)}, ${plural(Math.max(1, Math.round((Date.now() - w.startedAt) / 60000)), 'minuto', 'minutos')}.</p>
    <ol class="list">${w.items.map((i, n) => `<li><button data-act="goto" data-i="${n}"><b>${esc(i.name)}</b><small>${i.sets.length
      ? `${kg(i.sets.at(-1).weight)} kg, ${i.sets.map((s) => s.reps).join(' + ')}` : 'Saltado. Toca para hacerlo'}</small></button></li>`).join('')}</ol>
    <div class="dock"><button class="btn" data-act="undo" ${undo.length ? '' : 'disabled'}>Deshacer lo último</button>
      <button class="btn primary huge" data-act="finish">${did.length ? 'Guardar sesión' : 'Cerrar sin guardar'}</button></div></main>`;
}

// ---------- Cronómetro ----------
function tickTimer() {
  const w = state.active;
  if (!training || !w?.timer) return;
  const now = Date.now();
  const left = L.remaining(w, now);
  if (left <= 0) {
    const late = now - w.timer.endsAt;
    L.endRest(w);
    resetReps();
    commit();
    render(); // una hoja abierta (por ejemplo, el peso) sigue ahí
    if (late < 60_000) { // tras una ausencia larga el aviso ya no sirve
      alerts.alarm(state.settings);
      document.body.classList.remove('flash');
      void document.body.offsetWidth;
      document.body.classList.add('flash');
    }
    return;
  }
  const level = $('#level');
  if (level) level.style.transform = `scaleY(${Math.min(1, left / (w.timer.total * 1000))})`;
  const sec = Math.ceil(left / 1000);
  if (sec !== lastSecond) {
    const el = $('#clock');
    if (el) el.textContent = clock(left);
    if (sec <= 3 && lastSecond !== null) alerts.tick(state.settings);
    lastSecond = sec;
  }
}
setInterval(tickTimer, 200);
let shownDay = C.key(Date.now());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  tickTimer();
  if (shownDay !== C.key(Date.now())) { // la app quedó abierta de un día para otro
    shownDay = C.key(Date.now());
    if (!training && !sheet.open) render();
  }
});

function resetReps() {
  const w = state.active;
  if (w) reps = L.suggestedReps(w.items[w.current], state.sessions);
}

/** Aplica un cambio al entrenamiento dejando cómo deshacerlo. */
let lastChange = 0;
function change(fn) {
  // Un doble toque en "Listo" no debe saltarse también el descanso.
  if (Date.now() - lastChange < 500) return;
  lastChange = Date.now();
  undo.push(JSON.stringify(state.active));
  if (undo.length > 30) undo.shift();
  fn(state.active);
  resetReps();
  commit();
  closeSheet();
  render();
}

// ---------- Editores ----------
/** draft: valores aún sin guardar, al volver del catálogo. */
function editExercise(dayId, id, draft) {
  const day = dayById(dayId);
  const found = day.exercises.find((e) => e.id === id);
  const ex = draft ?? found ?? { ...L.normalizeExercise({}), name: '', group: 'Pecho', img: null };
  editing = { dayId, ex, isNew: !found };
  const i = day.exercises.indexOf(found);
  openSheet(`<form id="ex-form"><h2>${found ? 'Editar ejercicio' : 'Nuevo ejercicio'}</h2>
    ${ex.img ? `<div class="figure">${motion(ex.img, ex.name)}</div>` : ''}
    <div class="row"><button type="button" class="btn" data-act="change-img">${ex.img ? 'Cambiar imagen' : 'Elegir imagen'}</button>
    ${ex.img ? '<button type="button" class="btn" data-act="no-img">Quitar imagen</button>' : ''}</div>
    <div class="field"><label for="f-name">Nombre</label><input id="f-name" name="name" value="${esc(ex.name)}" maxlength="60" autocomplete="off" required></div>
    <div class="field"><label for="f-group">Grupo muscular</label><select id="f-group" name="group">${L.GROUPS.map((g) => `<option ${g === ex.group ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
    ${stepper('weight', 'Peso', ex.weight, state.settings.step, 'kg')}
    ${stepper('initial', 'Serie inicial', ex.initial, 1, 'reps')}
    ${stepper('target', 'Meta de repeticiones efectivas', ex.target, 1, 'reps')}
    <p class="muted">Las mini series pueden ser de cualquier cantidad. El ejercicio termina cuando suman la meta o más.</p>
    <div class="field"><label for="f-pair">En pareja con</label><select id="f-pair" name="pairId"><option value="">Ninguno</option>${day.exercises.filter((e) => e !== found).map((e) =>
      `<option value="${esc(e.id)}" ${e.id === ex.pairId ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></div>
    <div class="stack"><button class="btn primary" type="submit">Guardar</button>
    ${found ? `<div class="row"><button type="button" class="btn" data-act="move-ex" data-by="-1" ${i === 0 ? 'disabled' : ''}>Subir</button>
      <button type="button" class="btn" data-act="move-ex" data-by="1" ${i === day.exercises.length - 1 ? 'disabled' : ''}>Bajar</button></div>
      <button type="button" class="btn danger" data-act="del-ex">Eliminar ejercicio</button>` : ''}
    <button type="button" class="btn" data-act="close">Cancelar</button></div></form>`);
}

/** Lo escrito en el formulario, para no perderlo al ir y volver del catálogo. */
function readDraft() {
  const f = Object.fromEntries(new FormData($('#ex-form')));
  return { ...L.normalizeExercise({ ...editing.ex, ...f, pairId: f.pairId || null }), name: f.name };
}

const pickRows = () => {
  const list = searchCatalog(pick);
  return list.length ? list.map((c) => `<li><button data-act="picked" data-id="${c.id}"><span class="ex">${motion(c.id, c.name)}<span><b>${esc(c.name)}</b><small>${c.group}</small></span></span></button></li>`).join('')
    : '<li>Nada con esos filtros. Prueba otra palabra o quita “Solo máquinas”.</li>';
};

function openCatalog() {
  openSheet(`<h2>Elige un ejercicio</h2><form id="pick-form">
    <input name="q" aria-label="Buscar" placeholder="Buscar" autocomplete="off" value="${esc(pick.q)}">
    <select name="group" aria-label="Grupo muscular"><option value="">Todos los grupos</option>${L.GROUPS.filter((g) => CATALOG.some((c) => c.group === g)).map((g) => `<option ${g === pick.group ? 'selected' : ''}>${g}</option>`).join('')}</select>
    ${toggle('machine', 'Solo máquinas y poleas', pick.machine)}</form>
    <ol class="list catalog" id="pick-list">${pickRows()}</ol>
    <div class="row sticky">${editing.draft ? '' : '<button class="btn" data-act="custom">Crear propio</button>'}<button class="btn" data-act="close">Cancelar</button></div>`);
}

function editDay(id) {
  const d = dayById(id);
  const i = state.days.indexOf(d);
  openSheet(`<form id="day-form" data-id="${d ? esc(d.id) : ''}"><h2>${d ? 'Editar día' : 'Nuevo día'}</h2>
    <div class="field"><label for="f-day">Nombre</label><input id="f-day" name="name" maxlength="60" autocomplete="off" required
      value="${esc(d?.name ?? `Día ${String.fromCharCode(65 + (state.days.length % 26))}`)}"></div>
    <div class="stack"><button class="btn primary" type="submit">Guardar</button>
    ${d ? `<div class="row"><button type="button" class="btn" data-act="move-day" data-id="${esc(id)}" data-by="-1" ${i === 0 ? 'disabled' : ''}>Subir</button>
      <button type="button" class="btn" data-act="move-day" data-id="${esc(id)}" data-by="1" ${i === state.days.length - 1 ? 'disabled' : ''}>Bajar</button></div>
      <button type="button" class="btn danger" data-act="del-day" data-id="${esc(id)}">Eliminar día</button>` : ''}
    <button type="button" class="btn" data-act="close">Cancelar</button></div></form>`);
}

function move(list, item, by) {
  const i = list.indexOf(item);
  const j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
}

function changeRoutine(fn) {
  fn();
  state = L.normalizeState(state);
  commit();
  closeSheet();
  render();
}

// ---------- Acciones ----------
const actions = {
  'hist-view': (d) => { histView = d.id; render(); },
  'hist-more': () => { histLimit += 30; render(); },
  progress: (d) => openProgress(d.key),
  metric: (d) => { chart.metric = d.id; drawChart(); },
  session: (d) => {
    const s = state.sessions.find((x) => x.id === d.id);
    openSheet(`<h2>${esc(s.dayName)}</h2><p class="cap">${longDate(C.key(s.startedAt))}${s.manual ? '' : `, ${minutes(s)} min`}</p>
      ${s.items.length ? sessionItems(s) : '<p class="muted">Marcada a mano, sin series registradas.</p>'}
      <div class="stack"><button class="btn danger" data-act="${s.manual ? 'unmark' : 'del-session'}" data-id="${esc(s.id)}">${s.manual ? 'Quitar marca' : 'Eliminar sesión'}</button>
      <button class="btn" data-act="close">Cerrar</button></div>`);
  },
  'del-session': (d) => ask({
    title: '¿Eliminar esta sesión?', text: 'Se borra del historial, del calendario y de la racha, y no se puede recuperar. La rutina sigue donde está.', yes: 'Eliminar', danger: true,
    run: () => { state.sessions = state.sessions.filter((s) => s.id !== d.id); commit(); render(); },
  }),
  raise: (d) => {
    const e = dayById(state.nextDayId).exercises.find((x) => x.id === d.id);
    e.weight = P.suggestWeight(e, state.sessions, state.settings) ?? e.weight;
    commit();
    render();
    toast(`${e.name} quedó en ${kg(e.weight)} kg.`);
  },
  'raise-no': (d) => { P.snooze(dayById(state.nextDayId).exercises.find((x) => x.id === d.id), state.sessions); commit(); render(); },
  weekday: (d) => {
    const set = new Set(C.planAt(state.plan, today()));
    const n = Number(d.d);
    if (!set.delete(n)) set.add(n);
    state.plan = C.setPlan(state.plan, set, today());
    commit();
    render();
  },
  month: (d) => {
    const x = new Date(month.y, month.m + Number(d.by), 1, 12);
    month = { y: x.getFullYear(), m: x.getMonth() };
    render();
  },
  'cal-day': (d) => openCalDay(d.k),
  mark: (d) => {
    const advanced = L.addManual(state, dayById(d.id), C.toDate(d.k).getTime());
    commit();
    closeSheet();
    render();
    toast(advanced ? 'Día marcado. La rutina avanzó.' : 'Día marcado.');
  },
  unmark: (d) => { L.removeManual(state, d.id); commit(); closeSheet(); render(); },
  tab: (d) => { tab = d.id; month = null; histLimit = 20; render(); scrollTo(0, 0); },
  close: closeSheet,
  confirm: () => { const run = onConfirm; onConfirm = null; closeSheet(); run?.(); },
  reload: () => location.reload(),

  example: () => changeRoutine(() => { state.days = L.exampleDays(); }),
  'pick-day': (d) => { state.nextDayId = d.id; commit(); render(); scrollTo(0, 0); },
  start: () => {
    state.active = L.createWorkout(dayById(state.nextDayId), state.settings, Date.now());
    undo = [];
    training = true;
    resetReps();
    commit();
    render();
    persist();
  },
  resume: () => { training = true; resetReps(); render(); },
  leave: () => {
    onConfirm = null;
    openSheet(`<h2>¿Salir del entrenamiento?</h2><div class="stack">
      <button class="btn primary" data-act="close">Seguir entrenando</button>
      <button class="btn" data-act="pause">Volver al inicio y retomar después</button>
      <button class="btn" data-act="finish">Terminar y guardar lo hecho</button>
      <button class="btn danger" data-act="discard">Descartar entrenamiento</button></div>`);
  },
  pause: () => { training = false; tab = 'hoy'; closeSheet(); render(); },
  discard: () => ask({
    title: '¿Descartar?', text: 'Se borran las series de este entrenamiento y la rutina no avanza.', yes: 'Descartar', danger: true,
    run: () => { state.active = null; training = false; tab = 'hoy'; commit(); render(); },
  }),
  finish: () => {
    const w = state.active;
    const s = L.toSession(w, Date.now());
    if (s) {
      state.sessions.push(s);
      state.nextDayId = L.dayAfter(state.days, w.dayId);
    }
    state.active = null;
    training = false;
    tab = 'hoy';
    undo = [];
    commit();
    closeSheet();
    render();
    scrollTo(0, 0);
    toast(s ? 'Sesión guardada. La rutina avanzó al siguiente día.' : 'No había series que guardar.');
  },

  rep: (d) => { reps = Math.min(100, Math.max(0, reps + Number(d.by))); renderTraining(); },
  log: () => {
    if (!reps) { toast('Anota al menos una repetición.'); return; }
    change((w) => L.registerSet(w, reps, state.settings, Date.now()));
  },
  'skip-rest': () => change(L.endRest),
  plus15: () => change((w) => { if (w.timer) { w.timer.endsAt += 15_000; w.timer.total += 15; } }),
  goto: (d) => change((w) => L.goTo(w, Number(d.i))),
  'end-ex': () => change((w) => L.endExercise(w, state.settings, Date.now())),
  undo: () => {
    if (!undo.length) return;
    const w = JSON.parse(undo.pop());
    if (w.timer && L.remaining(w, Date.now()) <= 0) L.endRest(w);
    state.active = w;
    resetReps();
    commit();
    render();
  },
  queue: () => {
    const w = state.active;
    const label = { pending: 'Pendiente', done: 'Listo', skipped: 'Saltado' };
    openSheet(`<h2>Ejercicios de hoy</h2><ol class="list">${w.items.map((i, n) => `<li ${n === w.current ? 'class="on"' : ''}><button data-act="goto" data-i="${n}">
      <b>${esc(i.name)}</b><small>${n === w.current ? 'Actual' : label[i.status]}${i.sets.length ? `, ${i.sets.map((s) => s.reps).join(' + ')}` : ''}</small></button></li>`).join('')}</ol>
      <div class="stack">${w.phase === 'restEx' ? '' : `<button class="btn" data-act="end-ex">${w.items[w.current].sets.length ? 'Terminar este ejercicio ahora' : 'Saltar este ejercicio'}</button>`}
      <button class="btn" data-act="close">Volver</button></div>`);
  },
  weight: () => {
    const i = state.active.items[state.active.current];
    openSheet(`<form id="weight-form" data-i="${state.active.current}"><h2>Peso de ${esc(i.name)}</h2>${stepper('weight', 'Peso', i.weight, state.settings.step, 'kg')}
      <p class="muted">Se usa desde la próxima serie y queda guardado en tu rutina.</p>
      <div class="stack"><button class="btn primary" type="submit">Guardar</button><button type="button" class="btn" data-act="close">Cancelar</button></div></form>`);
  },

  'new-day': () => editDay(null),
  'edit-day': (d) => editDay(d.id),
  'move-day': (d) => changeRoutine(() => move(state.days, dayById(d.id), Number(d.by))),
  'del-day': (d) => ask({
    title: `¿Eliminar ${dayById(d.id).name}?`, text: 'Se borra el día con sus ejercicios. Las sesiones ya guardadas se conservan.', yes: 'Eliminar', danger: true,
    run: () => changeRoutine(() => {
      if (state.nextDayId === d.id) state.nextDayId = L.dayAfter(state.days, d.id);
      state.days = state.days.filter((x) => x.id !== d.id);
    }),
  }),
  'new-ex': (d) => { editing = { dayId: d.day }; pick = { ...pick, q: '', group: '' }; openCatalog(); },
  custom: () => editExercise(editing.dayId, null),
  'change-img': () => {
    editing = { ...editing, draft: readDraft() };
    pick = { q: '', group: editing.draft.group, machine: false };
    openCatalog();
  },
  'no-img': () => { const d = readDraft(); editExercise(editing.dayId, d.id, { ...d, img: null }); },
  picked: (d) => {
    const c = CATALOG.find((x) => x.id === d.id);
    const base = editing.draft ?? { ...L.normalizeExercise({}), name: '', group: c.group };
    editExercise(editing.dayId, base.id, { ...base, name: base.name.trim() || c.name, img: c.id });
  },
  demo: () => {
    const i = state.active.items[state.active.current];
    openSheet(`<h2>${esc(i.name)}</h2><div class="poses"><figure><img src="img/${i.img}-1.webp" alt=""><figcaption>Inicio</figcaption></figure>
      <figure><img src="img/${i.img}-2.webp" alt=""><figcaption>Final</figcaption></figure></div><button class="btn" data-act="close">Volver</button>`);
  },
  'edit-ex': (d) => editExercise(d.day, d.id),
  'move-ex': (d) => { const { dayId, ex } = editing; changeRoutine(() => move(dayById(dayId).exercises, dayById(dayId).exercises.find((e) => e.id === ex.id), Number(d.by))); },
  'del-ex': () => {
    const { dayId, ex } = editing;
    ask({
      title: `¿Eliminar ${ex.name}?`, text: 'Se quita de la rutina. Las sesiones ya guardadas se conservan.', yes: 'Eliminar', danger: true,
      run: () => changeRoutine(() => { const day = dayById(dayId); day.exercises = day.exercises.filter((e) => e.id !== ex.id); }),
    });
  },

  step: (d) => {
    const input = document.getElementById(d.for);
    const v = parseFloat(input.value.replace(',', '.')) || 0;
    input.value = kg(Math.max(0, v + Number(d.by)));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  },
  'test-alarm': () => alerts.alarm(state.settings),
  export: async () => { if (await exportBackup(state)) toast('Respaldo listo.'); },
  import: () => $('#file').click(),
};

document.addEventListener('click', (ev) => {
  alerts.unlockAudio();
  if (ev.target === sheet) { closeSheet(); return; }
  const b = ev.target.closest('[data-act]');
  if (b && !b.disabled) actions[b.dataset.act]?.(b.dataset);
});

document.addEventListener('pointerdown', chartPointer);
document.addEventListener('pointermove', chartPointer);
document.addEventListener('keydown', (ev) => {
  const by = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
  if (!by || !chart || !ev.target.closest?.('#chart svg')) return;
  ev.preventDefault();
  chart.i = Math.min(chart.ex.points.length - 1, Math.max(0, chart.i + by));
  drawChart();
  $('#chart svg').focus();
});

document.addEventListener('submit', (ev) => {
  ev.preventDefault();
  if (ev.target.id === 'pick-form') { document.activeElement?.blur(); return; }
  const f = Object.fromEntries(new FormData(ev.target));
  if (ev.target.id === 'ex-form') {
    const { dayId, ex, isNew } = editing;
    if (!f.name.trim()) return;
    changeRoutine(() => {
      const list = dayById(dayId).exercises;
      const next = L.normalizeExercise({ ...f, id: ex.id, img: ex.img, snooze: ex.snooze, pairId: list.find((e) => e.id === ex.id)?.pairId ?? null });
      if (isNew) list.push(next); else list[list.findIndex((e) => e.id === ex.id)] = next;
      L.setPair(list, ex.id, f.pairId || null);
    });
  } else if (ev.target.id === 'day-form') {
    const id = ev.target.dataset.id;
    if (!f.name.trim()) return;
    changeRoutine(() => { if (id) dayById(id).name = f.name; else state.days.push({ id: L.uid(), name: f.name, exercises: [] }); });
    if (!id) { tab = 'rutina'; render(); }
  } else if (ev.target.id === 'weight-form') {
    const w = state.active;
    const item = w.items[Number(ev.target.dataset.i)];
    item.weight = L.normalizeExercise({ weight: f.weight }).weight;
    const ex = dayById(w.dayId)?.exercises.find((e) => e.id === item.exId);
    if (ex) ex.weight = item.weight;
    commit();
    closeSheet();
    render();
  }
});

document.addEventListener('input', (ev) => {
  const form = ev.target.closest('#pick-form');
  if (!form) return;
  pick = { q: form.elements.q.value, group: form.elements.group.value, machine: form.elements.machine.checked };
  $('#pick-list').innerHTML = pickRows();
});

document.addEventListener('change', async (ev) => {
  const form = ev.target.closest('#settings');
  if (form) {
    const f = Object.fromEntries(new FormData(form));
    for (const k of ['sound', 'vibrate', 'countInitial']) f[k] = form.elements[k].checked;
    state = L.normalizeState({ ...state, settings: f });
    for (const k of ['restSet', 'restEx', 'step', 'easyMinis']) form.elements[k].value = kg(state.settings[k]);
    commit();
  } else if (ev.target.id === 'file') {
    const file = ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const next = L.parseBackup(await file.text());
      ask({
        title: '¿Reemplazar tus datos?', yes: 'Reemplazar', danger: true,
        text: `El respaldo trae ${plural(next.days.length, 'día', 'días')} de rutina y ${plural(next.sessions.length, 'sesión', 'sesiones')}. Lo que hay ahora en este teléfono se pierde.`,
        run: () => { state = next; undo = []; training = false; tab = 'hoy'; commit(); render(); toast('Respaldo importado.'); },
      });
    } catch (e) { toast(e.message); }
  }
});

resetReps();
render();

if ('serviceWorker' in navigator) {
  const hadOne = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadOne && !training) toast('Hay una versión nueva.', { act: 'reload', label: 'Actualizar' });
  });
}
