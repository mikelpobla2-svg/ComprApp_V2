# ComprApp

App para el móvil que lleva la cuenta de lo que hay en casa, lo que caduca, lo que falta por comprar y lo que se gasta. Se instala como una app, funciona sin conexión y no necesita cuenta. Sin cuenta, los datos se quedan solo en el dispositivo. Si quieres, puedes compartir la casa con otras personas; entonces se guardan también en internet (ver «Compartir la casa»).

## Qué hace

- **Nevera, Congelador, Despensa y Hogar**: cantidades, caducidades por unidad, productos abiertos, categorías y productos a granel.
- **Caducan**: lo urgente (3 días) y lo de la semana.
- **Lista de la compra**: se escribe «3 tomates» y listo. Los productos esenciales entran solos. Se ordena por pasillos.
- **Modo compra**: letra grande, pantalla siempre encendida y total del carro.
- **Escanear**: gastar o añadir varios productos seguidos con el código de barras o el QR de la etiqueta.
- **Tickets y fotos**: con la ayuda de tu app de IA (ChatGPT, Claude, Gemini…): se copia un texto, se pega en su chat con la foto del ticket y se trae aquí la respuesta. Entran de golpe los productos, precios, sitios y fechas, con un repaso antes de guardar. Un pack entra en casa como unidades sueltas y en Gastos cuesta lo que el pack. Los descuentos del ticket se restan.
- **Gastos**: por meses y días, reparto y corrección de compras, precios y lo que se ha tirado.
- **Recetas**: prepara el texto para pedir recetas con lo que caduca antes.
- **Copia de seguridad**: exportar, importar y traer los datos de la app Nevera.
- **Compartir mi casa** (opcional): varias personas ven y cambian lo mismo, también sin conexión.

## Compartir la casa

- **Es opcional.** Sin crear cuenta, todo sigue solo en el móvil, como siempre.
- **Dónde se guarda.** Al compartir, los datos de la casa se guardan en Firebase, un servicio de Google, en Madrid. El correo y la contraseña los guarda Google aparte, en Estados Unidos.
- **Quién lo ve.** Toda la casa: productos, lista, compras, fotos y también los gastos. Una casa no ve los datos de otra.
- **Quien administra el proyecto de Firebase** puede ver los datos de todas las casas desde su web. Las contraseñas, no.
- **Lo que tenías antes** se queda aparte en tu móvil, sin cambios, y vuelve si sales de la casa.

## Qué sale del móvil

- Al escanear un código desconocido, se consulta **solo ese código** en los catálogos gratuitos Open Food Facts, Open Beauty Facts y Open Products Facts. También se descarga la foto del producto.
- Si compartes la casa, sus datos, tu correo y tu contraseña van a Firebase. Sin cuenta, nada.
- Las fotos de tickets y la lista para recetas solo se envían si tú las compartes con tu app de IA.

## Arrancarla en el ordenador

No hay que instalar nada. En esta carpeta, con Windows:

```powershell
powershell -ExecutionPolicy Bypass -File herramientas\servidor.ps1
```

Después abre <http://localhost:8080>. Abrir `index.html` con doble clic no funciona.

Las pruebas están en <http://localhost:8080/pruebas/>.

## Guardar un cambio

Un cambio no es una versión: no se tocan `VERSION` ni `NOVEDADES`.

1. Cambia los archivos que toque.
2. **Siempre**, antes de guardar en Git:

   ```powershell
   powershell -ExecutionPolicy Bypass -File herramientas\preparar.ps1
   ```

   Sin este paso los móviles no se enteran del cambio.
3. Guárdalo y apúntalo en `ESTADO.md`, en «Pendiente de publicar»:

   ```powershell
   git add .
   git commit -m "Qué ha cambiado"
   ```

Para subir la rama a GitHub sin publicar: `git push`. Los móviles solo reciben lo que llega a `main`.

## Publicar una versión

Una versión reúne todos los cambios guardados desde la anterior.

1. En `js/ayuda.js`, pon en `VERSION` un punto más que la última publicada (1.1 → 1.2) y añade arriba una entrada a `NOVEDADES` con todos los cambios. La app la enseña al actualizarse hasta que se pulsa «Entendido».
2. Ejecuta `preparar.ps1` y guarda los cambios, como en el apartado anterior.
3. Pásala a `main`, ponle su etiqueta y súbelo todo, cambiando `RAMA` y el número:

   ```powershell
   git switch main
   git merge RAMA
   git tag v1.2
   git push origin main v1.2
   ```

En uno o dos minutos la app mostrará «Hay una versión nueva» con el botón **Actualizar**.

## Publicarla por primera vez en GitHub Pages

1. En GitHub: **+ → New repository**. Nombre `comprapp`, **Public** (Pages es gratis solo con repositorios públicos), sin marcar README, .gitignore ni licencia. **Create repository**.
2. En esta carpeta, cambiando `TU-USUARIO`:

   ```powershell
   git remote add origin https://github.com/TU-USUARIO/comprapp.git
   git push -u origin main
   ```

   La primera vez se abre una ventana para iniciar sesión en GitHub.
3. En el repositorio: **Settings → Pages → Build and deployment**: *Source* «Deploy from a branch», *Branch* `main` y carpeta `/ (root)`. **Save**.
4. En unos minutos estará en `https://TU-USUARIO.github.io/comprapp/`.
5. En el móvil, abre esa dirección:
   - **Android (Chrome)**: menú ⋮ → *Añadir a pantalla de inicio* o *Instalar aplicación*.
   - **iPhone (Safari)**: Compartir → *Añadir a pantalla de inicio*.

El código es público, pero tus productos y gastos no: están en tu móvil y, si compartes la casa, en Firebase, protegidos por sus reglas. No subas aquí copias de seguridad (`.gitignore` ya las bloquea).

## Traer los datos de Nevera

1. En Nevera: ⚙ → **Exportar copia**.
2. En ComprApp: ⚙ → **Importar copia** y elige ese archivo.
3. ComprApp compara lo importado con el archivo y muestra el recuento. Compruébalo antes de borrar nada.

Si las dos apps están en la misma cuenta de GitHub y se abren en el mismo navegador, también vale **Traer los datos de Nevera**: los lee directamente y no los modifica.

## Licencias

El lector de códigos (`vendor/zxing`) es [zxing-wasm](https://github.com/Sec-ant/zxing-wasm); su licencia está en esa carpeta. `vendor/firebase` es el [SDK de Firebase](https://github.com/firebase/firebase-js-sdk) de Google, con licencia Apache 2.0.
