# Estado de ComprApp

Actualizado el 30-12-2026. Máximo una página.

## Versiones

| | Versión | Dónde |
|---|---|---|
| Publicada | 1.4 | Rama `main` y etiqueta `v1.4`, desde el 29-12-2026. Comprobado: la web sirve justo ese código. <https://mikelpobla2-svg.github.io/ComprApp_V2/> |
| Anteriores | 1.3, 1.2 y 1.1 | Etiquetas `v1.3`, `v1.2` y `v1.1` |
| En curso | Sin número | Rama `desarrollo`, también en GitHub, con lo de «Pendiente de publicar». Subirla no cambia la app publicada, que sale de `main` |

## Pendiente de publicar (1.5)

- **«Se ha acabado» por secciones** (hecho): en la lista, sigue las mismas secciones y el mismo orden que «Por comprar», también al cambiarlo en Opciones. Probado en el ordenador con productos inventados; falta en un móvil.

Cada cambio se apunta aquí; el número de versión se pone solo al publicar. La próxima será la 1.5.

## Hecho en la 1.4

- **Compra entera de una vez**: botón «Copiar» con el texto para la IA, y su respuesta trae productos, precios, sitio, fechas de envases, dudas y total. Un solo repaso, con lo dudoso arriba, y se guarda con un toque. Avisa si no cuadra el total o si falta algo. Lo pegado se conserva hasta guardar.
- **Fechas orientativas** para todo lo de nevera y despensa, con su fiabilidad (alta, media, baja o confirmada). Congelador y hogar, sin fecha. Del congelador a la nevera, 1 día.
- **Aprende** el nombre, el sitio y los días que se corrigen.
- **A peso**: entra como 1, sin preguntar las piezas.
- **Bolsa del súper**: cuenta en Gastos, para que coincida con el ticket, y no entra en casa.
- **Precio**: es lo pagado en total por el producto. Cambiar las unidades de casa no lo toca, ni los gastos.

Probado en el ordenador: 81 pruebas automáticas y, en pantalla de tamaño móvil, tres tickets inventados (normal, dudoso y mal pegado) y una copia antigua inventada. Falta en un móvil y con una IA real.

## Hecho en la 1.3

- El aviso de «Deshacer» se quita deslizándolo a los lados. El de versión nueva no: espera a sus botones. Probado en el ordenador; falta en un móvil.

## Hecho en la 1.2

- Corregidos los 6 fallos graves de `INFORME-FALLOS.md`: salir sin guardar, compras repetidas, precios que desaparecían, copias con datos raros, productos confundidos con el total, importes y fechas imposibles.
- «Volver a cerrar» un producto abierto.
- Limpieza de código sin uso.

## Falta

- Elegir diseño (ver Decisiones).
- Los fallos menos graves del informe. Comprobados el 30-12-2026 con datos inventados: siguen todos menos «Deshacer», que en uso normal ya va bien. Falta que el usuario decida cuáles se arreglan:
  - Medios: cantidades disparatadas, fechas disparatadas, lista que no entiende cómo se escribe, respuestas de la IA con adornos (en parte), códigos que no son de producto.
  - Leves: el producto cambia mientras se edita (solo con la app abierta en dos ventanas), botones pequeños.
  - La 1.4 ya quita las negritas de la respuesta de la IA; faltan las líneas numeradas.
- Total negativo en un ticket (descuentos mayores que la compra): la 1.2 no dejaba guardarlo. Desde la 1.4 avisa, pero deja, porque «Guardar» está siempre activo. Decidir si se vuelve a impedir.
- Probar en un móvil la 1.2, la 1.3 y la 1.4. En la 1.4, lo primero: ticket de Mercadona y de Alcampo con una IA real, fotos de envases, un ticket largo y ver si recuerda lo corregido.

## Decisiones

- **Diseño: sin elegir.** Hay 3 propuestas en `ComprApp\propuestas-diseno` (fuera de este repositorio): Casa 3D, Con peso y Madurez.
- Tabla de caducidades: aprobada por el usuario el 29-12-2026 (yogur, 14 días). Fuentes en `js/datos/caducidades.js`; son de Estados Unidos.
- Descartado por ahora: repetir la compra habitual y presupuesto mensual.
- Idea futura: usar un mini PC como servidor para compartir la casa, hacia mediados de enero de 2027. Hablar antes cómo se accede desde fuera de casa y las copias.
- Las decisiones técnicas están en `CLAUDE.md`.

## Sin probar

- Un móvil de verdad: sobre todo el botón Atrás de Android; también cámara, linterna, instalación, compartir y deslizar.
- iPhone/Safari y Firefox.
- Una IA real leyendo un ticket de Mercadona o Alcampo, y fotos de envases, con el formato nuevo.
- El lector propio de Android (`BarcodeDetector`) y los QR GS1 con cámara.
- Una copia real de Nevera.
