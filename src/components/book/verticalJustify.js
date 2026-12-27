import { useLayoutEffect } from 'react';

/**
 * verticalJustify — cuadrar la página al pie
 *
 * El paginador llena cada caja todo lo que puede, pero a veces quedan dos
 * o tres líneas libres al pie que no se pueden ocupar sin romper una
 * regla: la nota integrada siguiente no cabe entera, o partir el párrafo
 * dejaría menos de dos líneas a un lado. En imprenta, esas páginas se
 * cuadran repartiendo el sobrante en el interlineado y entre párrafos,
 * para que la última línea caiga justo en el pie de la caja. Eso hace
 * este módulo, al pintar la página (no cambia el reparto del texto):
 *
 *   1. Interlineado: hasta un 3 % más (MAX_LEADING). No cambia dónde
 *      se parten las líneas, solo su separación, y a esa escala no se
 *      percibe.
 *   2. Si no basta, el resto se reparte a partes iguales entre los
 *      bloques (párrafos, notas integradas), hasta un máximo por hueco
 *      (MAX_GAP, en fracción de línea).
 *   3. Si ni así se cuadra, la página se deja como está: un interlineado
 *      abierto sin llegar al pie no aporta nada.
 *
 * Solo se cuadran las páginas que el paginador marca con `justify`: las
 * de texto corrido que no acaban una carta (la última página de una
 * carta acaba donde acaba el texto, como en un libro impreso).
 */
const MAX_LEADING = 0.03;
const MAX_GAP     = 0.6;
const TOLERANCE   = 2;      // px por debajo de los cuales no se toca nada

function reset(box) {
  for (const el of box.children) {
    el.style.marginTop = '';
    el.style.marginBottom = '';
    if (el.classList.contains('bt')) el.style.lineHeight = '';
  }
  delete box.dataset.vj;
}

export function justifyBox(box) {
  if (!box) return null;
  reset(box);
  const kids = [...box.children];
  if (!kids.length) return null;

  const bottom = (el) => el.offsetTop + el.offsetHeight;
  const height = box.clientHeight;
  const free = height - bottom(kids[kids.length - 1]) - TOLERANCE;
  if (free <= 0) return null;

  const firstBt = kids.find((el) => el.classList.contains('bt'));
  if (!firstBt) return null;
  const lh = parseFloat(getComputedStyle(firstBt).lineHeight);
  if (!lh || free > 5 * lh) return null;

  // Líneas de texto corrido y huecos entre bloques, medidos tal cual
  const lines = kids.reduce((n, el) => n
    + (el.classList.contains('bt') ? Math.round(el.offsetHeight / lh) : 0), 0);
  const gaps = [];
  for (let k = 1; k < kids.length; k++) {
    const g = kids[k].offsetTop - bottom(kids[k - 1]);
    if (g >= 0) gaps.push({ k, g });
  }

  const leadCap = lines * lh * MAX_LEADING;
  const gapCap  = gaps.length * lh * MAX_GAP;
  if (leadCap + gapCap < free) return null;            // no se puede cuadrar

  const lead  = Math.min(free, leadCap);
  const extra = gaps.length ? (free - lead) / gaps.length : 0;

  if (lead > 0 && lines) {
    // Sin unidades (proporción del cuerpo), como el original: un valor en
    // px se heredaría tal cual a los superíndices y les haría crecer la
    // línea
    const fs = parseFloat(getComputedStyle(firstBt).fontSize) || 16;
    const lhNew = String((lh + lead / lines) / fs);
    for (const el of kids) if (el.classList.contains('bt')) el.style.lineHeight = lhNew;
  }
  // La última línea va al pie: el margen inferior del último bloque ya no
  // tiene nada que separar (y, si se quedara, la caja necesitaría barra)
  kids[kids.length - 1].style.marginBottom = '0px';
  if (extra > 0) {
    for (const { k, g } of gaps) {
      kids[k - 1].style.marginBottom = '0px';
      kids[k].style.marginTop = `${g + extra}px`;
    }
  }

  // Comprobación: nunca desbordar. Si algo se pasa —el redondeo, o una
  // capitular de tres líneas en un párrafo de dos al pie—, se deshace.
  if (bottom(kids[kids.length - 1]) > height || box.scrollHeight > height + 0.5) {
    reset(box);
    return null;
  }
  box.dataset.vj = `${(lead / (lines * lh || 1) * 100).toFixed(1)}%+${extra.toFixed(1)}px`;
  return { free, lead, extra };
}

/** Cuadra la caja `ref` cuando la página está marcada `justify` */
export function useVerticalJustify(ref, on, data) {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return undefined;
    if (!on) { reset(box); return undefined; }
    let alive = true;
    const run = () => { if (alive) justifyBox(box); };
    run();
    // Cuando terminan de cargar las fuentes cambian las medidas
    document.fonts?.ready?.then(run);
    return () => { alive = false; };
  }, [ref, on, data]);
}

// Para auditar desde la consola: window.__justify(caja)
if (typeof window !== 'undefined') window.__justify = justifyBox;
