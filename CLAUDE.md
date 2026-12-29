# ComprApp: contexto para continuar

Lee también `README.md`. Habla con el usuario **en español y sin tecnicismos**.

## Reglas del usuario

- Sé crítico y objetivo. Si me equivoco, dilo y explica por qué. Sin halagos.
- No inventes. Si no lo sabes o no lo has verificado, dilo.
- Respuestas breves; extiéndete solo si hace falta.
- Propón la solución óptima, no la primera que funcione.
- Lee solo los archivos necesarios.
- **Al empezar**, lee `ESTADO.md`.
- **Al terminar cada tarea**, actualiza `ESTADO.md`. Que sea breve: una página como máximo.
- Al terminar y probar cada tarea, haz siempre un commit con un mensaje claro, sin que te lo pida.
- Los cambios grandes o de prueba van en una rama aparte, nunca directamente en `main`.
- Cuando diga «sube», haz push de la rama actual. No la pases a `main`.
- **Un cambio no es una versión.** Cada cambio se guarda con su commit para llevar el seguimiento, y se sube a GitHub solo cuando diga «sube»; en ningún caso se toca `VERSION` ni `NOVEDADES`, ni se crean etiquetas. Los cambios se van apuntando en `ESTADO.md`, en «Pendiente de publicar».
- **Solo «publica» crea una versión**, que reúne todos los cambios acumulados desde la anterior y sube un único punto (1.2 → 1.3), sean cuantos sean. Hasta entonces, no llamarlos «versión 1.X» en commits ni en conversación.
- Cuando diga «publica», pásala a `main`, sube el número de versión con sus novedades, crea la etiqueta (v1.2, v1.3...) y súbelo todo, etiqueta incluida.
- Nunca borres ni reescribas el historial, ni uses `push --force`.
- **Al escribir o cambiar código**, usa la skill `ponytail`.
- **Para archivos o salidas largas que solo haya que consultar**, usa las herramientas de context-mode.
- La carpeta de la app antigua (`../nevera-7k2q-main`) es la única copia: **solo lectura**.
- El repositorio de GitHub lo crea el usuario.
- Consultar antes de añadir algo que exija pagar, crear cuentas o enviar datos a un servidor.
- Sin contraseñas, claves, datos personales ni copias de seguridad en el repositorio.
- **Al publicar, nunca antes**: `VERSION` un punto más que la última publicada y sus notas en `NOVEDADES` (`js/ayuda.js`), en lenguaje llano. Se enseñan una vez; tras «Entendido» no vuelven a salir.
- En casa se cuentan unidades y los nombres no llevan «pack». El nombre del ticket sí puede llevarlo.
- No pedirle que borre Nevera hasta que haya comprobado sus datos en ComprApp.

## Decisiones

- **HTML, CSS y JavaScript sin compilar ni dependencias que instalar.** Nevera se perdió porque solo quedaba el resultado compilado; aquí lo publicado *es* el código fuente. No añadir frameworks ni un paso de compilación sin hablarlo.
- **Rutas siempre relativas**: GitHub Pages sirve la app en una subcarpeta.
- **Nevera y ComprApp comparten origen** (`usuario.github.io`). Por eso la base de datos se llama `comprapp`, las cachés empiezan por `comprapp-` y `sw.js` solo borra las suyas. Nunca escribir en la base `nevera`.
- **Los campos de producto conservan los nombres de Nevera** (`quantity`, `lots`, `opened`…) para que sus copias se importen sin traducir.
- **La IA va por copiar y pegar**: sin claves ni servidores. El formato del ticket es `cantidad | nombre | precio | unidades que trae | nombre claro`; las tres últimas columnas pueden faltar.
- **Packs**: en la compra, `qty` y `price` son los del ticket y `units`, lo que trae cada uno (sin `units`, 1). En el producto, `quantity` y `price` son siempre por unidad. `packs` guarda, por nombre de ticket, cuántas trae: manda sobre lo que diga la IA.
- **Descuentos**: línea propia de la compra con `discount: true` y `price` negativo. Restan del total, no del precio de ningún producto.
- **Peso**: el usuario decidió dejarlo como está. Las piezas a peso se cuentan con «Trae» (1 × 1,85 €, trae 3). Con `varies` en el producto («Cambia cada vez»), el ticket no propone número y obliga a ponerlo.
- **Aviso de versión nueva**: se busca al abrir y al volver a la app, y se queda hasta tocar «Actualizar» o «Luego».
- **Corregir una compra no toca lo que hay en casa**, solo el gasto y, si el producto seguía con ese precio, su precio.
- **Colores con `light-dark()`** en `css/base.css`. Necesita navegadores de mediados de 2024 en adelante.

## Cómo está hecho

| Carpeta | Qué hay |
|---|---|
| `js/datos/modelo.js` | Reglas puras (sumar, gastar, abrir, mover, lista). Nunca modifican el objeto recibido. |
| `js/datos/estado.js` | Datos en memoria y `aplicar(cambios)`: guarda todo o nada y devuelve cómo deshacerlo. |
| `js/datos/bd.js`, `copia.js` | IndexedDB; copias, importación y lectura de Nevera. |
| `js/acciones.js` | Lo que hace el usuario: guarda, avisa y ofrece Deshacer. |
| `js/pantallas/` | Una función por pantalla que devuelve título y contenido. `app.js` la repinta al cambiar algo. |
| `js/dialogos/` | Ventanas: producto, mover, escanear, ticket, varios, reparto, corregir compra, novedades. `linea.js` son los campos comunes de una línea de compra. |
| `js/servicios/` | Cámara, códigos GS1, catálogos, fotos, compartir, textos para la IA. |
| `js/util/` | `h()` crea elementos (el texto nunca se interpreta como HTML), ventanas, fechas, texto. |
| `css/cocina.css`, `cocina-dibujo.js` | La cocina de inicio, recuperada de Nevera. |

Todo cambio de datos pasa por `aplicar()` o `hacer()`. Las fechas son textos `AAAA-MM-DD`.

**Antes de cada commit**: `herramientas/preparar.ps1`. Genera `sw-archivos.js`; sin él los móviles siguen con la versión anterior.

## Diferencias con Nevera

Deshacer en todo, tema claro/oscuro, lista por pasillos, modo compra, «Quiero tener», «Lo he tirado», importar tickets con varias líneas del mismo producto, copia de seguridad comprobada y reversible. Lo escrito a mano en la lista entra en casa al guardar la compra (en Nevera se perdía).

## Estado (29-12-2026): 1.2 publicada

Publicada en <https://mikelpobla2-svg.github.io/ComprApp_V2/>. Se publica solo cuando el usuario dice «publica».

**Comprobado en la 1.2** (corrige los seis fallos graves de `INFORME-FALLOS.md` y añade «Volver a cerrar»)
- En Chrome real, 26 pasos: salir con algo a medias (✕, Cancelar, Atrás, Escape), ticket repetido o de una compra ya apuntada, precios, fechas e importes imposibles, volver a cerrar.
- Actualizar de 1.1 a 1.2 sin perder datos, y 58 pruebas de lógica.
- El resto del informe sigue sin corregir. Atrás en un Android real está **sin comprobar**.

**Comprobado en la 1.1**
- Ticket con packs, corrección de una compra mal contada, precio raro, producto en dos sitios, deshacer.
- Unir un código a un pack y nombre del catálogo, con respuestas simuladas del catálogo.
- En Chrome real: actualizar de 1.0 a 1.1 sin perder datos, novedades una sola vez, sin conexión, y escaneo seguido con cámara simulada (un código quieto delante cuenta una vez).
- Que una IA real respete el formato nuevo del ticket está **sin comprobar**.

**Comprobado en la 1.0**
- 35 pruebas (49 desde la 1.1) de lógica en `/pruebas/`.
- Todas las pantallas a 320 y 375 px, y varias también en oscuro.
- Añadir, abrir, tirar, mover, apuntar, modo compra, ticket, varios, categorías, deshacer.
- Copia de ida y vuelta idéntica. Importación desde una base de Nevera con datos inventados, sin modificarla.
- Chrome real: instalable, sin conexión, actualización sin perder datos y escaneo de un EAN-13 con cámara simulada.

**Sin comprobar**
- Un móvil de verdad: cámara, linterna, instalación, menú compartir y deslizar con el dedo.
- iPhone/Safari y Firefox.
- El lector propio de Android (`BarcodeDetector`) y los QR GS1 con cámara (su interpretación sí tiene pruebas).
- Una copia real de Nevera.

## Ideas pendientes

- Compartir la casa entre varias personas: el usuario quiere hacerlo hacia mediados de enero de 2027 con un mini PC propio como servidor. Hablar antes cómo se accede desde fuera de casa y las copias.

- Descartado por ahora: repetir la compra habitual y presupuesto mensual.
