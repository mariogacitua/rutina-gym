// Sonido, vibración y pantalla encendida.
let ctx = null;
let lock = null;
let wantLock = false;

/** Los navegadores solo permiten audio después de un toque: llamar desde un evento de usuario. */
export function unlockAudio() {
  try {
    if (!ctx) {
      // "transient" baja la música un momento en vez de cortarla (iOS).
      if (navigator.audioSession) navigator.audioSession.type = 'transient';
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch { /* sin audio */ }
}

function beep(freq, at, dur, gain = 0.5) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const t = ctx.currentTime + at;
  o.type = 'square';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.setValueAtTime(gain, t + dur - 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur);
}

export function tick(settings) {
  if (settings.sound && ctx?.state === 'running') beep(660, 0, 0.09, 0.2);
}

export function alarm(settings) {
  if (settings.sound && ctx) {
    const play = () => { beep(880, 0, 0.16); beep(880, 0.24, 0.16); beep(1320, 0.48, 0.4); };
    if (ctx.state === 'running') play(); else ctx.resume().then(play).catch(() => {});
  }
  if (settings.vibrate) navigator.vibrate?.([300, 120, 300, 120, 500]);
}

export const canVibrate = () => 'vibrate' in navigator;

async function acquire() {
  if (!wantLock || lock || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
  try {
    const l = await navigator.wakeLock.request('screen');
    if (!wantLock) { l.release(); return; }
    lock = l;
    l.addEventListener('release', () => { if (lock === l) lock = null; });
  } catch { /* batería baja o no disponible */ }
}

export function keepAwake(on) {
  wantLock = on;
  if (on) acquire(); else { lock?.release(); lock = null; }
}

document.addEventListener('visibilitychange', acquire);
