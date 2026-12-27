import { parseText } from './parseText';
import { imgDims } from '../imageSizes';

/**
 * FullNotePage — nota completa que ocupa una página entera.
 *
 * Es una página más del corpus: el lector pasa página y la encuentra
 * desplegada. Se distingue por un tinte propio del tema y por el texto
 * a dos columnas, como en la edición impresa.
 *
 * Datos (los mismos que generaba el bloque plegable):
 * {
 *   type:  'full-note',
 *   title: 'La ceremonia del Doseh',
 *   blocks: [
 *     { type: 'note-image',     src, caption },
 *     { type: 'note-paragraph', text },
 *   ],
 * }
 */
export default function FullNotePage({ title, blocks = [], cont, runsOn, cols = 2, imgH, onLightbox }) {
  const images = blocks.filter((b) => b.type === 'note-image');
  const paras  = blocks.filter((b) => b.type === 'note-paragraph');

  return (
    <article className={`fnp${cont ? ' fnp--cont' : ''}`}>
      <span className="fnp-tag">{cont ? 'Nota · continúa' : 'Nota'}</span>

      {images.map((img, i) => (
        <figure className="fnp-fig" key={i}>
          <img
            src={img.src}
            {...imgDims(img.src)}
            style={imgH ? { height: `${imgH}px`, width: 'auto', maxHeight: 'none' } : undefined}
            alt={img.caption || title || ''}
            loading="lazy"
            onClick={() => onLightbox?.(img.src, img.caption)}
          />
          {img.caption && (
            <figcaption className="fnp-cap">{parseText(img.caption)}</figcaption>
          )}
        </figure>
      ))}

      {title && <h2 className="fnp-title">{title}</h2>}

      {/* Las columnas y el alto de la imagen los calcula el paginador
          (composeFullNote). Si la nota sigue en la página siguiente, el
          texto llena la primera columna antes de pasar a la segunda; si
          acaba aquí, las columnas se equilibran. */}
      <div
        className={`fnp-cols fnp-cols--${cols}`}
        style={{ columnCount: cols, columnFill: runsOn ? 'auto' : 'balance' }}
      >
        {paras.map((p, i) => (
          <p className="fnp-text" key={i}>{parseText(p.text)}</p>
        ))}
      </div>
    </article>
  );
}
