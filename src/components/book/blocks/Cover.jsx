import { useLayoutEffect, useRef, useState } from 'react';
import { parseText } from './parseText';
import BlockRenderer from './BlockRenderer';
import { imgDims } from '../imageSizes';

/**
 * Cover — portada del libro (siempre la primera página, individual)
 *
 * Tres modos:
 *   · Portada ilustrada: una imagen que es la portada entera (artwork)
 *   · Campos rápidos: series, title, subtitle, author... (portada clásica)
 *   · blocks[]: cualquier bloque del sistema (imagen, lottie, texto…)
 *
 * La música del libro no se declara aquí: es del libro entero (ver
 * `soundtrack` en el index.js del libro y useSoundtrack).
 *
 * Uso simple (equivalente a la portada actual):
 * {
 *   type:   'cover',
 *   series: 'Noticias desde El Nilo',
 *   label:  'Carta',
 *   number: 'VI',
 *   dedication: 'A Louis Bouilhet',
 *   author: 'Gustave Flaubert',
 * }
 *
 * Portada ilustrada (la imagen lleva ya título, autor y sello):
 * {
 *   type:    'cover',
 *   artwork: '/images/portada.jpg',
 *   alt:     'Noticias desde El Nilo, de Gustave Flaubert…',
 *   start:   { x: 60, bottom: 3 },   // dónde va «Comenzar lectura», en %
 *   bleed:   { top: .06, right: .03, bottom: .01, left: .03 },
 * }
 *
 * `bleed` dice cuánto se puede recortar de cada borde de la ilustración
 * (fracción de su ancho o alto) para que llene la página: hay que dejar
 * a salvo el título, el autor y el sello. Ver ArtCover.
 *
 * Uso enriquecido:
 * {
 *   type:  'cover',
 *   background: '/images/portada-fondo.jpg',   // imagen de fondo opcional
 *   blocks: [
 *     { type: 'cover-ornament', symbol: '❧ ❧ ❧' },
 *     { type: 'cover-title', text: 'Noticias desde El Nilo' },
 *     { type: 'cover-number', text: 'VI' },
 *     { type: 'lottie', src: '/assets/animations/nilo.json', loop: true },
 *     { type: 'paragraph', text: 'A bordo de nuestra canga...' },
 *   ],
 * }
 */
export default function Cover({
  // campos rápidos (portada clásica)
  series, label, number, title, subtitle, dedication, location, author,
  // composición libre
  blocks, background,
  // portada ilustrada
  artwork, alt, start, bleed,
  // acción
  onStart, onLightbox, hideStart,
}) {
  // Modo portada ilustrada: la imagen ES la portada (título, autor y
  // sello van dentro de ella). Ver ArtCover.
  if (artwork) {
    return <ArtCover artwork={artwork} alt={alt || title || ''} start={start}
                     bleed={bleed} hideStart={hideStart} onStart={onStart} />;
  }

  const style = background
    ? { backgroundImage: `linear-gradient(var(--cover-overlay, rgba(0,0,0,.15)), var(--cover-overlay, rgba(0,0,0,.15))), url(${background})`,
        backgroundSize: 'cover', backgroundPosition: 'center' }
    : undefined;

  // Modo composición libre
  if (Array.isArray(blocks) && blocks.length) {
    return (
      <div className="cover cover--rich" style={style}>
        {blocks.map((block, i) => {
          // Bloques específicos de portada
          if (block.type === 'cover-ornament')
            return <div className="orn" key={i}>{block.symbol || '❧ ❧ ❧'}</div>;
          if (block.type === 'cover-title')
            return <div className="ct cover-main-title" key={i}>{block.text}</div>;
          if (block.type === 'cover-number')
            return <div className="num" key={i}>{block.text}</div>;
          if (block.type === 'cover-series')
            return <div className="bk" key={i}>{block.text}</div>;
          if (block.type === 'cover-author')
            return <div className="au" key={i}>{block.text}</div>;
          if (block.type === 'cover-line')
            return <div className="lc" key={i}>{parseText(block.text)}</div>;
          if (block.type === 'cover-image')
            return (
              <div className="cover-img" key={i}>
                <img src={block.src} {...imgDims(block.src)} alt={block.caption || ''} />
              </div>
            );
          if (block.type === 'cover-imprint')
            return <div className="cover-imprint" key={i}>{block.text}</div>;
          // Cualquier otro bloque del sistema (audio, lottie…)
          return (
            <div className="cover-block" key={i}>
              <BlockRenderer block={block} onLightbox={onLightbox} />
            </div>
          );
        })}
        {!hideStart && <div className="go" onClick={onStart}>Comenzar lectura →</div>}
      </div>
    );
  }

  // Modo campos rápidos (portada clásica, compatibilidad total)
  return (
    <div className="cover" style={style}>
      <div className="orn">❧ ❧ ❧</div>
      {series && <div className="bk">{series}</div>}
      {label  && <div className="ct">{label}</div>}
      {number && <div className="num">{number}</div>}
      {title  && <div className="ct">{title}</div>}
      {subtitle  && <div className="dv">{subtitle}</div>}
      {dedication && <div className="dv">{dedication}</div>}
      {location   && <div className="lc">{location}</div>}
      {author && <div className="au">{author}</div>}
      <div className="o2">— ✦ —</div>
      <div className="go" onClick={onStart}>Comenzar lectura →</div>
    </div>
  );
}

/**
 * ArtCover — portada ilustrada encajada en el marco de la página
 *
 * La página tiene la proporción que le da la pantalla; la ilustración,
 * la suya. Para que la portada llene el marco como la tapa de un libro,
 * la ilustración se amplía lo justo para cubrir la página y se recorta lo
 * que sobre, repartido entre los bordes según lo que cada uno admite
 * (`bleed`): así el recorte cae siempre en el fondo y nunca en el título,
 * el autor o el sello. Nunca se deforma.
 *
 * Si la pantalla obligara a recortar más de lo que la ilustración admite
 * (móvil en vertical, portátiles de 1280×800 o 1366×768, tableta en
 * horizontal), la portada se muestra entera, con el mismo margen medido
 * en los cuatro lados, como una lámina montada. Para que el margen sea
 * de verdad igual, la hoja de la portada toma la proporción de la
 * ilustración más ese margen (`plate`): puede quedar algo más estrecha o
 * más baja que las páginas de texto, pero nunca con franjas desiguales.
 *
 * «Comenzar lectura» se coloca en la franja libre del pie: `start.x` es
 * su centro, en % del ancho de la ilustración; `start.bottom`, su
 * distancia al pie de la página, en % del alto de la ilustración.
 */
const BLEED = { top: 0.03, right: 0.03, bottom: 0.03, left: 0.03 };

export function fitArtwork(W, H, ratio, bleed = BLEED) {
  const b = { ...BLEED, ...bleed };
  if (!W || !H) return null;
  const pageRatio = W / H;
  // Recorte necesario para llenar la página (fracción de la ilustración)
  if (pageRatio >= ratio) {
    const w = W, h = W / ratio;
    const need = 1 - H / h;                           // vertical
    const room = b.top + b.bottom;
    if (need <= room + 1e-6) {
      const top = room ? need * (b.top / room) : need / 2;
      return { mode: 'fill', w, h, left: 0, top: -top * h, crop: need };
    }
  } else {
    const h = H, w = H * ratio;
    const need = 1 - W / w;                           // horizontal
    const room = b.left + b.right;
    if (need <= room + 1e-6) {
      const left = room ? need * (b.left / room) : need / 2;
      return { mode: 'fill', w, h, left: -left * w, top: 0, crop: need };
    }
  }
  // Lámina montada: entera, con el mismo margen en los cuatro lados; la
  // hoja (plate) mide la ilustración más ese margen
  const m = Math.round(Math.max(10, Math.min(22, Math.min(W, H) * 0.035)));
  const w = Math.min(W - 2 * m, (H - 2 * m) * ratio);
  const h = w / ratio;
  const plate = { w: w + 2 * m, h: h + 2 * m, left: (W - w) / 2 - m, top: (H - h) / 2 - m };
  return { mode: 'mat', w, h, left: plate.left + m, top: plate.top + m, crop: 0, plate };
}

function ArtCover({ artwork, alt, start, bleed, hideStart, onStart }) {
  const dims  = imgDims(artwork);
  const ratio = dims.width && dims.height ? dims.width / dims.height : 2 / 3;
  const pos   = { x: start?.x ?? 50, bottom: start?.bottom ?? 3 };
  const ref   = useRef(null);
  const [box, setBox] = useState(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setBox({ W: el.clientWidth, H: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = box && fitArtwork(box.W, box.H, ratio, bleed);
  const frame = fit && { width: fit.w, height: fit.h, left: fit.left, top: fit.top };

  // El botón: en la franja del pie, a la misma distancia del borde
  // visible de la página en los dos modos
  // Si la ilustración queda tan pequeña que el botón, a su tamaño mínimo
  // legible, taparía el autor (móvil en horizontal), sale al costado
  let btn = null;
  let beside = false;
  if (fit) {
    const visBottom = Math.min(box.H, fit.top + fit.h);
    const plateRight = fit.plate ? fit.plate.left + fit.plate.w : fit.left + fit.w;
    beside = fit.w * 0.021 < 10 && box.W - plateRight > 140;
    btn = beside
      ? { left: plateRight + 14, bottom: box.H / 2, fontSize: 12 }
      : { left:   fit.left + fit.w * pos.x / 100,
          bottom: box.H - visBottom + fit.h * pos.bottom / 100,
          fontSize: Math.max(10, Math.min(14, fit.w * 0.021)) };
  }

  return (
    <div ref={ref} className={`cover cover--art${fit ? ` cover--${fit.mode}` : ''}`}
         data-crop={fit ? fit.crop.toFixed(3) : undefined}>
      {fit?.plate && (
        <div className="cover-plate" aria-hidden="true"
             style={{ width: fit.plate.w, height: fit.plate.h, left: fit.plate.left, top: fit.plate.top }} />
      )}
      {fit && (
        <div className="cover-art-frame" style={frame}>
          <img className="cover-art" src={artwork} {...dims} alt={alt} />
        </div>
      )}
      {fit && !hideStart && (
        <button type="button" className={`go go--art${beside ? ' go--beside' : ''}`} style={btn}
                onClick={onStart}>
          Comenzar lectura →
        </button>
      )}
    </div>
  );
}
