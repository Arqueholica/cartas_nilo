# Manual de la plantilla — Ediciones Linotipo

Referencia técnica del sistema de bloques del lector.
Para la versión breve destinada a colaboradores, véase `MANUAL_BREVE.md`.

---

## 1. Cómo está organizado el proyecto

```
src/
├── data/books/flaubert-cartas/   ← CONTENIDO (aquí se edita todo)
│   ├── index.js                  ← ensambla el libro completo
│   ├── meta.js                   ← título, autor, índice de cartas
│   ├── glossary.js               ← glosario, agrupado por carta
│   ├── album.js                  ← galería, agrupada por carta
│   └── spreads/carta-NN.js       ← una carta = un archivo
│
├── components/                   ← MOTOR (no se toca para añadir contenido)
│   └── book/blocks/              ← un componente por tipo de bloque
│       └── BlockRenderer.jsx     ← el conmutador central
│
└── hooks/                        ← navegación y notas del lector

scripts/build_book.py             ← convierte PDF + DOCX en archivos de datos
```

La regla que sostiene todo: **los componentes no conocen el contenido**.
Reciben objetos de datos y los dibujan. Añadir una carta o un libro entero
no requiere tocar ni un componente.

---

## 2. Anatomía de una carta

Cada archivo `carta-NN.js` exporta tres cosas:

```js
export const metaNN      = { id, number, title, place, firstPage };
export const footnotesNN = { 1: { text, image?, caption?, inPrint? }, … };
export const spreadsNN   = [ { left: {…}, right: {…} }, … ];
```

Un **spread** es una doble página. Cada lado es una página con su número
y su lista de bloques:

```js
{
  left: {
    pageNumber: '7',
    blocks: [
      { type: 'chapter-header', title: 'CARTA I',
        dedication: 'A Emmanuel Vasse[fn:1]',
        location: 'El Cairo, 17 de enero de 1850' },
      { type: 'paragraph', dropCap: true, text: 'Seguro que te sorprendes…' },
    ],
  },
  right: { pageNumber: '8', blocks: [ … ] },
}
```

---

## 3. Marcadores de texto

Se escriben dentro del campo `text` de cualquier bloque.

| Marcador | Efecto en el lector | Ejemplo |
|---|---|---|
| `[fn:N]` | Superíndice que abre la nota N en el panel lateral | `…de Cáncer[fn:4].` |
| `[ht:X]` | Término destacado; si existe en el glosario, es clicable y salta a su definición | `el [ht:khamsin] sopló` |
| `[em:X]` | Cursiva | `a bordo de la [em:canga]` |

Estos tres marcadores son la única sintaxis que hay que aprender. Tienen
equivalente directo en EPUB (`<a epub:type="noteref">`, `<span>`, `<em>`),
por lo que el mismo dato sirve para la web, la app y el ebook.

**Regla de oro:** el texto se escribe plano y los marcadores se insertan
en su sitio. Nunca se escribe HTML.

---

## 4. Catálogo de bloques

### Texto

| `type` | Campos | Uso |
|---|---|---|
| `paragraph` | `text`, `dropCap?` | Párrafo de cuerpo. `dropCap` pone capitular. |
| `verse` | `text`, `translation?` | Cita en verso, con traducción opcional debajo. |
| `chapter-header` | `title`, `dedication`, `location` | Cabecera de carta. |
| `section-title` | `text` | Título interior. Las cartas no lo usan: el conversor ya no lo genera (ver §6). |
| `divider` | `style?` | Separador. `style: 'ornament'` da `❧ ❧ ❧`. |
| `end-note` | `text` | Línea de cierre («Fin de la Carta VI»). |

### Notas editoriales — los tres tipos

**Nota al margen** → no es un bloque. Se declara en `footnotesNN` y se
invoca desde el texto con `[fn:N]`. Aparece en el panel lateral derecho.

```js
export const footnotes06 = {
  4: { text: 'El Trópico de Cáncer se encuentra a 23°26′…' },
  7: { text: 'El escultor Jean-Jacques Pradier…', inPrint: false },
};
```
`inPrint: false` marca las notas que no entraron en la edición impresa;
el lector las muestra con la etiqueta «solo digital».

**Nota integrada** → bloque desplegable dentro de la página, con
ilustración. Conserva su texto en la página y no pasa al panel.

```js
{ type: 'inline-note',
  title:   'Mapa de África en 1850',
  image:   '/images/mapa-africa-1850.jpg',
  caption: 'Editado por Thomas Milner a partir de August Petermann.' }
```
Admite `images: [...]` para varias y `gallery: true` para ponerlas en fila.

**Nota completa** → ocupa una página entera del corpus, siempre
desplegada. El título lo pone la propia página. Se reconoce por un tinte
propio del tema y una etiqueta «Nota». El lector pasa página y la
encuentra abierta; no hay que pulsar nada.

En los datos va donde está su llamada, pero **no corta el texto**:
flota. El texto sigue llenando la página en curso y la nota se coloca
justo detrás de ella; el texto continúa después de la nota (ver «El
texto llena la caja»).

Su composición la calcula el paginador (`composeFullNote`), con una
norma: **la nota cabe en una página y la imagen es lo más grande
posible**.

- La imagen nunca se deforma ni pasa de su resolución (como mucho, un
  píxel de imagen por píxel de pantalla) ni del ancho de la caja, y toma
  todo el alto que el texto deja libre.
- **Una columna** si el texto, a todo el ancho, no pasa de 8 líneas;
  **dos** si es más largo, como en el impreso, porque a todo el ancho la
  línea sería demasiado larga. En cajas estrechas (móvil en vertical),
  siempre una.
- El texto corre seguido de una columna a otra: los párrafos pueden
  partirse entre columnas, con dos líneas como mínimo a cada lado.
- Solo si ni con la imagen reducida a su mínimo (el 28 % del alto de la
  caja, o 110 px) cabe el texto, la nota sigue en la página siguiente.
  En escritorio y tableta caben todas; en móvil, alguna continúa.

```js
{ type: 'full-note',
  title:   'La ceremonia del Doseh',
  blocks: [
    { type: 'note-image', src: '/images/doseh.jpg', caption: 'Alexandre Bida, 1855.' },
    { type: 'note-paragraph', text: 'Aunque Flaubert describe muy bien…' },
  ] }
```

### Imagen y carrusel a doble página

```js
{ type: 'spread-image',
  src:     '/images/c06-doble-acantilado-convento.jpg',
  caption: 'Vista antigua del acantilado y el convento.',
  alt:     'Descripción para lectores de pantalla…',
  fit:     'contain' }   // o 'cover'

{ type: 'spread-carousel',
  id:       'c08-file',          // para recordar en qué foto se quedó
  interval: 3000,                // ms por foto en automático
  items: [
    { src: '/images/c08-carrusel-1-file-desde-bigeh.jpg', caption: '…', alt: '…' },
    …
  ] }
```

Los dos ocupan el espacio de las dos cajas de texto de una doble página
y siguen las mismas reglas visuales (`SpreadArt.jsx`). Se **anclan** en
un punto del texto pero no lo cortan: el paginador los deja en espera y
los coloca en la siguiente doble página libre (la próxima página
izquierda). El texto sigue llenando la página en curso y continúa
después, sin huecos. Puestos al final de una carta, van en la doble
página que sigue a su última página, antes de la carta siguiente. Las
dos páginas cuentan y llevan folio.

- **Sin lomo.** La imagen se dibuja una sola vez, en un lienzo que va
  del borde izquierdo de la caja par al borde derecho de la impar,
  **por encima del lomo**, que se oculta mientras la doble página está a
  la vista. La cinta del marcador se queda en el margen de cabeza.
- `fit: 'contain'` (por defecto): la imagen entera, centrada, sin
  deformar ni ampliar por encima de lo que cabe; lo que sobra es del
  color de la página.
- `fit: 'cover'`: llena el lienzo recortando lo que sobre.
- **Pantalla completa.** Al pulsar la imagen se amplía, como en la
  galería, con su pie; en un carrusel, con flechas (y ← →) para recorrer
  todas sus fotos. Con el dedo, tocar el cuarto exterior del libro sigue
  pasando página.
- En página única (móvil, tableta en vertical) ocupa la caja de una
  página.

**Carrusel.** Las fotos pasan solas cada `interval` ms (3 s) con un
fundido, si la opción «Carrusel automático» está activada. Flechas en
los **márgenes exteriores** de la doble página (en página única, en los
bordes de la caja) y puntos en el pie, sobre el lomo, que dicen qué foto
se ve y permiten saltar a cualquiera. En cuanto el lector pulsa una
flecha o un punto, el paso automático **se detiene en esa doble
página**; al volver a ella más tarde, arranca otra vez, en la foto en
que se quedó. Mientras una foto está a pantalla completa, tampoco pasa.

En este libro: la imagen fija está en la Carta VI, anclada tras el
verso «Que le Nil vagabond…» (en escritorio, páginas 22 y 23); el
carrusel de File, al final de la Carta VIII (cuatro fotos, de la vista
general al detalle).

### Multimedia

Todos se cargan de forma diferida: solo se descargan cuando el lector
llega a la página que los contiene.

| `type` | Campos principales |
|---|---|
| `image` | `src`, `caption?` |
| `video` | `src`, `poster?`, `caption?`, `subtitles?`, `loop?`, `autoplay?` |
| `audio` | `src`, `title?`, `caption?` |
| `model-3d` | `src` (.glb), `poster?`, `autoRotate?`, `ar?`, `hotspots?` |
| `lottie` | `src` (.json), `autoplay?`, `loop?`, `speed?` |
| `panorama` | `src` (equirrectangular), `pitch?`, `yaw?`, `hfov?` |
| `image-sequence` | `src` (webp/gif) **o** `frames: []` + `fps?` |

Las especificaciones de producción de cada formato están en
`GUIA_PRODUCCION.md`.

### Portada, glosario y galería

La **portada** es siempre la primera página. Con una ilustración que ya
lleva el título, el autor y el sello, basta con declararla:

```js
{ type:    'cover',
  artwork: '/images/portada-noticias-desde-el-nilo.jpg',
  alt:     'Noticias desde El Nilo, de Gustave Flaubert…',
  start:   { x: 58, bottom: 0.9 },   // dónde va «Comenzar lectura», en %
  bleed:   { top: 0.06, right: 0.025, bottom: 0.008, left: 0.035 } }
```

La portada queda **encajada en el marco de la página**, nunca deformada
(`ArtCover` en `Cover.jsx`):

- **A sangre, con el recorte mínimo.** La ilustración se amplía lo justo
  para llenar la página y se recorta lo que sobra, repartido entre los
  bordes según lo que cada uno admite (`bleed`, fracción del ancho o del
  alto). Así el recorte cae en el fondo y nunca en el título, el autor o
  el sello. Conserva el canto de tapa dura.
- **Lámina montada**, si llenar la página exigiría recortar más de lo
  que `bleed` admite (móvil en vertical; portátiles de 1280×800 o
  1366×768 y tableta en horizontal, donde la página es casi cuadrada):
  la ilustración entera, con el **mismo margen en los cuatro lados**.
  Para que el margen sea de verdad igual, la hoja de la portada toma la
  proporción de la ilustración más ese margen, y puede quedar algo más
  estrecha o más baja que las páginas de texto.

«Comenzar lectura» parpadea en la franja libre del pie, en la posición
que diga `start`, y su tamaño escala con la ilustración; si esta queda
tan pequeña que el botón taparía el autor (móvil girado), sale al
costado.

Con una ilustración que traiga **fondo de sobra** alrededor del título y
el autor (una «zona de seguridad»), basta con subir los valores de
`bleed` para que llene la página en todas las pantallas.

También admite composición libre de bloques:

```js
{ type: 'cover',
  background?: '/images/fondo.jpg',
  blocks: [
    { type: 'cover-ornament', symbol: '❧ ❧ ❧' },
    { type: 'cover-title',   text: 'Noticias desde El Nilo' },
    { type: 'cover-image',   src: '/images/mapa-africa-1850.jpg' },
    { type: 'cover-author',  text: 'Gustave Flaubert' },
    { type: 'cover-imprint', text: 'Ediciones Linotipo' },
  ] }
```
También acepta cualquier bloque multimedia, de modo que una portada puede
llevar animación. La música no va en la portada: es del libro entero
(ver «Música»).

El **glosario** y la **galería** no se declaran en las cartas: se
construyen en `index.js` a partir de `glossary.js` y `album.js` y se
colocan al final del libro, en la lista `backMatter`. Cada una es una
sección de bloques, como una carta: una apertura y después una entrada
o una imagen por bloque.

| `type` | Campos | Uso |
|---|---|---|
| `section-head` | `kind`, `title` | Apertura de la sección: su título. |
| `glossary-entry` | `term`, `definition`, `origin?` | Una entrada del glosario. |
| `gallery-item` | `image`, `caption?`, `text?`, `origin?`, `groupStart?` | Una imagen de la galería con su pie y su texto. `groupStart` marca la primera de cada carta (lo pone `index.js`). |

`origin` es la procedencia («Carta V»). No se llama `ref` porque esa
palabra está reservada en React.

El **glosario** se reparte midiendo lo que cabe, igual que el texto de
las cartas. Las entradas no se parten: si la siguiente no cabe, pasa
entera a la página siguiente.

La **galería** va a **dos imágenes por página** (una en pantallas bajas,
como el móvil girado) y **cada carta empieza página**. La carta va en
la cabecera, siempre en el **lado exterior** (a la izquierda en la
página par, a la derecha en la impar), y además **encima de la primera
imagen de cada serie**, con un filete, para que se vea dónde empieza
cada carta. Las dos imágenes se reparten
el alto de la caja y cada una crece hasta llenar su mitad, sin
deformarse ni pasar de su resolución. La última página de una carta con
un número impar de imágenes lleva una sola, más grande, con su pie
pegado debajo y el conjunto centrado en la caja. Si dos pies de
foto largos dejarían poco sitio a las imágenes, cada una va sola.

Pulsar un término del texto lleva a la página del glosario donde está
**su** entrada —no a la primera del glosario— y la resalta unos
segundos. Desde cualquier página de la galería o del glosario, la barra
superior ofrece **Volver a la lectura**, que devuelve a la página de
la que se salió.

---

## 5. Añadir contenido

### Una carta nueva

1. Crear `src/data/books/flaubert-cartas/spreads/carta-11.js` con las tres
   exportaciones (`meta11`, `footnotes11`, `spreads11`).
2. Importarla en `index.js` y añadirla al array `CARTAS`.
3. Añadir su entrada en `meta.js`.

No hay que tocar ningún componente.

### Un tipo de bloque nuevo

1. Crear el componente en `src/components/book/blocks/`.
2. Importarlo en `BlockRenderer.jsx` y añadir su `case`.

Nada más cambia en el proyecto.

### Un libro nuevo

Duplicar la carpeta `data/books/<slug>/` con su propio `meta`, `index`,
`glossary`, `album` y carpeta `spreads/`. El motor es el mismo.

---

## 6. El conversor `scripts/build_book.py`

Convierte los materiales editoriales en archivos de datos.

```bash
python3 scripts/build_book.py
```

**Qué toma de cada fuente**

| Fuente | Aporta |
|---|---|
| PDF (maquetación final) | redacción definitiva, paginación, páginas de nota completa |
| DOCX `TEXTO` | texto limpio y posición exacta de cada marcador |
| DOCX `NOTAS` | todas las notas, con sus ilustraciones |
| DOCX `GLOSARIO` | entradas `palabra: definición` |
| DOCX `ALBUM` | imágenes y pies de la galería |
| Carpetas de imágenes | originales en alta resolución |

**Convenciones que espera de los DOCX**

- Llamada de nota → superíndice con **cifra**
- Término de glosario → superíndice con **letra** (a, b, c… en el orden
  en que aparecen las entradas del glosario)
- Énfasis → run en cursiva
- Ilustración de una nota → dentro del texto de la nota:
  `[Imagen: nombre_archivo / Pie de foto: …]`

Respetar estas convenciones es lo que hace que la conversión sea exacta
y no dependa de adivinar.

**Salida de control:** `REVISION_TEXTO.md` lista todas las variantes de
redacción que el PDF impuso sobre el DOCX, para revisión editorial.

**Lo que el conversor ya no hace:**

- **Subtítulos.** Un título de página del PDF con texto debajo no se
  convierte en `section-title`: en las cartas no hay subtítulos, y lo que
  el PDF trae ahí son encabezados de maquetación. Así salía «Croisset» en
  la Carta V, que era el título de una nota al margen del impreso.
- **Párrafos partidos en las notas completas.** Un salto de columna del
  impreso no es un salto de párrafo: si un trozo no acaba en puntuación
  final y el siguiente empieza en minúscula, se unen.

### Medidas de las imágenes: `scripts/image_sizes.py`

El paginador mide las páginas en una caja oculta, donde las imágenes no
llegan a descargarse. Para que aun así sepa cuánto ocupan, este script
lee el ancho y el alto de cada imagen de `public/images/` y los escribe
en `src/data/books/<libro>/imageSizes.js`. Los componentes pasan esas
medidas a la etiqueta `<img>` y el navegador reserva el hueco exacto
antes de que la imagen llegue (de paso, la página no salta al cargar).

```bash
python3 scripts/image_sizes.py
```

**Hay que ejecutarlo cada vez que se añada o se cambie una imagen.** Si
una imagen no tiene medida, el lector funciona igual, pero la página que
la contiene puede desbordarse.

---

## 7. Composición de la página

La página tiene una estructura fija e idéntica en todo el libro:

```
.pg                    la hoja
  .pg-band--head       cabecera — franja reservada, tres ranuras
  .pg-box              la caja de texto — medidas constantes
  .pg-band--foot       pie — la misma franja, con el folio
```

Las dos franjas miden lo mismo y existen siempre, aunque estén vacías:
así el texto empieza y acaba a la misma altura en todas las páginas. El
filete solo se dibuja cuando la franja lleva texto.

**El texto nunca desborda la caja.** `Paginator.jsx` monta una página
patrón, lee de ella el ancho y el alto útiles, mide cada bloque en una
caja oculta con esas mismas medidas y reparte el contenido por lo que
cabe. Se recalcula al cambiar el cuerpo de letra o el tamaño de la
ventana.

**El texto llena la caja.** Es la regla de oro de la composición, y
así consta al principio de `Paginator.jsx`: el texto corrido llena
siempre todo lo que puede de la caja, respetando los márgenes, las
separaciones entre bloques y las notas integradas, que van donde las
pone el texto. Nada que ocupe su propia página corta el texto:

- Una **nota completa** queda en espera y se coloca en cuanto se llena
  la página en curso, justo detrás de ella (en doble página, si su
  llamada está en la página par, la nota queda enfrente).
- Una **imagen o un carrusel a doble página** espera a la siguiente
  doble página libre.
- Si al acabar una carta queda algo en espera, va al final de esa carta,
  antes de la siguiente.

Para que esto funcione, la nota completa se mide en la caja oculta
fuera del flujo del texto: la distancia entre el bloque anterior y el
siguiente se mide como si la nota no estuviera.

Las páginas flotantes toman un ancla justo anterior a la de la página de
texto que las sigue, de modo que las anclas crecen siempre de página en
página y al repaginar se vuelve al sitio exacto.

**El texto tiene continuidad.** Un párrafo que no cabe entero no se baja
a la página siguiente: se parte por la última línea que cabe y sigue
arriba de la siguiente, de modo que cada página queda llena hasta el
borde de la caja. El corte deja siempre un mínimo de dos líneas a cada
lado —ni huérfanas ni viudas— y nunca cae dentro de una llamada de nota.
Si cae dentro de una cursiva o de un término de glosario de varias
palabras, el marcado se cierra en una página y se reabre en la
siguiente. El trozo que continúa no lleva capitular y el anterior
justifica también su última línea, para que la unión no se note.

El corte cae siempre en un espacio: si la línea siguiente empieza con
media palabra («ca-ballo»), la palabra entera pasa a la página
siguiente. Como eso puede recomponer el trozo que continúa, el
paginador no supone su altura: recorta una copia del párrafo ya
compuesto y la mide de verdad. Así la cuenta cuadra con cualquier
tamaño de letra y de ventana.

**Medidas con decimales.** La caja útil se lee con decimales, no en
píxeles enteros: medio píxel de más en la caja de medición basta para
que una línea quepa allí y no en la página real.

Las páginas que acaban antes de tiempo son solo las que tienen motivo:
el final de una carta, o que lo siguiente no cabe y no se puede partir
—un bloque indivisible (una nota integrada, una imagen), un párrafo
que exigiría dejar menos de dos líneas a un lado del corte, o un
encabezado que no puede quedarse solo al pie—. En la práctica, ese
hueco no pasa de unas tres líneas, y se cuadra al pintar la página:

**Cuadrar la página al pie** (`verticalJustify.js`). Como en imprenta,
las pocas líneas que sobran al pie se reparten para que la última línea
caiga justo en el pie de la caja:

1. **Interlineado**, hasta un 3 % más. No cambia dónde se parten las
   líneas, solo su separación, y a esa escala no se percibe.
2. Si no basta, el resto se reparte **a partes iguales entre los
   bloques** (párrafos, notas integradas), hasta 0,6 líneas por hueco.
3. Si ni así se llega al pie, la página se deja como está: abrir el
   interlineado sin cuadrar no aporta nada.

Solo se cuadran las páginas de texto corrido que no acaban una carta
(el paginador las marca con `justify`): la última página de una carta
acaba donde acaba el texto, como en un libro impreso. Las notas
completas, la galería y el glosario no se tocan. Si al cuadrar algo
fuera a desbordar (una capitular de tres líneas en un párrafo de dos al
pie), se deshace. No cambia el reparto del texto: si el lector abre una
nota integrada, la página se desplaza como siempre.

En escritorio y tableta quedan cuadradas prácticamente todas. En
pantallas pequeñas (móvil, sobre todo girado) alguna página con un
solo párrafo y sin separaciones que estirar se queda con una o dos
líneas libres: con un 3 % de interlineado no da para más.

**Holgura al pie.** El paginador deja 2 px sin usar al pie de la caja
(`SAFETY`), para absorber el redondeo de las alturas a fracciones de
píxel sin que aparezca una barra de desplazamiento.

### Imágenes

**Norma:** una imagen se ve siempre entera y proporcional, como en el
visor ampliado. Se reduce lo necesario para caber en la caja, a lo ancho
y a lo alto, y nunca se estira ni se recorta.

| Dónde | Ancho | Alto máximo |
|---|---|---|
| Nota integrada | el de la caja de texto | el de la caja menos la barra de la nota y el pie |
| Bloque de imagen | el de la caja | el de la caja |
| Nota completa | el de la caja | el que deja libre el texto (lo calcula el paginador), sin pasar de su resolución |
| Galería | el de la caja | la mitad de la caja (una imagen sola: la caja entera), sin pasar de su resolución |
| Doble página (imagen o carrusel) | las dos cajas y el lomo entre ellas | el de la caja |
| Portada ilustrada | la página entera (recorte mínimo) o la ilustración entera con margen igual | — |

En CSS se resuelve con `width:100%`, `height:auto`, un techo de altura y
`object-fit: contain`, que encaja la imagen entera en ese hueco. El alto
de la caja está disponible para el CSS como `--box-h`: lo publica el
paginador al medir la página patrón.

`height:auto` es obligatorio en cualquier imagen nueva. Las imágenes
llevan su ancho y alto reales como atributos (ver
`scripts/image_sizes.py`), y si el CSS no fija `height:auto`, el
navegador toma ese alto en píxeles y la imagen sale deformada. La regla
general `.pg img{height:auto}` lo cubre por defecto.

El recuadro de la nota integrada sobresale 10 px a cada lado de la caja
para distinguirse del texto, pero la imagen, dentro de él, no pasa de
los bordes de la caja. Al desplegar una nota integrada, la caja permite
desplazarse para verla entera: en lectura normal no aparece barra
alguna, porque el texto siempre cabe.

### Cabecera y pie

Qué se imprime en cada franja se declara como dato, en
`data/books/<libro>/chrome.js`. Cada franja tiene tres ranuras —`left`,
`center`, `right`— y se declara por separado para el **verso** (página
izquierda, folio par) y el **recto** (derecha, folio impar), como en la
tipografía clásica.

```js
export const chrome = {
  head: {
    verso: { left: null, center: null, right: null },
    recto: { left: null, center: null, right: null },
  },
  foot: {
    verso: { left: null, center: 'folio', right: null },
    recto: { left: null, center: 'folio', right: null },
  },
};
```

Una ranura admite `null` (vacía, pero el espacio se reserva), un token,
o cualquier otro texto, que se imprime tal cual. Tokens disponibles:

`book.title` · `book.author` · `book.imprint` · `chapter.label` ·
`chapter.title` · `chapter.to` · `chapter.date` · `section` · `folio`

La cabecera está **de momento vacía**, a la espera de decidir qué va en
ella. Activarla es cambiar un `null`; no hay que tocar ningún
componente. La disposición clásica sería el título del libro en el verso
y el de la carta en el recto.

### Numeración

La edición en línea tiene **su propia numeración**, correlativa e
independiente de la del PDF impreso.

La **portada es la página 1 pero nunca se pagina**, así que las cartas
empiezan en la 2. Los folios pares caen siempre en la página izquierda y
los impares en la derecha: para que la paridad se conserve, cada carta
se completa a un número par de páginas con una página en blanco, que
cuenta pero no se pagina, como en el impreso. En página única (móvil,
tableta en vertical) no hay izquierda ni derecha y no se añaden páginas
en blanco.

Solo las cartas llevan folio. El glosario y la galería llevan en el pie
su propia etiqueta («Galería de imágenes · 3/24»), declarada en
`chrome.js` dentro de `backMatter`.

### Páginas únicas

La portada y el colofón se presentan como página sola, centrada y sin
lomo, como la tapa de un libro físico. Tienen **las mismas medidas que
cualquier otra página**: lo que cambia es que van solas. Se declaran con `single: true`:

```js
{ single: true, kind: 'cover', page: coverPage }
```

### Opciones de lectura

El botón de **ajustes** de la barra superior (tres deslizadores, el
icono habitual de ajustes, junto al altavoz) abre el panel «Opciones de
lectura» (`ReadingOptions.jsx`), que reúne:

| Opción | Valores | Por defecto |
|---|---|---|
| Tema | Sepia · Claro · Oscuro | Sepia |
| Tamaño de letra | 7 pasos, de −2 a +4 px sobre la base del diseño | la base |
| Marcador | Automático · Manual | Automático |
| Animaciones | sí / no | sí, salvo que el sistema pida reducir el movimiento |
| Carrusel automático | sí / no | sí, salvo que el sistema pida reducir el movimiento |
| Sonido | sí / no | sí |
| Volumen | 1 a 10, y silenciar | 3 |

Las preferencias son de la persona, no del libro: valen para todos los
títulos y se guardan en su navegador (`useReaderPrefs.js`). Cuando haya
cuentas de usuario, ese hook es el único sitio que tendrá que leer y
escribir en la nube.

**Añadir una opción** es añadir una clave en `useReaderPrefs.js` y una
fila en `ReadingOptions.jsx`.

**Sonido al pasar página.** El libro ya sabe reproducirlo, pero el
archivo nunca se llegó a incluir (`public/audio/page-turn.mp3`). Cuando
llegue, basta con poner `PAGE_TURN_SOUND = true` en `App.jsx`.

### Música

La música de fondo se declara una vez por libro, en su `index.js`:

```js
export const soundtrack = {
  src:  '/audio/flauta-intro-y-percusion.mp3',
  title: 'Flauta · intro y percusión',
  loop: true,
};
```

- **Cuándo suena:** en bucle durante toda la lectura. Ningún navegador
  deja sonar nada hasta que el lector interactúa, así que arranca con el
  primer gesto de lectura —«Comenzar lectura», pasar página, tocar el
  libro, «Continuar»— con un fundido de entrada de algo más de 1,5 s.
  Tocar la barra superior o las opciones no la arranca: el lector puede
  estar precisamente quitándola.
- **Controles:** el altavoz de la barra la silencia y la devuelve con un
  toque. En «Opciones de lectura»: el interruptor **Sonido** (activa o
  desactiva la música; desactivada, ni siquiera se descarga), el botón de
  silencio y el **volumen de 1 a 10**. Por defecto, sonido activado a
  volumen **3**. Todo se recuerda entre visitas.
- **Volumen:** la escala es perceptual (ganancia = (v/10)²: cada paso
  suena igual de mayor). Pasa por Web Audio y no por el volumen del
  elemento de audio, porque en iPhone y iPad ese no funciona. Los
  cambios se hacen con fundidos cortos, nunca de golpe.
- **Pestaña oculta o móvil bloqueado:** la música se pausa y sigue al
  volver.

El código está en `hooks/useSoundtrack.js`.

### Marcador de lectura

Una cinta nace del lomo y cae entre las dos páginas, como la de un
libro de verdad. Funciona de dos maneras, a elección del lector:

- **Automático** (por defecto): la cinta sigue la lectura y queda
  siempre en la última página leída. El botón del marcador lleva una
  «A» y, al pulsarlo, abre las opciones para poder cambiar de modo.
- **Manual**: la cinta solo está donde el lector la pone, con el botón
  del marcador de la barra.

En los dos modos, al volver al libro se ofrece continuar desde la cinta
(«Tu marcador está en la página 26 · Carta VI»). Las dos posiciones se
guardan por separado: cambiar de modo no borra la cinta manual.

La cinta sigue la **lectura**, no las consultas: visitar el glosario o
la galería no la mueve. Desde allí, la cinta asoma entre las páginas y
devuelve al texto con un clic.

### Anclas: no perder el sitio al repaginar

Al cambiar el tamaño de letra o de ventana el libro se repagina, y la
doble página 12 ya no contiene lo mismo. Por eso los puntos que hay que
recordar —dónde está leyendo el lector, la cinta, el punto al que vuelve
«Volver a la lectura»— no se guardan como número de página sino como
**ancla**: el contenido con que empieza esa página, `[bloque,
carácter]` (`anchors.js`). Tras repaginar, el lector salta sin
animación a la doble página que contiene su ancla, como hacen los
lectores de libros electrónicos: conserva lo que abre la página.

### Remisiones entre notas

Cuando una nota dice «véase la nota 11 de la Carta V», el lector lo
detecta y lo convierte en un enlace. Al pulsarlo, **esa nota se despliega
ahí mismo**, sangrada y con tinte propio, encabezada por su procedencia.
El lector no se mueve de donde está.

Se reconocen las variantes habituales: «véase nota N de la Carta X»,
«véase la nota N…», «véase en la nota N…». El componente que lo resuelve
es `NoteBody.jsx`.

### Enfoque de notas

Al pulsar una llamada de nota, el panel se abre, se desplaza hasta esa
nota y la resalta mientras difumina las demás durante cinco segundos.

> Las notas del lector están desactivadas a la espera de definir cómo
> deben funcionar. El código del hook `useNotes.js` sigue disponible.

---

## 8. Pantallas y orientación

### Qué vista se usa

La vista no depende del tipo de aparato sino del **espacio**, y la
orientación forma parte de la decisión (`hooks/useLayout.js`):

| Pantalla | Vista |
|---|---|
| Horizontal, al menos 900 × 520 px (ordenador, tableta en horizontal) | doble página |
| Vertical (móvil, tableta) | una página por vista |
| Horizontal pero baja (móvil en horizontal) | una página por vista, de ancho de línea cómodo |

Los umbrales están en `SPREAD_MIN`, en ese mismo archivo.

`useLayout` publica tres atributos en `<html>`, y el CSS los lee en vez
de repetir la decisión con sus propios cortes de ancho:

```
data-layout       spread | single
data-orientation  landscape | portrait
data-pointer      fine (ratón) | coarse (dedo)
```

Los `@media` de ancho que quedan solo ajustan tipografía y márgenes; el
de alto (`max-height: 500px` en horizontal) compacta las pantallas
apaisadas bajas: franjas de cabecera y pie más finas, barra más baja y
portada compacta.

### Página única

En página única el paginador mide sobre una página patrón que ocupa la
vista entera, ya no rellena con páginas en blanco para la paridad, y cada
página es una vista. La cabecera y el pie siguen la paridad del folio, así
que lo declarado para verso y recto en `chrome.js` se respeta. El libro se
estrecha a un máximo de 640 px de ancho, para que la línea se lea bien
también en tableta.

Al **girar** el aparato el libro se repagina y el lector sigue donde
estaba, gracias a las anclas.

### Dedo

En pantallas táctiles se pasa página **deslizando** o **tocando el borde**
de la página (el cuarto izquierdo retrocede, el cuarto derecho avanza).
Tocar algo que ya hace algo —una llamada de nota, un término, una nota
integrada, una imagen, la cinta— no pasa página. Las flechas se ocultan.

### Notas, barra y pantalla completa

- **Notas al margen en vertical:** hoja que sube desde abajo, hasta dos
  tercios de la pantalla, y deja a la vista la llamada de nota. Se cierra
  tocando fuera o deslizándola hacia abajo. La pestaña «Notas» pasa a ser
  una píldora abajo a la derecha.
- **Barra superior en pantallas estrechas:** la indicación central se
  abrevia («Carta II»; la posición exacta sigue en el pie), «Volver a la
  lectura» pasa a «Volver», y cuando está ese botón la indicación central
  cede su sitio.
- **Pantalla completa:** el botón solo aparece si el navegador la admite
  (en iPhone no).
- **Altura real de la ventana:** se usa `100dvh`, que en móvil descuenta
  la barra de direcciones del navegador.

### Notas completas en pantallas pequeñas

- Una nota que no cabe en una página ni con la imagen a su mínimo
  continúa en la siguiente («Nota · continúa»), con el título en una
  línea discreta. En la primera página, el texto llena la primera
  columna antes de pasar a la segunda.
- Si un párrafo no cabe ni solo, se parte por un espacio, dejando al
  menos un par de líneas en la página siguiente.
- Si la cabecera de la nota (imagen, pie y título) no deja sitio para
  unas líneas de texto, la primera página lleva solo la cabecera.

### Cómo se verifica

El libro se recorre entero en nueve configuraciones: escritorio a
1280×800, 1366×768, 1500×940 y 1920×1080; móvil en vertical y en
horizontal; Android; y tableta en vertical y en horizontal.
En cada una se comprueba que ninguna página desborda, ni hacia abajo ni
hacia los lados (columnas de las notas), y se calculan dos **huellas**
—todo el texto corrido de las cartas, y todo el de las notas completas,
sin espacios—. Van por separado porque las notas flotan y su posición
respecto al texto cambia con la pantalla. Las dos huellas tienen que ser
idénticas en todas las configuraciones: es la garantía de que al
repaginar no se pierde ni se duplica nada.

También se buscan **huecos**: páginas de texto que no acaban una carta
y no llegan al pie. Se cuenta cuántas se han cuadrado, con qué
interlineado y qué separación máximos, y las que quedan deben tener uno
de los motivos de arriba.

Además se comprueban en cada una la portada (modo, recorte y que el
botón no tape el autor), las dobles páginas (sin lomo, folios, pantalla
completa) y el carrusel: que pasa solo cada 3 s, que una flecha lo
detiene, que al volver arranca de nuevo, que con la opción desactivada
no pasa y que la pantalla completa recorre sus fotos sin pasar página
por detrás.

---

## 9. Decisiones vigentes

- **Las notas se conservan todas.** El impreso recortó unas 60 por
  espacio; en digital se mantienen y las no impresas se marcan
  `inPrint: false`.
- **La paginación se calcula por lo que cabe**, no por la del PDF, y la
  numeración es propia: la del PDF no se arrastra.
- **El texto manda sobre el bloque.** Antes que dejar un hueco al pie,
  el párrafo se parte, siempre con dos líneas como mínimo a cada lado.
- **El texto llena la caja**: notas completas e imágenes a doble página
  flotan y nunca dejan una página a medias; las páginas que no acaban
  carta se cuadran al pie (interlineado hasta +3 %, y separación entre
  bloques).
- **Las imágenes no se deforman ni se recortan nunca**, ni se amplían
  por encima de su resolución. Se reducen lo necesario para caber en la
  caja; la norma es la del visor ampliado. La única excepción posible es
  la doble página con `fit: 'cover'`, que este libro no usa, y el
  recorte mínimo de la portada ilustrada, limitado a su fondo (`bleed`).
- **Las imágenes a doble página ignoran el lomo**: se ven continuas, sin
  interrupción, y se amplían a pantalla completa al pulsarlas.
- **Los carruseles pasan solos** (3 s por foto) salvo que el lector lo
  desactive; pulsar una flecha los detiene en esa doble página.
- **Las notas completas caben en una página** siempre que la pantalla lo
  permite, con la imagen tan grande como deje el texto.
- **La música suena por defecto, baja (3 de 10)**, desde el primer gesto
  de lectura, y se silencia con un toque.
- **Las preferencias de lectura son de la persona**, no del libro, y el
  marcador es automático salvo que el lector elija lo contrario.
- **Glosario y galería van al final**, en el orden de las cartas, con
  una etiqueta que indica la procedencia de cada entrada. Se paginan
  midiendo, como todo el libro, y no llevan folio: en su pie va el
  nombre de la sección y la página dentro de ella («Glosario · 2/7»),
  declarado en `chrome.js`. La galería, además, lleva en la cabecera la
  carta de sus imágenes (`chrome.gallery`).

---

## 10. Pendiente

- **Las entradas del glosario no se parten entre páginas.** Una entrada
  larga que no cabe al pie pasa entera a la siguiente y deja un hueco de
  unas pocas líneas. Es la práctica habitual en glosarios cortos; si se
  prefiere llenar la caja, se puede partir la definición con el mismo
  mecanismo que los párrafos.
- **Carta VII** está extraída solo del PDF, a la espera de su DOCX: sus
  notas están incompletas (3 de las 5 que cita el texto).
- Un pie de foto del original trae un paréntesis sin cerrar
  —«Alexandre Bida (1823-1895.»—; se ha respetado tal cual.
- **Sonido al pasar página:** falta el archivo
  `public/audio/page-turn.mp3` (ver «Opciones de lectura»).
- **Resolución de la portada y de las imágenes a doble página.** La
  maqueta de la portada mide 1024×1536 px; la doble página de la Carta
  VI, 1127×975; las fotos del carrusel, entre 928×694 (el proscynema) y
  1404×960. En una doble página de escritorio se muestran a unos
  1100 px de ancho, y en pantallas de alta densidad (Retina) se ven algo
  blandas. Para producción conviene entregarlas al menos al doble:
  2048×3072 la portada y unos 2300 px de ancho las de doble página.
- **Portada con zona de seguridad.** Con la maqueta actual, la portada
  solo llena la página en pantallas con página alta (1500×940,
  1920×1080); en el resto va como lámina montada. Una versión con fondo
  de sobra alrededor de los textos la llenaría en todas (ver «Portada»).
- **Pies del carrusel** tomados del álbum, sin las letras de llamada de
  nota. El del segundo pilono trae «Evergertes» (por Evergetes) en el
  original; se ha respetado.
- **Masterización de la música.** «Flauta · intro y percusión» está
  masterizada muy fuerte (−10,7 LUFS) y sus picos llegan a +0,3 dBFS, es
  decir, satura. Para la web conviene una versión normalizada a unos
  −16 LUFS con picos por debajo de −1 dBTP. Con ella, el volumen 3
  seguiría siendo bajo y los saltos de un paso serían más finos.
- **El sello de la maqueta dice «Linotipo Ediciones»**; en el resto del
  libro es «Ediciones Linotipo».
