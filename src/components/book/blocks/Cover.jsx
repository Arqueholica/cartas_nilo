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
 * }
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
  artwork, alt, start,
  // acción
  onStart, onLightbox, hideStart,
}) {
  // Modo portada ilustrada: la imagen ES la portada (título, autor y
  // sello van dentro de ella). Se ve entera y sin deformar: si la página
  // tiene otra proporción, el hueco se rellena con la propia imagen,
  // ampliada y difuminada, en vez de con franjas. El botón de empezar se
  // coloca sobre la imagen, en la posición que diga el dato `start`.
  if (artwork) {
    const dims = imgDims(artwork);
    const ratio = dims.width && dims.height ? dims.width / dims.height : 2 / 3;
    const pos = { x: start?.x ?? 50, bottom: start?.bottom ?? 3 };
    return (
      <div className="cover cover--art" style={{ '--art-ratio': ratio }}>
        <div className="cover-art-bg" style={{ backgroundImage: `url(${artwork})` }} aria-hidden="true" />
        <div className="cover-art-frame">
          <img className="cover-art" src={artwork} {...dims} alt={alt || title || ''} />
          {!hideStart && (
            <button
              type="button"
              className="go go--art"
              style={{ left: `${pos.x}%`, bottom: `${pos.bottom}%` }}
              onClick={onStart}
            >
              Comenzar lectura →
            </button>
          )}
        </div>
      </div>
    );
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
