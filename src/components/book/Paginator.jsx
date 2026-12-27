import { useLayoutEffect, useRef, useState, useCallback } from 'react';
import BlockRenderer from './blocks/BlockRenderer';
import { measureLines, splitAtVisible, sliceElement } from './splitText';

/**
 * Paginator — reparte el contenido en páginas midiendo lo que cabe.
 *
 * Renderiza todos los bloques en una caja oculta con las mismas medidas
 * y tipografía que una página real y los agrupa en páginas que nunca
 * desbordan.
 *
 * El texto tiene continuidad: un párrafo que no cabe entero NO se baja
 * a la página siguiente, se parte por la última línea que cabe y sigue
 * arriba de la página siguiente. Así cada página queda llena hasta el
 * borde de la caja, como en un libro impreso. El corte respeta un
 * mínimo de líneas a cada lado (ni huérfanas ni viudas) y nunca cae
 * dentro de una llamada de nota ni de un término de glosario.
 *
 * Reparte por SECCIONES: cada carta es una, y también la galería y el
 * glosario, que llegan como una entrada o una imagen por bloque. Todo
 * el libro se pagina así con la misma regla, midiendo.
 *
 * Cada sección se completa a un número par de páginas, de modo que
 * siempre empieza en página izquierda y la paridad del folio se
 * mantiene en todo el libro.
 *
 * Se recalcula cuando cambia el tamaño de letra o el de la ventana.
 *
 * La medida de la caja NO se toma de una página en pantalla: en la
 * portada no hay ninguna, y medir la propia caja oculta sería morderse
 * la cola. Se monta una página patrón, con la misma estructura y las
 * mismas reglas de estilo que cualquier otra, y de ella se leen el
 * ancho y el alto útiles. Así las medidas siguen viviendo en el CSS y
 * no hay que repetirlas en el código.
 *
 * Props:
 *   sections  [{ blocks, … }] — cartas, galería, glosario…
 *             Cada página devuelta lleva `section`: el índice de la
 *             sección a la que pertenece.
 *   codexWidth  ancho del libro abierto (doble página), en px
 *   codexHeight alto del libro, en px
 *   layout    'spread' (doble página) | 'single' (una página por vista).
 *             Cambia la página patrón —media vista o vista entera— y si
 *             las secciones se completan a un número par de páginas.
 *   signal    valor que, al cambiar, fuerza una nueva medición
 *   onPages   callback con las páginas calculadas
 *
 * ── Regla de oro: el texto llena la caja ──────────────────────────
 * El texto corrido llena siempre todo lo que puede de la caja de texto,
 * respetando los márgenes, las separaciones entre bloques y las notas
 * integradas (que van donde las pone el texto). Nada que ocupe su
 * propia página —una nota completa, una imagen o un carrusel a doble
 * página— corta el texto: queda en espera («flota») y se coloca cuando
 * la página en curso se ha llenado, justo después de ella (o en la
 * siguiente doble página libre, si es a doble página). El texto sigue
 * después sin huecos. Una página solo queda corta al final de una
 * sección, o cuando lo siguiente no cabe y no se puede partir (un
 * bloque indivisible, un párrafo de una sola línea, un encabezado que
 * no puede quedarse solo al pie, o un corte que dejaría menos de dos
 * líneas a un lado). Esas pocas líneas sobrantes se reparten al pintar
 * la página, en el interlineado y entre bloques, para que la última
 * línea caiga en el pie de la caja (ver verticalJustify.js).
 *
 * Cada página lleva `anchor`: [bloque, carácter] del contenido con que
 * empieza (el índice del bloque en la lista plana de todo el libro y,
 * si es un párrafo partido, el carácter visible en que arranca el
 * trozo). Las anclas no cambian al repaginar, así que sirven para
 * reencontrar un punto del libro —la página que se está leyendo, la
 * cinta del marcador— aunque cambien el tamaño de letra o la ventana.
 */

/** Bloques cuyo texto puede repartirse entre páginas */
const SPLITTABLE = new Set(['paragraph']);

/** Bloques que no deben quedarse solos al pie de una página */
const HEADING = new Set(['chapter-header', 'section-title', 'chapter-title',
                         'section-head']);

/** Mínimo de líneas de un párrafo a cada lado de un corte */
const MIN_LINES = 2;

/**
 * Holgura, en px, que se deja sin usar al pie de la caja (2: con 4 se
 * perdían líneas que sí cabían; el desbordamiento se audita).
 * El navegador redondea las alturas a fracciones de píxel y, sin este
 * margen, una página puede acabar un par de píxeles por debajo del
 * borde y sacar una barra de desplazamiento donde no hace falta.
 */
const SAFETY = 2;

/** Alto mínimo, en px, para empezar el texto de una nota completa en la
 *  misma página que su cabecera (unas tres líneas) */
const NOTE_MIN_TEXT = 72;

/** Ancho de caja por debajo del cual una nota completa va a una sola
 *  columna: dos columnas más estrechas se leen mal */
const NOTE_TWO_COL_MIN_W = 420;

/** Alto de caja, en px, a partir del cual la galería pone dos imágenes
 *  por página (por debajo, una) */
const GALLERY_TWO_MIN_H = 420;
/** Bloques que ocupan una doble página entera (o una página, en página
 *  única) y no se reparten con el texto */
const SPREAD_ART = new Set(['spread-image', 'spread-carousel']);

/** Fracción de la caja que pueden ocupar, juntos, los pies de foto de
 *  una página de galería (y su título); si se pasan, una imagen por página */
const GALLERY_MAX_CAPTIONS = 0.45;

/** Líneas que, como mucho, lleva una nota completa a una sola columna
 *  (a todo el ancho de la caja). Con más texto, dos columnas. */
const NOTE_ONE_COL_LINES = 8;

/** Alto mínimo de la imagen de una nota completa antes de aceptar que la
 *  nota no cabe en una página: el mayor de estos dos (ver composeFullNote).
 *  En escritorio y tableta todas las notas caben muy por encima; en el
 *  móvil evita imágenes diminutas por meter la nota en una sola página. */
const NOTE_MIN_IMG = 110;
const NOTE_MIN_IMG_FR = 0.28;

/** Caracteres mínimos del trozo de un párrafo de nota que pasa a la
 *  página siguiente (un par de líneas a dos columnas) */
const NOTE_MIN_TAIL = 90;

export default function Paginator({ sections, codexWidth, codexHeight, layout = 'spread', signal, onPages }) {
  const ref   = useRef(null);
  const ruler = useRef(null);
  const [done, setDone] = useState(false);
  const [box,  setBox]  = useState({ w: 0, h: 0 });
  const { w: boxWidth, h: boxHeight } = box;

  // Lista plana de todos los bloques, con su sección de origen
  const flat = [];
  sections.forEach((S, li) => {
    S.blocks.forEach((b, bi) => flat.push({ block: b, li, bi }));
  });

  const measure = useCallback(() => {
    const host = ref.current;
    if (!host || !boxHeight) return;

    const els = Array.from(host.children);

    // ── Medición ─────────────────────────────────────────────────────
    // Se miden POSICIONES, no alturas sumadas: los márgenes de dos
    // bloques seguidos se colapsan en uno (vale el mayor), de modo que
    // sumar alto + márgenes de cada bloque por separado abultaría la
    // cuenta y dejaría las páginas a medio llenar. La distancia real
    // entre dos bloques es la que hay entre ellos en la caja oculta.
    const metrics = els.map((el, i) => {
      const cs = getComputedStyle(el);
      const type = flat[i].block.type;
      return {
        top:    el.offsetTop,
        ink:    el.offsetHeight,
        marginTop: parseFloat(cs.marginTop) || 0,
        lh:     parseFloat(cs.lineHeight) || 0,
        // Solo los bloques de texto corrido se miden línea a línea
        text:   SPLITTABLE.has(type) && flat[i].block.text ? measureLines(el) : null,
        // Galería: lo que ocupan el pie y el texto, sin la imagen
        capH:   type === 'gallery-item'
          ? el.offsetHeight - (el.querySelector('.gallery-img-wrap')?.offsetHeight || 0) : 0,
      };
    });

    /** Separación real entre el bloque `prev` y el bloque `i` */
    const gapBefore = (i, prev) => (prev < 0
      ? metrics[i].marginTop
      : Math.max(0, metrics[i].top - (metrics[prev].top + metrics[prev].ink)));

    // ── Reparto ──────────────────────────────────────────────────────
    const pages = [];
    let cur  = null;
    let used = 0;      // alto ocupado de la caja
    let prev = -1;     // índice del bloque anterior EN ESTA página

    // ── Imágenes a doble página ──
    // Se anclan en un punto del texto pero no lo cortan: quedan en espera
    // y se colocan en la siguiente doble página libre (la próxima página
    // izquierda). El texto sigue llenando la página en curso y continúa
    // después de la imagen. En página única ocupan la página siguiente.
    const pending = [];
    const secCount = (li) => {
      let n = 0;
      for (let k = pages.length - 1; k >= 0 && pages[k].section === li; k--) n++;
      return n;
    };
    const placeSpreads = (li) => {
      while (pending.length) {
        const { block: sb, i: si } = pending.shift();
        const parts = layout === 'spread' ? ['left', 'right'] : ['whole'];
        for (const part of parts) {
          pages.push({ section: li, blocks: [{ ...sb, part, artKey: `art-${si}` }],
                       tone: 'image', anchor: [si, 0], float: true });
        }
      }
    };

    // ── Notas completas ──
    // Ocupan su propia página, pero tampoco cortan el texto: quedan en
    // espera y se colocan en cuanto se llena la página en curso, justo
    // detrás de ella (la página donde está su llamada, o la siguiente).
    const notesWaiting = [];
    const placeNotes = (li) => {
      while (notesWaiting.length) {
        const { block: nb, i: ni } = notesWaiting.shift();
        composeFullNote(els[ni], nb, boxHeight - SAFETY).forEach((part, k) => {
          pages.push({ section: li, blocks: [part], tone: 'note', anchor: [ni, k], float: true });
        });
      }
    };

    const open = (li, tone) => {
      const here = pages.length && pages[pages.length - 1].section === li;
      // ¿Hay una nota completa esperando? Va antes de la página nueva
      if (notesWaiting.length && here) placeNotes(li);
      // ¿Toca colocar una imagen a doble página antes de esta página?
      if (pending.length && here
          && (layout !== 'spread' || secCount(li) % 2 === 0)) placeSpreads(li);
      cur = { section: li, blocks: [], tone };
      pages.push(cur);
      used = 0;
      prev = -1;
      return cur;
    };

    /** Al acabar una sección, lo que siga en espera va al final: primero
     *  las notas completas y después las imágenes a doble página (con
     *  una página en blanco antes si hace falta) */
    const flushFloats = (li) => {
      if (notesWaiting.length) placeNotes(li);
      if (!pending.length) return;
      if (layout === 'spread' && secCount(li) % 2 === 1)
        pages.push({ section: li, blocks: [], blank: true, float: true });
      placeSpreads(li);
    };
    const avail = () => boxHeight - SAFETY - used;
    const scratch = [];   // copias de párrafos creadas para medir trozos

    flat.forEach((item, i) => {
      const { block } = item;
      const m = metrics[i];

      // Cambio de sección: lo que espera de la anterior, al final de ella
      if ((pending.length || notesWaiting.length) && flat[i - 1] && flat[i - 1].li !== item.li)
        flushFloats(flat[i - 1].li);

      // Imagen o carrusel a doble página: en espera hasta la próxima
      // doble página
      if (SPREAD_ART.has(block.type)) {
        pending.push({ block, i });
        return;
      }

      // La nota completa ocupa su propia página (si no cabe en una, sigue
      // en la siguiente, también con el tinte de nota), pero no corta el
      // texto: espera a que se llene la página en curso. Ver placeNotes.
      if (block.type === 'full-note') {
        notesWaiting.push({ block, i });
        return;
      }

      if (!cur || cur.section !== item.li) open(item.li);

      // ── Galería ──
      // Las imágenes no se reparten midiendo: van dos por página (una en
      // pantallas bajas) y cada carta empieza página, porque la carta se
      // indica en la cabecera. En la página, las imágenes se reparten el
      // alto de la caja (ver CSS de .pg--gallery). Solo se mide el pie de
      // foto: si dos pies largos dejarían poco sitio a las imágenes, cada
      // imagen va sola.
      if (block.type === 'gallery-item') {
        const per = boxHeight >= GALLERY_TWO_MIN_H ? 2 : 1;
        const here = cur.blocks.filter((b) => b.type === 'gallery-item');
        const capsHere = cur.blocks.reduce((a, b) => a + (b.capH || 0), 0) + (cur.headH || 0);
        const full = here.length >= per
          || (here.length && here[0].origin !== block.origin)
          || (here.length && capsHere + m.capH > boxHeight * GALLERY_MAX_CAPTIONS);
        if (full) open(item.li);
        if (!cur.anchor) cur.anchor = [i, 0];
        cur.group = block.origin;
        cur.blocks.push({ ...block, capH: m.capH });
        prev = i;
        return;
      }
      if (block.type === 'section-head' && flat[i + 1]?.block.type === 'gallery-item') {
        if (!cur.anchor) cur.anchor = [i, 0];
        cur.blocks.push(block);
        cur.headH = gapBefore(i, -1) + m.ink;
        prev = i;
        return;
      }

      // Un encabezado no se queda solo al pie: necesita sitio para sí
      // mismo y para el principio de lo que viene detrás — dos líneas
      // si es texto partible, el bloque entero si es indivisible (una
      // imagen de la galería, una entrada del glosario…)
      if (HEADING.has(block.type) && prev >= 0) {
        const n = metrics[i + 1];
        const follow = !n || flat[i + 1].li !== item.li ? 0
          : gapBefore(i + 1, i) + (n.text ? MIN_LINES * n.text.unit : n.ink);
        if (avail() < gapBefore(i, prev) + m.ink + follow) open(item.li);
      }

      // ── Bloque indivisible ──
      if (!m.text) {
        const lead = gapBefore(i, prev);
        if (lead + m.ink > avail() && prev >= 0) open(item.li);
        if (!cur.anchor) cur.anchor = [i, 0];
        cur.blocks.push(block);
        used += gapBefore(i, prev) + m.ink;
        cur.used = used;
        prev = i;
        return;
      }

      // ── Bloque de texto: repartir por líneas ──
      // Se trabaja sobre el párrafo ya compuesto en la caja oculta. En
      // cada página se elige el corte con su retícula de líneas y después
      // se MIDEN los dos trozos de verdad, recortando una copia del
      // párrafo: la cabeza, para saber cuánto ocupa exactamente, y la
      // cola, porque al empezar en otra línea puede recomponerse algo
      // distinto y es la que se seguirá repartiendo.
      let node = els[i];         // el párrafo, o lo que falta de él
      let t = m.text;            // su medición por líneas
      let source = block.text;   // fuente de lo que falta colocar
      let consumed = 0;          // caracteres visibles ya colocados
      let first = true;
      let guard = 0;             // tope de seguridad

      while (guard++ < 200) {
        // Lo que se interpone antes del trozo: la separación real con el
        // bloque anterior, o nada si abre página viniendo de la anterior
        const lead = first ? gapBefore(i, prev) : 0;

        const place = (text, last, h) => {
          if (!cur.anchor) cur.anchor = [i, consumed];
          cur.blocks.push(chunk(block, text, first, last));
          used += lead + h;
          cur.used = used;
          prev = i;
        };

        // ¿Cabe lo que queda, entero?
        const whole = node.offsetHeight;
        if (lead + whole <= avail()) { place(source, true, whole); break; }

        // Una sola línea, o líneas que no se han podido localizar: no se
        // parte. Baja a la página siguiente, salvo que ya abra página.
        if (!t) {
          if (prev >= 0) { open(item.li); continue; }
          place(source, true, whole);
          break;
        }

        // Última línea que entra en el hueco disponible
        const total = t.count;
        let end = -1;
        for (let L = 0; L < total; L++) {
          if (lead + (L + 1) * t.unit <= avail()) end = L; else break;
        }

        // Ni huérfanas ni viudas. Primero se intenta adelantar el corte
        // para que queden al menos dos líneas en la página siguiente:
        // mover el párrafo entero dejaría un hueco en esta, y la
        // continuidad del texto manda.
        if (total - 1 - end < MIN_LINES) end = total - 1 - MIN_LINES;

        // Si así no quedan dos líneas aquí, entonces sí baja entero
        if (end + 1 < MIN_LINES) {
          if (prev >= 0) { open(item.li); continue; }
          // En página vacía nunca se baja nada: el párrafo es más alto
          // que la caja y se corta por donde se pueda
          end = Math.min(MIN_LINES - 1, total - 2);
        }

        const cut = splitAtVisible(source, t.starts[end + 1]);
        if (!cut) { place(source, true, whole); break; }

        // Medir los dos trozos de verdad
        const headEl = sliceElement(node, 0, cut.headLen, host);
        headEl.classList.add('bt--runs-on');
        const headH = headEl.offsetHeight;
        const tailEl = sliceElement(node, cut.at, Infinity, host);
        tailEl.classList.remove('dc');
        tailEl.classList.add('bt--cont');
        scratch.push(headEl, tailEl);

        place(cut.head, false, headH);

        consumed += cut.at;            // la cola empieza aquí
        source = cut.tail;
        node = tailEl;
        t = measureLines(tailEl);
        first = false;
        open(item.li);
      }
    });

    if ((pending.length || notesWaiting.length) && flat.length) flushFloats(flat[flat.length - 1].li);

    // ── Anclas de las páginas flotantes ──
    // Una nota completa o una imagen a doble página se coloca DESPUÉS de
    // la página que contiene su llamada, pero su bloque está antes en la
    // lista plana que el final de esa página. Para que las anclas sigan
    // creciendo página a página (y al repaginar se vuelva a la página
    // correcta), las páginas flotantes toman un ancla justo anterior a la
    // de la página de texto que las sigue.
    for (let k = 0; k < pages.length; k++) {
      if (!pages[k].float) continue;
      let j = k;
      while (j < pages.length && pages[j].float) j++;
      const next = pages[j]?.anchor;
      const prevA = pages[k - 1]?.anchor || [0, 0];
      const run = j - k;
      for (let q = k; q < j; q++) {
        pages[q].anchor = next
          ? [next[0], next[1] - (run - (q - k)) / (run + 1)]
          : [prevA[0], prevA[1] + (q - k + 1) / (run + 1)];
      }
      k = j - 1;
    }

    // ── Páginas que se cuadran al pie ──
    // Las de texto corrido que no acaban su carta: si les sobran unas
    // líneas al pie, al pintarlas se reparte ese sobrante en el
    // interlineado y entre bloques (ver verticalJustify.js).
    for (let k = 0; k < pages.length; k++) {
      const pg = pages[k];
      if (pg.float || pg.blank || pg.tone) continue;
      if (!pg.blocks.some((b) => b.type === 'paragraph')) continue;
      let j = k + 1;
      while (j < pages.length && (pages[j].float || pages[j].blank)) j++;
      if (pages[j] && pages[j].section === pg.section) pg.justify = true;
    }

    // Retirar las copias de medición
    scratch.forEach((el) => el.remove());

    // Entregar el reparto (y, en desarrollo, dejarlo a mano para poder
    // auditar por qué una página ha quedado como ha quedado)
    const finish = (list) => {
      if (import.meta.env.DEV) {
        window.__pagination = {
          boxHeight,
          layout,
          pages: list.map((p, k) => ({
            folio: k + 2, letter: p.section, tone: p.tone, blank: p.blank,
            used: p.used, anchor: p.anchor,
            blocks: p.blocks.map((b) => b.type),
          })),
          blocks: flat.map((f, i) => ({
            i, letter: f.li, type: f.block.type,
            ink: Math.round(metrics[i].ink),
            gap: Math.round(gapBefore(i, i - 1)),
            lines: metrics[i].text ? metrics[i].text.count : null,
            unit:  metrics[i].text ? Math.round(metrics[i].text.unit * 10) / 10 : null,
            lh:    Math.round(metrics[i].lh * 10) / 10,
            splittable: SPLITTABLE.has(f.block.type) && Boolean(f.block.text),
          })),
        };
      }
      onPages(list);
      setDone(true);
    };

    // En página única no hay izquierda ni derecha: no se rellena nada
    if (layout !== 'spread') {
      finish(pages);
      return;
    }

    // ── Cada sección, a un número par de páginas ─────────────────────
    // Así toda sección empieza siempre en página izquierda y el folio
    // conserva su paridad: pares a la izquierda, impares a la derecha.
    const even = [];
    let count = 0;
    for (let i = 0; i < pages.length; i++) {
      even.push(pages[i]);
      count++;
      const lastOfSection = !pages[i + 1] || pages[i + 1].section !== pages[i].section;
      if (lastOfSection) {
        if (count % 2 === 1)
          even.push({ section: pages[i].section, blocks: [], blank: true, anchor: pages[i].anchor });
        count = 0;
      }
    }

    finish(even);
  }, [flat.length, boxHeight, boxWidth, layout, onPages]);

  /** Lee de la página patrón el ancho y el alto útiles de la caja */
  const readRuler = useCallback(() => {
    // Medida EXACTA, con decimales: clientWidth y clientHeight redondean a
    // píxeles enteros, y medio píxel de más en la caja de medición basta
    // para que una línea quepa allí y no en la página real. Una sonda
    // posicionada en absoluto ocupa justo el hueco útil de la caja (sin
    // el carril de la barra) y da su tamaño con decimales.
    const probe = ruler.current?.querySelector('.pg-ruler-probe');
    if (!probe) return;
    const r = probe.getBoundingClientRect();
    const w = r.width;
    const h = r.height;
    if (!w || !h) return;
    // La caja útil queda a disposición del CSS (--box-w, --box-h): así
    // una imagen puede limitarse al alto de la página sin repetir sus
    // medidas en el código.
    const root = document.documentElement.style;
    root.setProperty('--box-w', `${w}px`);
    root.setProperty('--box-h', `${h}px`);
    // Distancia entre la caja de una página izquierda y la de la derecha:
    // lo que la imagen a doble página «pierde» en el lomo para seguir
    // continua de una caja a otra
    const pgW = ruler.current?.querySelector('.pg')?.getBoundingClientRect().width || 0;
    root.setProperty('--spread-gap', `${Math.max(0, pgW - w)}px`);
    setBox((b) => (Math.abs(b.w - w) > 0.01 || Math.abs(b.h - h) > 0.01 ? { w, h } : b));
  }, []);

  useLayoutEffect(() => {
    setDone(false);
    // dos cuadros para que las fuentes web ya estén aplicadas
    const id = requestAnimationFrame(() => requestAnimationFrame(() => {
      readRuler();          // primero la medida de la página…
      measure();            // …y con ella, el reparto
    }));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signal, codexWidth, codexHeight, layout, boxHeight, boxWidth, sections]);

  if (done) return null;

  return (
    <div className="pg-measure-host" aria-hidden="true">
      {/* Página patrón: misma estructura y mismas reglas que una página
          de verdad. De aquí salen las medidas útiles de la caja. */}
      <div
        ref={ruler}
        className="pg-ruler"
        style={{ width: `${codexWidth || 1080}px`, height: `${codexHeight || 870}px` }}
      >
        <div className={`pg ${layout === 'spread' ? 'pg-l' : 'pg-solo'}`}>
          <div className="pg-band pg-band--head" />
          <div className="pg-box"><div className="pg-ruler-probe" /></div>
          <div className="pg-band pg-band--foot" />
        </div>
      </div>

      {/* Los bloques, al ancho útil de esa caja */}
      <div
        ref={ref}
        className="pg-box pg-measure"
        style={{ width: boxWidth ? `${boxWidth}px` : '100%' }}
      >
        {boxWidth > 0 && flat.map((item, i) => (
          SPREAD_ART.has(item.block.type)
            ? <div key={i} />                 // no se mide: tiene su propia doble página
            : <BlockRenderer key={i} block={item.block} />
        ))}
      </div>
    </div>
  );
}

/**
 * Compone una nota completa: cuántas columnas y qué alto de imagen.
 *
 * La norma es que la nota quepa en UNA página, con la imagen lo más
 * grande posible:
 *
 *   · la imagen nunca se deforma ni pasa de su resolución: como mucho
 *     un píxel de imagen por píxel de pantalla, y nunca más ancha que
 *     la caja;
 *   · una columna si hay poco texto —dos columnas a medio llenar no
 *     tienen sentido— y dos si el texto es largo, porque a todo el
 *     ancho la línea sería demasiado larga; en cajas estrechas (móvil en
 *     vertical), siempre una;
 *   · el texto se mide de verdad en una y en dos columnas, y la imagen
 *     toma todo el alto que el texto deja libre.
 *
 * Solo si ni con la imagen reducida a su mínimo cabe el texto (pasa en
 * pantallas pequeñas), la nota continúa en la página siguiente, con el
 * texto seguido de una columna a la otra (splitFullNote).
 *
 * Devuelve las páginas de la nota: bloques full-note con `cols` (1 o 2)
 * y, en la primera, `imgH` (alto de la imagen en px).
 */
function composeFullNote(el, block, boxHeight) {
  const cols = el?.querySelector('.fnp-cols');
  if (!cols) return [block];
  const img = el.querySelector('.fnp-fig img');
  const boxW = cols.clientWidth || el.clientWidth;

  // Alto máximo de la imagen: el de su resolución, o el que da su
  // proporción al ancho de la caja, el menor de los dos
  let maxImg = 0;
  if (img) {
    const nw = +img.getAttribute('width') || img.naturalWidth || 0;
    const nh = +img.getAttribute('height') || img.naturalHeight || 0;
    maxImg = nw && nh ? Math.min(nh, (boxW * nh) / nw) : img.getBoundingClientRect().height;
  }

  // Alto del texto en una y en dos columnas, y de todo lo demás
  const textH = (c) => {
    cols.style.columnCount = String(c);
    const h = cols.getBoundingClientRect().height;
    cols.style.columnCount = '';
    return h;
  };
  const h1 = textH(1);
  const h2 = textH(2);
  const imgNow = img ? img.getBoundingClientRect().height : 0;
  const head = el.getBoundingClientRect().height - imgNow - cols.getBoundingClientRect().height;
  const room = (h) => boxHeight - head - h;          // alto libre para la imagen

  // Una columna si hay poco texto: a ancho completo no pasa de
  // NOTE_ONE_COL_LINES líneas. Con más, dos columnas, como el impreso:
  // a todo el ancho de la caja, la línea de nota se haría demasiado larga
  // para leerla bien. En cajas estrechas, siempre una.
  const p0 = cols.querySelector('.fnp-text');
  const lh = p0 ? parseFloat(getComputedStyle(p0).lineHeight) || 20 : 20;
  let n;
  if (boxW < NOTE_TWO_COL_MIN_W) n = 1;
  else n = h1 / lh <= NOTE_ONE_COL_LINES + 0.5 ? 1 : 2;
  // …salvo que en dos columnas no quepa y en una sí
  const floor = Math.min(maxImg, Math.max(NOTE_MIN_IMG, boxHeight * NOTE_MIN_IMG_FR));
  if (n === 2 && img && Math.min(maxImg, room(h2)) < floor && Math.min(maxImg, room(h1)) >= floor) n = 1;

  const tH = n === 1 ? h1 : h2;
  const minImg = img ? Math.min(maxImg, Math.max(NOTE_MIN_IMG, boxHeight * NOTE_MIN_IMG_FR)) : 0;
  const fitImg = img ? Math.min(maxImg, room(tH)) : 0;

  // Cabe en una página
  if (img ? fitImg >= minImg : room(tH) >= 0) {
    return [{ ...block, cols: n, imgH: img ? Math.floor(fitImg) : undefined }];
  }

  // No cabe ni con la imagen al mínimo: la imagen se queda en un alto
  // razonable y el texto sigue en la página siguiente
  const imgH = img ? Math.floor(Math.min(maxImg, Math.max(minImg, boxHeight * 0.38))) : undefined;
  const saved = img ? { h: img.style.height, mh: img.style.maxHeight, w: img.style.width } : null;
  if (img) Object.assign(img.style, { height: `${imgH}px`, maxHeight: 'none', width: 'auto' });
  cols.style.columnCount = String(n);
  const parts = splitFullNote(el, block, boxHeight)
    .map((part, k) => ({ ...part, cols: n, imgH: k === 0 ? imgH : undefined }));
  cols.style.columnCount = '';
  if (img) Object.assign(img.style, { height: saved.h, maxHeight: saved.mh, width: saved.w });
  return parts;
}

/**
 * Reparte una nota completa en tantas páginas como necesite.
 *
 * El texto puede ir en columnas, así que no se mide por alturas: se le
 * da a la caja de columnas el alto de la página y se pregunta al
 * navegador si el texto le cabe en el número de columnas fijado (lo
 * fija composeFullNote). Si se desborda a una columna más, es que no
 * cabe. Con eso se busca cuánto texto entra en cada página.
 *
 * La primera página lleva la etiqueta, la ilustración y el título; las
 * siguientes solo la etiqueta, marcada como continuación.
 */
function splitFullNote(el, block, boxHeight) {
  const cols = el?.querySelector('.fnp-cols');
  const paras = (block.blocks || []).filter((b) => b.type === 'note-paragraph');
  const rest  = (block.blocks || []).filter((b) => b.type !== 'note-paragraph');

  if (!cols || !paras.length || el.offsetHeight <= boxHeight) return [block];

  const kids = Array.from(cols.children);
  if (kids.length !== paras.length) return [block];

  // Alto de la cabecera (etiqueta + imagen + título): desde el principio
  // de la nota, no desde el de la caja de medición, donde la nota está
  // en algún punto de una larga columna con todo el libro
  const headOf = () => cols.getBoundingClientRect().top - el.getBoundingClientRect().top;
  const headFirst = headOf();

  // Cabecera de las páginas de continuación: sin imagen y con el título
  // en pequeño. Se mide poniendo la nota en ese estado un momento.
  const figs = Array.from(el.querySelectorAll('.fnp-fig'));
  const tag  = el.querySelector('.fnp-tag');
  const tagText = tag?.textContent;
  el.classList.add('fnp--cont');
  figs.forEach((f) => { f.style.display = 'none'; });
  if (tag) tag.textContent = 'Nota · continúa';
  const headCont = headOf();
  el.classList.remove('fnp--cont');
  figs.forEach((f) => { f.style.display = ''; });
  if (tag) tag.textContent = tagText;
  const saved = { height: cols.style.height, width: cols.style.width };
  const clones = [];                                // trozos creados para medir

  /** ¿Caben los párrafos [from, to) en las columnas, con `h` px de alto? */
  const fits = (from, to, h, extra) => {
    kids.forEach((k, j) => { k.style.display = (j >= from && j < to) ? '' : 'none'; });
    if (extra) extra.style.display = '';
    cols.style.height = `${Math.max(60, h)}px`;
    return cols.scrollWidth <= cols.clientWidth + 1;
  };

  /**
   * Del párrafo `j` se busca la mayor parte que cabe, junto a los
   * párrafos [from, j) que ya van en la página, cortando en un espacio.
   * Si lo parte, el párrafo j pasa a ser la cabeza y la cola va detrás.
   * `minChars` evita cabezas de dos palabras al rellenar un hueco.
   */
  const splitPara = (j, h, from, minChars = 0) => {
    const node = kids[j];
    const text = paras[j].text || '';
    const len  = node.textContent.length;
    // la cola deja al menos un par de líneas: nada de una página entera
    // para un resto de cuatro palabras
    let lo = 1, hi = len - NOTE_MIN_TAIL, best = null;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const cut = splitAtVisible(text, mid);
      if (!cut) { hi = mid - 1; continue; }
      const head = sliceElement(node, 0, cut.headLen, cols);
      node.style.display = 'none';
      const ok = fits(from, j, h, head);
      head.remove();
      if (ok) { best = cut; lo = mid + 1; } else hi = mid - 1;
    }
    if (!best || best.headLen < minChars) return false;
    const headEl = sliceElement(node, 0, best.headLen, cols);
    const tailEl = sliceElement(node, best.at, Infinity, cols);
    cols.insertBefore(headEl, node);
    cols.insertBefore(tailEl, node);
    node.style.display = 'none';                   // el original queda fuera
    clones.push(headEl, tailEl);
    kids.splice(j, 1, headEl, tailEl);
    paras.splice(j, 1, { ...paras[j], text: best.head }, { ...paras[j], text: best.tail });
    return true;
  };

  const parts = [];
  let from = 0;
  let guard = 0;

  // En pantallas muy bajas la cabecera de la nota (etiqueta, imagen, pie
  // y título) casi llena la página: si no deja sitio para unas líneas,
  // la primera página lleva solo la cabecera y el texto empieza después.
  if (boxHeight - headFirst < NOTE_MIN_TEXT) {
    parts.push({ ...block, blocks: rest, cont: false, runsOn: true });
  }

  while (from < paras.length && guard++ < 200) {
    const avail = boxHeight - (parts.length === 0 ? headFirst : headCont);

    // Si ni el primer párrafo cabe solo, se parte por donde quepa
    if (!fits(from, from + 1, avail)) splitPara(from, avail, from);

    // cuántos párrafos entran a partir de `from`
    let to = from + 1;
    while (to < paras.length && fits(from, to + 1, avail)) to++;

    // Si queda hueco, el párrafo siguiente aporta lo que quepa de él
    if (to < paras.length && splitPara(to, avail, from, 80) && fits(from, to + 1, avail)) to++;

    parts.push({
      ...block,
      blocks: parts.length === 0 ? [...rest, ...paras.slice(from, to)]
                                 : paras.slice(from, to),
      cont: parts.length > 0,
      runsOn: to < paras.length,
    });
    from = to;
  }

  // dejar la caja de medición como estaba
  clones.forEach((c) => c.remove());
  Array.from(cols.children).forEach((k) => { k.style.display = ''; });
  cols.style.height = saved.height;
  cols.style.width  = saved.width;

  return parts.length ? parts : [block];
}

/**
 * Un trozo de un párrafo repartido entre páginas.
 *   first  es el principio del párrafo → conserva la capitular
 *   last   es el final del párrafo     → conserva el margen inferior
 */
function chunk(block, text, first, last) {
  if (first && last) return { ...block, text };
  return {
    ...block,
    text,
    dropCap: first ? block.dropCap : false,
    cont: !first,      // viene de la página anterior
    runsOn: !last,     // sigue en la página siguiente
  };
}
