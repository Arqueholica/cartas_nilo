/**
 * chrome — qué se imprime en la cabecera y en el pie de cada página
 *
 * El espacio de ambas franjas está reservado siempre, aunque las
 * ranuras estén vacías. Para empezar a usar la cabecera basta con
 * cambiar un `null` por un token o por un texto literal; no hay que
 * tocar ningún componente.
 *
 * Tokens disponibles (ver `components/book/pageChrome.js`):
 *   book.title · book.author · book.imprint
 *   chapter.label · chapter.title · chapter.to · chapter.date
 *   section · group · folio
 *
 * verso = página izquierda (folio par) · recto = derecha (folio impar)
 *
 * Disposición clásica, para cuando se decida activarla:
 *   head.verso.center = 'book.title'
 *   head.recto.center = 'chapter.label'
 */
export const chrome = {
  head: {
    verso: { left: null, center: null, right: null },
    recto: { left: null, center: null, right: null },
  },
  foot: {
    verso: { left: null, center: 'folio', right: null },
    recto: { left: null, center: 'folio', right: null },
  },

  /* Galería. En la cabecera, la carta a la que pertenecen las imágenes
     de la página (cada carta empieza página), siempre en el lado
     exterior: a la izquierda en el verso, a la derecha en el recto. En
     el pie, la sección y la página dentro de ella. */
  gallery: {
    head: {
      verso: { left: 'group', center: null, right: null },
      recto: { left: null, center: null, right: 'group' },
    },
    foot: {
      verso: { left: null, center: 'section', right: null },
      recto: { left: null, center: 'section', right: null },
    },
  },

  /* Glosario. No lleva folio: en el pie va el nombre de la sección y la
     página dentro de ella («Glosario · 2/5»). */
  backMatter: {
    head: {
      verso: { left: null, center: null, right: null },
      recto: { left: null, center: null, right: null },
    },
    foot: {
      verso: { left: null, center: 'section', right: null },
      recto: { left: null, center: 'section', right: null },
    },
  },
};

export default chrome;
