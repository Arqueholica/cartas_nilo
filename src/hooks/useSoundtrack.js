import { useRef, useEffect, useCallback } from 'react';

/**
 * useSoundtrack — música de fondo del libro
 *
 * Suena en bucle durante toda la lectura. Ningún navegador deja sonar
 * nada hasta que el lector interactúa con la página, así que la música
 * arranca en el primer gesto de lectura: «Comenzar lectura», pasar
 * página, tocar el libro, «Continuar»… (no al tocar la barra superior ni
 * las opciones, donde el lector puede estar precisamente quitándola).
 *
 * El volumen pasa por Web Audio (un nodo de ganancia) y no por la
 * propiedad volume del elemento de audio, porque en iPhone y iPad esa
 * propiedad no hace nada. Así el control de volumen funciona en todas
 * partes y los cambios se hacen con fundidos suaves, nunca de golpe.
 *
 * La escala 1–10 es perceptual (ganancia = (v/10)²): a oído, cada paso
 * sube lo mismo. Con la grabación actual, muy fuerte, el 3 por defecto
 * queda como fondo discreto.
 *
 * Al cambiar de pestaña o bloquear el móvil la música se pausa, y sigue
 * al volver.
 *
 * @param track      { src, loop? } o null si el libro no tiene música
 * @param o.enabled  sonido activado (opciones de lectura)
 * @param o.volume   1–10
 * @param o.muted    silenciado (botón de la barra)
 * @returns { start } — arranca la música; llamarlo desde un gesto
 */
const FADE_IN  = 1.6;   // s
const FADE     = 0.35;  // s, cambios de volumen y silencio

export const gainFor = (v) => Math.pow(Math.min(10, Math.max(0, v)) / 10, 2);

export function useSoundtrack(track, { enabled, volume, muted }) {
  const st = useRef({ audio: null, ctx: null, gain: null, started: false });
  // En desarrollo, a mano para poder auditarlo
  if (import.meta.env.DEV) window.__soundtrack = st.current;
  const want = useRef({ enabled, volume, muted });
  want.current = { enabled, volume, muted };

  const target = () => {
    const w = want.current;
    return w.enabled && !w.muted ? gainFor(w.volume) : 0;
  };

  const ramp = (to, secs) => {
    const { ctx, gain } = st.current;
    if (!ctx || !gain) return;
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(to, t + secs);
  };

  /**
   * Arranca la música. Debe llamarse dentro de un gesto del lector (en
   * iPhone, en el mismo instante). `next` adelanta las opciones que el
   * gesto acaba de cambiar y que React aún no ha aplicado.
   */
  const start = useCallback((next) => {
    const s = st.current;
    if (next) want.current = { ...want.current, ...next };
    if (!track?.src || !want.current.enabled) return;
    if (s.started && s.audio && !s.audio.paused) { ramp(target(), FADE); return; }
    if (!s.audio) {
      const audio = new Audio(track.src);
      audio.loop = track.loop !== false;
      audio.preload = 'auto';
      s.audio = audio;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        s.ctx = new Ctx();
        const src = s.ctx.createMediaElementSource(audio);
        s.gain = s.ctx.createGain();
        s.gain.gain.value = 0;
        src.connect(s.gain).connect(s.ctx.destination);
      } catch {
        // Sin Web Audio: el volumen del elemento, sin fundidos
        s.ctx = null; s.gain = null;
      }
    }
    s.ctx?.resume?.();
    if (!s.gain) s.audio.volume = target();
    s.audio.play().then(() => {
      s.started = true;
      ramp(target(), FADE_IN);
    }).catch(() => { /* bloqueado: se reintenta en el siguiente gesto */ });
  }, [track]);

  // Primer gesto de lectura → arrancar
  useEffect(() => {
    if (!track?.src) return undefined;
    const onPointer = (e) => {
      if (st.current.started) return;
      if (e.target.closest?.('.bar, .ro-panel, .sidebar, .notes-col')) return;
      start();
    };
    const onKey = (e) => {
      if (st.current.started) return;
      if (['ArrowRight', 'ArrowLeft', ' ', 'PageDown', 'PageUp', 'Enter'].includes(e.key)) start();
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [track, start]);

  // Volumen, silencio y activación: fundidos
  useEffect(() => {
    const s = st.current;
    if (!s.audio || !s.started) return;
    if (!s.gain) { s.audio.volume = target(); return; }
    ramp(target(), FADE);
    if (!enabled) {
      const t = setTimeout(() => { if (!want.current.enabled) s.audio.pause(); }, FADE * 1000 + 50);
      return () => clearTimeout(t);
    }
    if (s.audio.paused && !document.hidden) s.audio.play().catch(() => {});
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, volume, muted]);

  // Pestaña oculta o móvil bloqueado: pausa; al volver, sigue
  useEffect(() => {
    const onVis = () => {
      const s = st.current;
      if (!s.audio || !s.started) return;
      if (document.hidden) { ramp(0, 0.2); setTimeout(() => document.hidden && s.audio.pause(), 220); }
      else if (want.current.enabled) {
        s.ctx?.resume?.();
        s.audio.play().then(() => ramp(target(), FADE_IN / 2)).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Al desmontar
  useEffect(() => () => {
    const s = st.current;
    s.audio?.pause();
    s.ctx?.close?.();
  }, []);

  return { start, isStarted: () => st.current.started };
}
