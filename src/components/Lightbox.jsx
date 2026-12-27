import { useEffect, useState } from 'react';

/**
 * Lightbox — imagen a pantalla completa
 *
 * Una imagen sola (galería, notas, imagen a doble página) o, si llega
 * `items`, un recorrido por todas las fotos de un carrusel empezando por
 * `index`, con flechas (y las teclas ← →, que mientras tanto no pasan
 * página).
 */
export default function Lightbox({ open, src, caption, items, index = 0, onClose }) {
  const [k, setK] = useState(index);
  useEffect(() => { setK(index); }, [index, src, open]);

  const n = items?.length || 0;
  const go = (d) => setK((i) => (i + d + n) % n);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (n > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.stopPropagation();
        e.preventDefault();
        setK((i) => (i + (e.key === 'ArrowLeft' ? -1 : 1) + n) % n);
      } else if (['ArrowLeft', 'ArrowRight', ' ', 'PageUp', 'PageDown'].includes(e.key)) {
        e.stopPropagation();               // el libro no pasa página por detrás
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose, n]);

  if (!open) return null;

  const cur = n ? items[k] : { src, caption };

  return (
    <div className="lb open" onClick={onClose}>
      <button className="lb-x" onClick={onClose} aria-label="Cerrar">&times;</button>
      <img
        key={cur.src}
        src={cur.src} alt={cur.alt || cur.caption || ''}
        onClick={(e) => e.stopPropagation()}
      />
      {n > 1 && (
        <>
          <button className="lb-nav lb-nav--p" aria-label="Foto anterior"
                  onClick={(e) => { e.stopPropagation(); go(-1); }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
          </button>
          <button className="lb-nav lb-nav--n" aria-label="Foto siguiente"
                  onClick={(e) => { e.stopPropagation(); go(1); }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
          </button>
        </>
      )}
      {(cur.caption || n > 1) && (
        <p className="lb-cap" onClick={(e) => e.stopPropagation()}>
          {n > 1 && <span className="lb-count">{k + 1} / {n}</span>}
          {cur.caption}
        </p>
      )}
    </div>
  );
}
