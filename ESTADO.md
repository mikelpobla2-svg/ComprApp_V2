# Estado de ComprApp

Actualizado el 31-12-2026. Máximo una página.

## Versiones

| | Versión | Dónde |
|---|---|---|
| Publicada | 1.6 | Rama `main` y etiqueta `v1.6`, desde el 30-12-2026. Comprobado: la web sirve justo ese código. <https://mikelpobla2-svg.github.io/ComprApp_V2/> |
| Anteriores | 1.5, 1.4, 1.3, 1.2 y 1.1 | Etiquetas `v1.5` (punto de vuelta antes de compartir la casa), `v1.4`, `v1.3`, `v1.2` y `v1.1` |
| En curso | Sin número | Rama `desarrollo`, también en GitHub. Ahora no tiene cambios de la app sin publicar. Subirla no cambia la app publicada, que sale de `main` |
| Casi lista (falta la clave) | Sin número | Rama `fase-4-casa`, solo en este ordenador. Lleva «Compartir mi casa» activado. Ver «Fase 5» |

## Pendiente de publicar

Cada cambio se apunta aquí; el número de versión se pone solo al publicar. Para la próxima, la 1.7:

- **Compartir mi casa** (opcional): cuenta, casa, invitaciones, y productos, lista, compras, gastos y fotos iguales para todos, también sin conexión.
- Contraseña de al menos 10 letras o números.
- Ayuda y README: qué se guarda en internet, dónde y quién lo ve.
- Guardar un producto pone «Guardando…», y añadirlo otra vez mientras tanto pregunta.

## Fase 5: activar «Compartir mi casa» (rama `fase-4-casa`)

- **Hecho**: `js/config.js` apunta al proyecto definitivo, `comprapp-compartida`. La web de prueba sigue en `comprapp-prueba` y las pruebas no llegan al definitivo.
- **FALTA LA CLAVE**: `apiKey` llegó tapada con puntos. No publicar sin ponerla y volver a pasar `preparar.ps1`.
- **Probado** con datos inventados y simuladores (`probar-casa.mjs --actualizar`): de la 1.6 a esta, datos idénticos; sin cuenta, guarda lo mismo que la 1.6, también sin conexión; si Firebase no carga, abre y guarda; tras compartir, la 1.6 enseña lo propio intacto.
- **Antes de que alguien lo use, en `comprapp-compartida`** (lo hace el usuario): reglas publicadas, «Correo y contraseña» activado, contraseña mínima de 10 y su correo en `puedenCrear`.

## Fase 4, parte 1: cuenta, casa e invitaciones (rama `fase-4-casa`)

- **Hecho**: «Compartir mi casa» en Opciones: cuenta, crear casa, invitar con código, entrar, quitar, pasar el cargo, salir y borrar. Activado desde la fase 5.
- **Web de prueba**: carpeta `comprapp-casa-prueba`, para `https://comprapp-casa.github.io/prueba/`. La genera `herramientas/web-de-prueba.ps1`. Subida el 30-12-2026 (`4c4160f`). Cada subida, solo cuando diga «sube la prueba». Lleva `comprobar.html`, para ver que una casa no entra en otra.
- **Probado en el ordenador**, con simuladores y personas inventadas: 100 pruebas de la app, 93 de las reglas y 33 pasos del recorrido con tres navegadores (`herramientas/probar-casa.mjs`).
- **Probado por el usuario** en la web de prueba, con un PC y un móvil: va bien.
- **Por decidir**: si falla la red, Firebase pide una imagen vacía a `www.google.com` para saber si hay internet. No lleva datos.

## Fase 4, parte 2: compartir los datos (rama `fase-4-casa`)

- **Hecho**: productos, lista, compras, gastos, lo tirado, categorías, pasillos y fotos, iguales para toda la casa y también sin conexión. Lo de cada uno queda aparte y vuelve al salir.
- **Arreglado tras probarlo en un PC y un móvil**:
  - Guardar un producto pone «Guardando…», y añadirlo otra vez mientras tanto pregunta «Ya tienes… aquí». Por qué tardó tanto no se sabe: en el PC no se repite.
  - Si uno mueve unidades y otro gasta esas mismas, avisa hasta tocar «Entendido» en el móvil cuyo cambio llega el último. No corrige nada.
  - Con wifi pero sin internet ya no pone «Al día». Tarda hasta 40 segundos en notarlo, sin gastar lecturas.
- **Probado con simuladores e inventado**: 28 pruebas (`probar-casa.mjs --datos`): dos móviles, sin conexión, respuestas perdidas, al azar, salir, cortes a la mitad.
- **Probado por el usuario** en un PC y un móvil: va bien. La web de prueba lleva los tres arreglos: subida el 31-12-2026 (`6b06349`) y comprobada, lo publicado es idéntico.
- **Límites conocidos**: si dos cambian lo mismo sin conexión, mover unidades que otro ya gastó las cuenta de más (ahora avisa; los dos móviles tienen que estar actualizados). Y un cambio cuya respuesta se pierde podría repetirse si, antes de reintentar, ese producto recibe 30 cambios más o alguien lo borra.

## Hecho en la 1.6

- **Un cambio no pisa a otro y «Deshacer» deshace solo lo suyo** (fallos 11 y 13). Es la fase 3: solo local, sin internet ni cuentas.

Probado en el ordenador: 95 pruebas automáticas, dos ventanas de verdad, fallo a mitad de un ticket, y la copia real de ida y vuelta con la 1.5 (98 productos, 53 fotos, 3 compras; idéntica). El usuario la ha probado y va bien.

## Hecho en la 1.5

- **«Se ha acabado» por secciones** (hecho): en la lista, sigue las mismas secciones y el mismo orden que «Por comprar», también al cambiarlo en Opciones. Probado en el ordenador con productos inventados; falta en un móvil.
- **Lista** (fallo 9): «leche, pan, huevos» son tres; «dos tomates» y «100 huevos», cantidades; «tomate» usa «Tomates» si ya existe. Las medidas («100 g de jamón») se quedan como texto.
- **Fechas** (8): caducidad, de 5 años atrás a 10 adelante; duración, de 1 a 3650 días.
- **Cantidades y precios** (7): máximo 999 unidades y 1000 € por producto. Lo ya guardado que se pase se respeta.
- **Respuesta de la IA** (10): admite numeración, cursiva y cabecera; lo dudoso sale en el repaso como línea sin entender.
- **Códigos** (12): los QR y DataMatrix GS1 dan producto y caducidad confirmada, sin conectarse. Una web no se guarda como código. A mano valen los códigos internos de tienda (hasta 11 cifras; con 12 o más se exige el dígito de control). Los guardados como «EAN-…» pierden el prefijo.

Probado en el ordenador: 90 pruebas automáticas y, con la copia real del usuario (98 productos, 3 compras; solo cambia el código «EAN-»), la lista, los límites, un ticket y QR inventados ante una cámara simulada. Falta en un móvil.

## Hecho en la 1.4

- **Compra entera de una vez**: botón «Copiar» con el texto para la IA, y su respuesta trae productos, precios, sitio, fechas de envases, dudas y total. Un solo repaso, con lo dudoso arriba, y se guarda con un toque. Avisa si no cuadra el total o si falta algo. Lo pegado se conserva hasta guardar.
- **Fechas orientativas** para todo lo de nevera y despensa, con su fiabilidad (alta, media, baja o confirmada). Congelador y hogar, sin fecha. Del congelador a la nevera, 1 día.
- **Aprende** el nombre, el sitio y los días que se corrigen.
- **A peso**: entra como 1, sin preguntar las piezas.
- **Bolsa del súper**: cuenta en Gastos, para que coincida con el ticket, y no entra en casa.
- **Precio**: es lo pagado en total por el producto. Cambiar las unidades de casa no lo toca, ni los gastos.

Probado en el ordenador: 81 pruebas automáticas y, en pantalla de tamaño móvil, tres tickets inventados (normal, dudoso y mal pegado) y una copia antigua inventada. Falta en un móvil y con una IA real.

## Hecho en la 1.3 y la 1.2

- 1.3: el aviso de «Deshacer» se quita deslizándolo a los lados. 1.2: los 6 fallos graves de `INFORME-FALLOS.md` y «Volver a cerrar».

## Falta

- Diseño: se empezará de cero (ver Decisiones).
- Del informe de fallos queda, por decisión del usuario, el 14 (botones pequeños).
- Total negativo en un ticket (descuentos mayores que la compra): la 1.2 no dejaba guardarlo. Desde la 1.4 avisa, pero deja, porque «Guardar» está siempre activo. Decidir si se vuelve a impedir.
- **Probar en el móvil un QR real con caducidad**: hasta ahora, solo QR inventados con una cámara simulada.
- Probar en un móvil la 1.6, el resto de la 1.5, y la 1.2, la 1.3 y la 1.4. En la 1.4, lo primero: ticket de Mercadona y de Alcampo con una IA real, fotos de envases, un ticket largo y ver si recuerda lo corregido.

## Decisiones

- **Compartir la casa por internet**: desde el 30-12-2026 se prepara ComprApp para ello. La etiqueta `v1.5` es el punto de vuelta, anterior a estos cambios. La fase 3 es solo local; lo online empieza en la fase 4.
- **Un solo repositorio**: las mejoras se prueban en `desarrollo` y se publican desde `main`. Compartir será opcional; sin activarlo, la app debe seguir funcionando en local y sin cuenta.
- **Si se abandona lo online**: se vuelve a publicar el código de `v1.5`, o el de la última versión solo local, con un número nuevo y sin borrar el historial.
- **Diseño: de cero.** El usuario borró a propósito la carpeta `propuestas-diseno`; no hay que recuperarla ni partir de aquellas propuestas.
- Tabla de caducidades: aprobada por el usuario el 29-12-2026 (yogur, 14 días). Fuentes en `js/datos/caducidades.js`; son de Estados Unidos.
- Descartado por ahora: repetir la compra habitual y presupuesto mensual.
- Idea futura: usar un mini PC como servidor para compartir la casa, hacia mediados de enero de 2027. Hablar antes cómo se accede desde fuera de casa y las copias.
- Las decisiones técnicas están en `CLAUDE.md`.

## Sin probar

- Un móvil de verdad: sobre todo el botón Atrás de Android; también cámara, linterna, instalación, compartir y deslizar.
- iPhone/Safari y Firefox.
- Una IA real leyendo un ticket de Mercadona o Alcampo, y fotos de envases, con el formato nuevo.
- El lector propio de Android (`BarcodeDetector`) y los QR y DataMatrix de envases reales.
- Una copia real de Nevera.
