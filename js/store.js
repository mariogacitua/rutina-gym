import { normalizeState } from './logic.js';

// github.io comparte almacenamiento entre todos los proyectos de la cuenta: la clave lleva prefijo.
const KEY = 'rutina-gym:state';

export function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { /* almacenamiento bloqueado */ }
  if (!raw) return normalizeState({});
  try { return normalizeState(JSON.parse(raw)); } catch {
    // No pisar datos ilegibles: se guardan aparte antes de partir de cero.
    try { localStorage.setItem(KEY + ':danado', raw); } catch { /* sin espacio */ }
    return normalizeState({});
  }
}

export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}

/** Pide al navegador que no borre los datos cuando falte espacio. */
export async function persist() {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}

export async function exportBackup(state) {
  const d = new Date();
  const stamp = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const text = JSON.stringify({ app: 'rutina-gym', exportedAt: d.toISOString(), state }, null, 1);
  const file = new File([text], `rutina-gym-${stamp}.json`, { type: 'application/json' });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return true;
}
