import { parseText } from './parseText';
import { imgDims } from '../imageSizes';

/**
 * GalleryItem — una imagen de la galería, con su pie y su texto
 *
 * Cada imagen es un bloque, de modo que la galería se reparte en
 * páginas midiendo lo que cabe. La imagen lleva su ancho y su alto
 * reales (imgDims) para que su hueco se conozca antes de descargarla.
 *
 * La carta de procedencia (`origin`) va en la cabecera de la página
 * (cada carta empieza página) y, además, encima de la primera imagen de
 * cada serie (`groupStart`), para que se vea dónde empieza cada carta.
 *
 * Bloque:
 *   { type: 'gallery-item', image, caption?, text?, origin?, groupStart? }
 */
export default function GalleryItem({ image, caption, text, origin, groupStart, capH, onLightbox }) {
  // capH: lo que miden el rótulo, el pie y el texto (lo mide el paginador);
  // con él, una imagen sola en su página sabe cuánto alto le queda
  return (
    <figure className={`gallery-item${groupStart && origin ? ' gallery-item--first' : ''}`}
            style={capH ? { '--cap-h': `${Math.ceil(capH)}px` } : undefined}>
      {groupStart && origin && <p className="gallery-group">{origin}</p>}
      <div className="gallery-img-wrap" onClick={() => onLightbox?.(image, caption)}>
        <img src={image} {...imgDims(image)} alt={caption || ''} loading="lazy" />
        <span className="gallery-zoom">⤢</span>
      </div>
      {caption && <figcaption className="gallery-caption">{parseText(caption)}</figcaption>}
      {text && <p className="gallery-text">{parseText(text)}</p>}
    </figure>
  );
}
