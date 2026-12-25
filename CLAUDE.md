# ComprApp: contexto para continuar

Lee también `README.md`. Habla con el usuario **en español y sin tecnicismos**.

## Reglas del usuario

- La carpeta de la app antigua (`../nevera-7k2q-main`) es la única copia: **solo lectura**.
- No subir ni publicar nada sin preguntar. El repositorio de GitHub lo crea el usuario.
- Consultar antes de añadir algo que exija pagar, crear cuentas o enviar datos a un servidor.
- Sin contraseñas, claves, datos personales ni copias de seguridad en el repositorio.
- No pedirle que borre Nevera hasta que haya comprobado sus datos en ComprApp.

## Decisiones

- **HTML, CSS y JavaScript sin compilar ni dependencias que instalar.** Nevera se perdió porque solo quedaba el resultado compilado; aquí lo publicado *es* el código fuente. No añadir frameworks ni un paso de compilación sin hablarlo.
- **Rutas siempre relativas**: GitHub Pages sirve la app en una subcarpeta.
- **Nevera y ComprApp comparten origen** (`usuario.github.io`). Por eso la base de datos se llama `comprapp`, las cachés empiezan por `comprapp-` y `sw.js` solo borra las suyas. Nunca escribir en la base `nevera`.
- **Los campos de producto conservan los nombres de Nevera** (`quantity`, `lots`, `opened`…) para que sus copias se importen sin traducir.
- **La IA va por copiar y pegar**: sin claves ni servidores. El formato es `cantidad | nombre | precio`.
- **Colores con `light-dark()`** en `css/base.css`. Necesita navegadores de mediados de 2024 en adelante.

## Cómo está hecho

| Carpeta | Qué hay |
|---|---|
| `js/datos/modelo.js` | Reglas puras (sumar, gastar, abrir, mover, lista). Nunca modifican el objeto recibido. |
| `js/datos/estado.js` | Datos en memoria y `aplicar(cambios)`: guarda todo o nada y devuelve cómo deshacerlo. |
| `js/datos/bd.js`, `copia.js` | IndexedDB; copias, importación y lectura de Nevera. |
| `js/acciones.js` | Lo que hace el usuario: guarda, avisa y ofrece Deshacer. |
| `js/pantallas/` | Una función por pantalla que devuelve título y contenido. `app.js` la repinta al cambiar algo. |
| `js/dialogos/` | Ventanas: producto, mover, escanear, ticket, varios, reparto. |
| `js/servicios/` | Cámara, códigos GS1, catálogos, fotos, compartir, textos para la IA. |
| `js/util/` | `h()` crea elementos (el texto nunca se interpreta como HTML), ventanas, fechas, texto. |
| `css/cocina.css`, `cocina-dibujo.js` | La cocina de inicio, recuperada de Nevera. |

Todo cambio de datos pasa por `aplicar()` o `hacer()`. Las fechas son textos `AAAA-MM-DD`.

**Antes de cada commit**: `herramientas/preparar.ps1`. Genera `sw-archivos.js`; sin él los móviles siguen con la versión anterior.

## Diferencias con Nevera

Deshacer en todo, tema claro/oscuro, lista por pasillos, modo compra, «Quiero tener», «Lo he tirado», importar tickets con varias líneas del mismo producto, copia de seguridad comprobada y reversible. Lo escrito a mano en la lista entra en casa al guardar la compra (en Nevera se perdía).

## Estado (25-12-2026): versión 1.0, sin publicar

**Comprobado**
- 35 pruebas de lógica en `/pruebas/`.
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

- Compartir la casa entre varias personas: necesita servidor o cuentas, hay que consultarlo.
