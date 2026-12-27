import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { imgDims } from '../imageSizes';
import { useReaderPrefsContext } from '../../../context/ReaderPrefs';

/**
 * SpreadArt — imágenes a doble página: una imagen fija o un carrusel
 *
 * Bloques:
 *   { type: 'spread-image', src, caption?, alt?, fit? }
 *   { type: 'spread-carousel', id?, interval?, fit?,
 *     items: [{ src, caption?, alt? }, …] }
 *
 * El paginador las coloca en la siguiente doble página libre tras su
 * punto de anclaje (no cortan el texto: el texto sigue después). Se
 * dibujan de dos maneras:
 *
 *   · Doble página (`SpreadArtOverlay`, desde Spread.jsx): un solo lienzo
 *     que va del borde izquierdo de la caja de texto de la página par al
 *     borde derecho de la caja de la impar, por encima del lomo, de modo
 *     que la imagen se ve entera y sin interrupción. El lomo se oculta
 *     mientras está a la vista. Las flechas del carrusel van en los
 *     márgenes exteriores; los puntos, en el pie, sobre el lomo.
 *   · Página única (`SpreadArt` con part 'whole', desde BlockRenderer):
 *     la imagen ocupa la caja de una página; las flechas, en sus bordes.
 *
 * Reglas visuales (iguales para imagen fija y carrusel): `fit` 'contain'
 * (por defecto) muestra la imagen entera, centrada, sin deformar y sin
 * ampliarla por encima de lo que cabe; el hueco que sobre es del color
 * de la página. 'cover' llena el lienzo recortando lo que sobre.
 *
 * Al pulsar la imagen se amplía a pantalla completa (en el carrusel, con
 * flechas para recorrer las fotos). Con el dedo, tocar el cuarto
 * exterior del libro sigue pasando página.
 *
 * Carrusel: pasa solo cada `interval` ms (3000 por defecto) si la opción
 * «Carrusel automático» está activada. En cuanto el lector pulsa una
 * flecha, el paso automático se detiene en esa doble página; al volver a
 * ella más tarde, arranca de nuevo (en la foto en que se quedó).
 */
const EDGE = 0.25;
const INTERVAL = 3000;

/** Foto en la que se quedó cada carrusel (mientras dure la sesión) */
const lastIndex = new Map();

const itemsOf = (block) => (block.type === 'spread-carousel'
  ? block.items || []
  : [{ src: block.src, caption: block.caption, alt: block.alt }]);

function useCarousel(key, n, interval) {
  const { carousel: auto, animations } = useReaderPrefsContext();
  const [index, setIndex] = useState(() => Math.min(lastIndex.get(key) || 0, Math.max(0, n - 1)));
  const [stopped, setStopped] = useState(false);
  const [held, setHeld] = useState(false);       // pantalla completa abierta

  useEffect(() => { lastIndex.set(key, index); }, [key, index]);

  // Mientras la imagen está ampliada, no pasa sola
  useEffect(() => {
    const on = (e) => setHeld(Boolean(e.detail?.open));
    window.addEventListener('linotipo:lightbox', on);
    return () => window.removeEventListener('linotipo:lightbox', on);
  }, []);

  useEffect(() => {
    if (n < 2 || !auto || stopped || held) return undefined;
    const t = setTimeout(() => setIndex((i) => (i + 1) % n), interval || INTERVAL);
    return () => clearTimeout(t);
  }, [index, n, auto, stopped, held, interval]);

  const step = (d) => {
    setStopped(true);
    setIndex((i) => (i + d + n) % n);
  };
  return { index, setIndex, step, animate: animations, playing: n > 1 && auto && !stopped && !held };
}

/** El lienzo: las fotos apiladas, la visible encima (fundido) */
function Stage({ items, index, fit, animate, onOpen }) {
  return (
    <div className={`art-stage${animate ? ' art-stage--fade' : ''}`} onClick={onOpen}>
      {items.map((it, k) => (
        <img
          key={it.src}
          src={it.src}
          {...imgDims(it.src)}
          alt={k === index ? (it.alt || it.caption || '') : ''}
          aria-hidden={k === index ? undefined : true}
          className={k === index ? 'is-on' : ''}
          style={{ objectFit: fit }}
          draggable={false}
        />
      ))}
    </div>
  );
}

function Arrow({ dir, onClick, style, margin }) {
  return (
    <button
      type="button"
      className={`art-nav art-nav--${dir < 0 ? 'p' : 'n'}${margin ? ' art-nav--margin' : ''}`}
      style={style}
      onClick={(e) => { e.stopPropagation(); onClick(dir); }}
      aria-label={dir < 0 ? 'Foto anterior' : 'Foto siguiente'}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points={dir < 0 ? '15 18 9 12 15 6' : '9 18 15 12 9 6'} />
      </svg>
    </button>
  );
}

function Dots({ n, index, onPick, style }) {
  return (
    <div className="art-dots" style={style} role="tablist" aria-label="Fotos del carrusel">
      {Array.from({ length: n }, (_, k) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={k === index}
          aria-label={`Foto ${k + 1} de ${n}`}
          className={k === index ? 'is-on' : ''}
          onClick={(e) => { e.stopPropagation(); onPick(k); }}
        />
      ))}
    </div>
  );
}

/** Pantalla completa, salvo si con el dedo se ha tocado el borde del libro */
function opener(items, index, onLightbox) {
  return (e) => {
    if (document.documentElement.dataset.pointer === 'coarse') {
      const codex = e.currentTarget.closest('.codex');
      if (codex) {
        const r = codex.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        if (x < EDGE || x > 1 - EDGE) return;       // lo recoge Book: pasa página
      }
    }
    e.stopPropagation();
    const it = items[index];
    onLightbox?.(it.src, it.caption, items.length > 1 ? { items, index } : undefined);
  };
}

function useArt(block) {
  const items = itemsOf(block);
  const key = block.id || block.artKey || items.map((i) => i.src).join('|');
  const car = useCarousel(key, items.length, block.interval);
  const multi = items.length > 1;
  const pick = (k) => { car.step(0); car.setIndex(k); };
  return { items, multi, pick, ...car };
}

/** Página única: la imagen ocupa la caja de texto */
export default function SpreadArt({ block, onLightbox }) {
  const { items, multi, index, step, pick, animate, playing } = useArt(block);
  const fit = block.fit || 'contain';
  return (
    <div className={`art art--whole${multi ? ' art--carousel' : ''}${playing ? ' is-playing' : ''}`}
         role="group" aria-roledescription={multi ? 'carrusel' : undefined}
         aria-label={multi ? 'Carrusel de imágenes' : (items[0]?.alt || items[0]?.caption || '')}>
      <Stage items={items} index={index} fit={fit} animate={animate}
             onOpen={opener(items, index, onLightbox)} />
      {multi && (
        <>
          <Arrow dir={-1} onClick={step} />
          <Arrow dir={1} onClick={step} />
          <Dots n={items.length} index={index} onPick={pick} />
        </>
      )}
    </div>
  );
}

/** Posición de `el` dentro de `root`, en píxeles de maqueta (sin escalas) */
function offsetIn(el, root) {
  let x = 0, y = 0, n = el;
  while (n && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/** Doble página: un lienzo por encima de las dos cajas y del lomo */
export function SpreadArtOverlay({ block, onLightbox }) {
  const ref = useRef(null);
  const [geo, setGeo] = useState(null);
  const { items, multi, index, step, pick, animate, playing } = useArt(block);
  const fit = block.fit || 'contain';

  useLayoutEffect(() => {
    const spread = ref.current?.parentElement;
    if (!spread) return undefined;
    const measure = () => {
      const lp = spread.querySelector('.pg-l');
      const lb = lp?.querySelector('.pg-box');
      const rb = spread.querySelector('.pg-r .pg-box');
      if (!lb || !rb) return;
      // La geometría se mide relativa al propio spread
      const sp = offsetIn(spread, spread.offsetParent);
      const P = offsetIn(lp, spread.offsetParent);
      const L = offsetIn(lb, spread.offsetParent);
      const R = offsetIn(rb, spread.offsetParent);
      setGeo({
        left:   L.x - sp.x,
        top:    L.y - sp.y,
        width:  R.x + R.w - L.x,
        height: L.h,
        margin: L.x - P.x,                        // margen exterior
        foot:   P.y + P.h - (L.y + L.h),          // del pie de caja al canto
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(spread);
    return () => ro.disconnect();
  }, []);

  // Las flechas van en el margen exterior, centradas, si en él cabe un
  // galón cómodo de pulsar; si el margen es muy estrecho, dentro del
  // lienzo, en su borde
  const BTN = 30;
  const inMargin = geo && geo.margin >= 22;
  const arrowX = inMargin ? -geo.margin / 2 : BTN / 2 + 6;

  return (
    <div ref={ref} className="art-overlay-anchor">
      {geo && (
        <div
          className={`art art--span${multi ? ' art--carousel' : ''}${playing ? ' is-playing' : ''}`}
          style={{ left: geo.left, top: geo.top, width: geo.width, height: geo.height,
                   '--m': `${Math.round(geo.margin)}px` }}
          role="group" aria-roledescription={multi ? 'carrusel' : undefined}
          aria-label={multi ? 'Carrusel de imágenes' : (items[0]?.alt || items[0]?.caption || '')}
        >
          <Stage items={items} index={index} fit={fit} animate={animate}
                 onOpen={opener(items, index, onLightbox)} />
          {multi && (
            <>
              <Arrow dir={-1} onClick={step} style={{ left: arrowX }} margin={inMargin} />
              <Arrow dir={1} onClick={step} style={{ right: arrowX }} margin={inMargin} />
              <Dots n={items.length} index={index} onPick={pick}
                    style={{ bottom: -Math.max(14, geo.foot / 2) }} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** ¿Esta vista es una doble página con imagen o carrusel? Devuelve el bloque */
export function artOf(view) {
  if (!view || view.single || view.solo) return null;
  const l = view.left?.blocks?.[0];
  const r = view.right?.blocks?.[0];
  return l && r && l.part === 'left' && r.part === 'right' && l.artKey === r.artKey ? l : null;
}
