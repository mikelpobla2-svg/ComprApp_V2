# ComprApp: contexto para continuar

Lee también `README.md`. Habla con el usuario **en español y sin tecnicismos**.

## Reglas del usuario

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
- **La IA va por copiar y pegar**: sin claves ni servidores. El formato del ticket es `cantidad | nombre | precio | unidades que trae | nombre claro | sitio | fecha del envase | duda`, más las líneas `FECHA | …` y `TOTAL | …`. Desde el precio, todo puede faltar: las respuestas antiguas siguen valiendo.
- **Repaso del ticket**: lo dudoso arriba y Guardar siempre activo. Un producto solo parecido entra como nuevo y dudoso; nunca se une solo. La única pregunta es si la compra está repetida.
- **Caducidades** (`js/datos/caducidades.js`): tabla revisada por el usuario; no cambiar los días sin preguntarle. Cuentan desde la compra. En el lote, `approx` es orientativa (nunca dice «caducado») y sin él, confirmada. En congelador y hogar no hay fecha; al descongelar, 1 día y fiabilidad baja (`rel`).
- **Lo que se aprende**: `typicalDays` con `typicalFor` (días propios y en qué sitio valen) y `buySite` (dónde se guarda al comprarlo). La fecha del envase vale solo para esa compra.
- **Packs**: en la compra, `qty` y `price` son los del ticket y `units`, lo que trae cada uno (sin `units`, 1). En el producto, `quantity` son unidades sueltas. `packs` guarda, por nombre de ticket, cuántas trae: manda sobre lo que diga la IA.
- **Precio del producto**: `price` es lo pagado en total la última vez y `priceUnits`, por cuántas unidades (sin él, 1: así valen los datos antiguos). Cambiar las unidades de casa no toca el precio ni los gastos. Para precios por unidad, `precioUd()`; para la lista, `importeEstimado()`.
- **Bolsa del súper**: línea de la compra sin producto. Cuenta en Gastos y no entra en casa.
- **Descuentos**: línea propia de la compra con `discount: true` y `price` negativo. Restan del total, no del precio de ningún producto.
- **Peso** (`varies`): entra siempre como 1, sin preguntar ni mostrar los kilos. Las piezas se cuentan después en casa y conservan fecha y precio.
- **Aviso de versión nueva**: se busca al abrir y al volver a la app, y se queda hasta tocar «Actualizar» o «Luego».
- **Corregir una compra no toca lo que hay en casa**, solo el gasto y, si el producto seguía con ese precio, su precio.
- **Compartir la casa**: `js/config.js` lleva el proyecto definitivo, `comprapp-compartida`; su clave web es pública y puede estar en el repositorio. Con `firebaseConfig = null` no se ve, no se carga Firebase ni se guarda para usar sin conexión. La web de prueba usa siempre `comprapp-prueba`, y las pruebas, simuladores: nunca crear cuentas, casas ni datos en `comprapp-compartida`. Todo lo que habla con Firebase está en `js/servicios/nube.js`.
- **Los datos de la casa** van en otra base del móvil, `comprapp-casa-<id>`; `comprapp` no se toca mientras se comparte. `localStorage['comprapp-casa']` dice cuál abrir.
- **Pendientes**: `aplicar()` guarda el cambio y lo apunta en `pendientes` a la vez. Se envían de uno en uno, y se quitan cuando lo que llega del servidor ya los incluye.
- **`hechos`**: marcas de los últimos 30 cambios en cada producto, compra y baja del servidor. Sin ellas, una respuesta perdida suma dos veces: no quitarlas. No salen en la app ni en las copias.
- **Unidades de más** (uno mueve y otro gasta las mismas): la marca en `hechos` puede ser `marca|sobran|origen`; en un producto que no es el origen, dice que le llegaron unidades de allí. `vistos` del pendiente son los movimientos que ese móvil ya conocía (ajuste local `movidos`): sin eso avisaría de movimientos antiguos. Solo se avisa.
- **Sin internet con wifi**: Firebase no lo nota si la conexión se queda muda. `sincro.js` lo comprueba cada 30 segundos con una petición que no lee datos.
- **Nunca hacer caso a una respuesta con `fromCache`**: sin conexión llega vacía y borraría todo.
- **Fotos compartidas**: en `fotos/<id>`; el producto del servidor lleva solo su huella, `foto`.
- **Dentro de una casa no se importa** ni se trae de Nevera: cambiaría los datos de todos.
- **Cambios en la casa, con `runTransaction`**: los de miembros e invitaciones no se ven hasta que el servidor los acepta ni quedan pendientes sin conexión. Entrar con código es la excepción (`writeBatch`). Si algo tarda 15 segundos o se corta, se tira la conexión para que no se aplique más tarde.
- **`vendor/firebase`** es la 13.5.1 oficial; solo cambia la ruta de `firebase-app.js`. Las reglas de la base de datos están en `../comprapp-prueba/reglas`: no aflojarlas para que algo funcione.
- **Colores con `light-dark()`** en `css/base.css`. Necesita navegadores de mediados de 2024 en adelante.

## Cómo está hecho

| Carpeta | Qué hay |
|---|---|
| `js/datos/modelo.js` | Reglas puras (sumar, gastar, abrir, mover, lista). Nunca modifican el objeto recibido. |
| `js/datos/estado.js` | Datos en memoria y `aplicar(cambios)`: junta cada cambio con lo que haya guardado en ese momento, guarda todo o nada y devuelve cómo deshacerlo. |
| `js/datos/juntar.js` | Regla pura para que un cambio no pise a otro: `juntar(base, nuevo, actual)`. |
| `js/datos/casa.js` | Reglas puras de compartir: qué se apunta para enviar y cómo se junta con el servidor. |
| `js/datos/bd.js`, `copia.js` | IndexedDB; copias, importación y lectura de Nevera. |
| `js/acciones.js` | Lo que hace el usuario: guarda, avisa y ofrece Deshacer. |
| `js/pantallas/` | Una función por pantalla que devuelve título y contenido. `app.js` la repinta al cambiar algo. |
| `js/dialogos/` | Ventanas: producto, mover, escanear, ticket, varios, reparto, corregir compra, novedades. `linea.js` son los campos comunes de una línea de compra. |
| `js/servicios/` | `nube.js` (Firebase), `sincro.js` (cuándo se entra, se envía y se recibe), cámara, códigos GS1, catálogos, fotos, compartir, textos para la IA. |
| `js/util/` | `h()` crea elementos (el texto nunca se interpreta como HTML), ventanas, fechas, texto. |
| `herramientas/` | `preparar.ps1`, `servidor.ps1`, `web-de-prueba.ps1` (hace `../comprapp-casa-prueba` con lo de `prueba/`; no la sube) y `probar-casa.mjs` (recorrido de «Compartir mi casa» con simuladores; pide Java 21; con `--datos`, lo de compartir los datos; con `--actualizar`, pasar de la versión publicada a esta y volver: al publicar, cambiar ahí `PUBLICADA`. Una tanda detrás de otra, nunca a la vez). |
| `css/cocina.css`, `cocina-dibujo.js` | La cocina de inicio, recuperada de Nevera. |

Todo cambio de datos pasa por `aplicar()` o `hacer()`:

- `base` es el dato del que se partía. Sin ella, vale lo que hay en memoria. Una ventana que se queda abierta con datos antiguos debe pasarla: `guardar(almacén, nuevo, base)`.
- Si una acción pregunta o espera algo, vuelve a leer el producto con `vigente()` justo antes de calcular.
- Se aplica la diferencia: dos guardados iguales seguidos sumarían dos veces. Los botones de guardar se bloquean mientras guardan.
- Borrar gana a editar (`Rechazo`). `cambiarProducto(id, null)` borra solo si no han entrado más unidades; `borrar()`, siempre.
- Las copias se importan con `{ exacto: true }`, sin juntar nada.

 Las fechas son textos `AAAA-MM-DD`.

**Antes de cada commit**: `herramientas/preparar.ps1`. Genera `sw-archivos.js`; sin él los móviles siguen con la versión anterior.

## Diferencias con Nevera

Deshacer en todo, tema claro/oscuro, lista por pasillos, modo compra, «Quiero tener», «Lo he tirado», importar tickets con varias líneas del mismo producto, copia de seguridad comprobada y reversible. Lo escrito a mano en la lista entra en casa al guardar la compra (en Nevera se perdía).
