import { imgDims } from '../imageSizes';

/**
 * SpreadImage — imagen a doble página
 *
 * Ocupa el espacio de las dos cajas de texto de una doble página. El
 * paginador la coloca en la siguiente doble página libre tras su punto
 * de anclaje y genera dos páginas, cada una con su mitad (`part`):
 *
 *   left   la mitad izquierda, en la página par
 *   right  la mitad derecha, en la página impar
 *   whole  la imagen entera en una sola página (móvil, tableta vertical)
 *
 * Cada página dibuja un lienzo del ancho de las dos cajas y muestra la
 * parte que le toca.
 *
 * `fit`: 'contain' (por defecto) la muestra entera, centrada, sin
 * deformar: cada caja lleva exactamente su mitad y no se pierde nada en
 * el lomo. 'cover' llena las dos cajas recortando lo que sobre; en ese
 * caso el lienzo incluye también el hueco del lomo (--spread-gap), y la
 * imagen queda continua de una caja a otra, como en un libro impreso.
 *
 * Bloque:
 *   { type: 'spread-image', src, caption?, alt?, fit? }
 */
const EDGE = 0.25;

export default function SpreadImage({ src, caption, alt, fit = 'contain', part = 'whole', onLightbox }) {
  const open = (e) => {
    // Con el dedo, tocar el borde de la página pasa página, no amplía
    if (document.documentElement.dataset.pointer === 'coarse') {
      const r = e.currentTarget.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      if ((part !== 'left' && x > 1 - EDGE) || (part !== 'right' && x < EDGE)) return;
    }
    e.stopPropagation();
    onLightbox?.(src, caption);
  };

  return (
    <div className={`spread-img spread-img--${part} spread-img--${fit}`} onClick={open}
         role="img" aria-label={alt || caption || ''}>
      <div className="spread-img-canvas">
        <img src={src} {...imgDims(src)} alt="" style={{ objectFit: fit }} />
      </div>
    </div>
  );
}
