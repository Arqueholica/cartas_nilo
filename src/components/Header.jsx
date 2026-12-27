import ReadingOptions from './ReadingOptions';

/**
 * Header — barra superior.
 * Sin estado propio: recibe los callbacks y los invoca.
 *
 *   izquierda  índice · marcador · (volver a la lectura)
 *   centro     dónde está el lector
 *   derecha    música (silenciar) · opciones de lectura · pantalla completa
 *              (si el navegador la admite)
 *
 * Tema, tamaño de letra, modo del marcador, animaciones y sonido viven
 * en el panel «Opciones de lectura» (botón de ajustes: tres deslizadores).
 *
 * El botón del marcador depende del modo:
 *   manual      pone o quita la cinta en la doble página visible
 *   automático  la cinta se mueve sola; el botón abre las opciones para
 *               poder cambiar de modo
 *
 * `onReturn` solo llega en la galería y el glosario, cuando se ha
 * entrado desde la lectura: muestra el botón para volver a ella desde
 * cualquier página de esas secciones, no solo desde la primera.
 */
export default function Header({ spread, total, label,
                                 onMenuOpen, onFullscreen,
                                 bookmarkMode, onBookmark, bookmarked, onReturn,
                                 optionsOpen, onOptionsToggle, onOptionsClose,
                                 prefs, onSet, onFont, soundReady, onToggleMute }) {
  // La pantalla completa no existe en todos los navegadores (iPhone)
  const canFullscreen = typeof document !== 'undefined' && document.fullscreenEnabled;

  const isAuto = bookmarkMode === 'auto';
  const silent = !prefs.sound || prefs.muted;
  const bookmarkTitle = isAuto
    ? 'Marcador automático: la cinta sigue tu lectura. Pulsa para cambiar de modo.'
    : bookmarked ? 'Quitar la cinta de esta página' : 'Poner la cinta en esta página';

  return (
    <header className="bar">
      <div className="bar-l">
        <button className="btn icon-btn" onClick={onMenuOpen} title="Índice" aria-label="Índice">
          <svg viewBox="0 0 24 24">
            <path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z" />
          </svg>
        </button>
        <div className="sep" />
        <button
          className={`btn icon-btn bm-btn${bookmarked ? ' on' : ''}${isAuto ? ' bm-btn--auto' : ''}`}
          onClick={isAuto ? onOptionsToggle : onBookmark}
          title={bookmarkTitle}
          aria-label={bookmarkTitle}
          aria-pressed={isAuto ? undefined : bookmarked}
        >
          <svg viewBox="0 0 24 24">
            <path d="M17 3H7a2 2 0 00-2 2v16l7-3 7 3V5a2 2 0 00-2-2z" />
          </svg>
          {isAuto && <span className="bm-auto" aria-hidden="true">A</span>}
        </button>
        {onReturn && (
          <>
            <div className="sep" />
            <button className="btn bar-return" onClick={onReturn}
                    title="Volver a la página que estabas leyendo">
              ← <span className="lbl-long">Volver a la lectura</span>
              <span className="lbl-short">Volver</span>
            </button>
          </>
        )}
      </div>

      {/* En pantallas estrechas solo se ve la etiqueta («Carta II»); la
          posición exacta sigue en el pie de página */}
      <div className="bar-c">
        <span className="bar-c-label">{label || ''}</span>
        <span className="bar-c-pos">{label ? ' · ' : ''}{spread + 1}/{total}</span>
      </div>

      <div className="bar-r">
        {/* Música: silenciar y volver a sonar con un toque */}
        {soundReady && (
          <>
            <button
              className={`btn icon-btn snd-btn${silent ? ' off' : ''}`}
              onClick={onToggleMute}
              title={silent ? 'Activar la música' : 'Silenciar la música'}
              aria-label={silent ? 'Activar la música' : 'Silenciar la música'}
              aria-pressed={silent}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 9v6h4l5 4V5L8 9H4z" />
                {silent
                  ? <path d="M16.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  : <path d="M16 8.8a4.6 4.6 0 010 6.4M18.6 6.4a8.2 8.2 0 010 11.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />}
              </svg>
            </button>
            <div className="sep" />
          </>
        )}
        <div className="ro-anchor">
          <button
            className={`btn ro-trigger${optionsOpen ? ' on' : ''}`}
            onClick={onOptionsToggle}
            title="Opciones de lectura"
            aria-label="Opciones de lectura"
            aria-expanded={optionsOpen}
            aria-haspopup="dialog"
          >
            {/* Deslizadores: el icono habitual de «ajustes» de lectura, que
                abarca letra, colores, sonido, animaciones y marcador */}
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M4 6h2.8M11.2 6H20M4 12h8.8M17.2 12H20M4 18h0.8M9.2 18H20" />
              <circle cx="9"  cy="6"  r="2.2" />
              <circle cx="15" cy="12" r="2.2" />
              <circle cx="7"  cy="18" r="2.2" />
            </svg>
          </button>
          <ReadingOptions
            open={optionsOpen}
            onClose={onOptionsClose}
            prefs={prefs}
            onSet={onSet}
            onFont={onFont}
            soundReady={soundReady}
          />
        </div>
        {canFullscreen && (
          <>
            <div className="sep" />
            <button className="btn icon-btn" onClick={onFullscreen}
                    title="Pantalla completa" aria-label="Pantalla completa">
              <svg viewBox="0 0 16 16">
                <path d="M0 0h5v2H2v3H0V0zm0 11h2v3h3v2H0v-5zm16 5h-5v-2h3v-3h2v5zm0-11h-2V2h-3V0h5z" />
              </svg>
            </button>
          </>
        )}
      </div>
    </header>
  );
}
