// Textos de ayuda y versión. En cada publicación: sube VERSION un punto (1.1 -> 1.2) y
// añade arriba una entrada a NOVEDADES. La app la enseña una vez, hasta pulsar «Entendido».

export const VERSION = '1.7';

export const NOVEDADES = [
  {
    version: '1.7',
    titulo: 'Versión 1.7 · 31 dic 2026',
    texto: 'Ahora puedes compartir tu casa.',
    puntos: [
      '🏡 «Compartir mi casa», en Opciones: varias personas veis y cambiáis los mismos productos, lista, compras y gastos.',
      '🙋 Es opcional. Sin cuenta, todo sigue solo en tu móvil, como hasta ahora.',
      '📶 También funciona sin conexión: los cambios se envían al volver internet.',
      '🔒 Los datos de la casa se guardan en Firebase, de Google, en Madrid. Los ve toda la casa, también los gastos, y quien administra el proyecto.',
      '↩️ Lo que tenías antes se queda aparte en tu móvil y vuelve si sales de la casa.',
      '⏳ Al guardar un producto verás «Guardando…», para no añadirlo dos veces.',
    ],
  },
  {
    version: '1.6',
    titulo: 'Versión 1.6 · 30 dic 2026',
    texto: 'Tus cambios están más seguros.',
    puntos: [
      '↩️ «Deshacer» quita solo ese cambio. Lo que hayas hecho después se queda.',
      '🪟 Si tienes la app abierta en dos ventanas, lo que cambias en una ya no borra lo de la otra.',
    ],
  },
  {
    version: '1.5',
    titulo: 'Versión 1.5 · 30 dic 2026',
    texto: 'La app te entiende mejor y lee la caducidad de los QR.',
    puntos: [
      '✍️ En la lista puedes apuntar varias cosas separadas por comas: «leche, pan, dos tomates». Si escribes «tomate» y ya tienes «Tomates», usa el que hay.',
      '📭 «Se ha acabado» va por secciones, en el mismo orden que «Por comprar».',
      '📷 Si el QR del envase trae la caducidad, se apunta sola. Si el QR es solo una web, te avisa y no lo guarda.',
      '🔢 A mano también valen los códigos propios de una tienda.',
      '🧾 Entiende mejor la respuesta de la IA. Lo que no entiende te lo enseña en el repaso.',
      '✋ Avisa si una cantidad, un precio o una fecha no pueden ser, sin borrar lo que has escrito. Máximo, 999 unidades y 1000 € por producto.',
    ],
  },
  {
    version: '1.4',
    titulo: 'Versión 1.4 · 29 dic 2026',
    texto: 'La compra entera, con un solo copiar y pegar.',
    puntos: [
      '🧾 En «Ticket», toca «Copiar» y pega el texto en tu IA con la foto del ticket. Su respuesta trae productos, precios, sitios y fechas.',
      '📸 Si añades fotos de los envases, también apunta sus fechas de caducidad.',
      '✅ Un solo repaso, con lo dudoso arriba. Si está bien, se guarda con un toque. Te avisa si el total no cuadra.',
      '📅 Lo de la nevera y la despensa recibe una fecha aproximada con su fiabilidad. Es orientativa: si dice «mira el envase», manda el envase.',
      '❄️ Lo del congelador sigue sin fecha. Al pasarlo a la nevera, se pone 1 día.',
      '🍎 La fruta a peso entra como 1. Luego dices cuántas piezas son.',
      '💶 El precio de un producto es lo que pagaste en total. Cambiar las unidades no lo toca.',
      '🧠 Recuerda el nombre, el sitio y los días que corrijas.',
      '🛍️ La bolsa cuenta en Gastos, pero no entra en casa.',
    ],
  },
  {
    version: '1.3',
    titulo: 'Versión 1.3 · 29 dic 2026',
    texto: 'Los avisos ya no estorban.',
    puntos: [
      '👉 El aviso de abajo, el de «Deshacer», se quita deslizándolo a la izquierda o a la derecha.',
    ],
  },
  {
    version: '1.2',
    titulo: 'Versión 1.2 · 28 dic 2026',
    texto: 'Más difícil perder algo o contar mal una compra.',
    puntos: [
      '↩️ ¿Has abierto algo sin querer? En su menú ⋯, «Volver a cerrar» lo deja como estaba.',
      '✋ Si sales con algo a medias (un producto, un ticket…), la app pregunta antes de perderlo.',
      '🧾 Si el ticket es de una compra que ya estaba apuntada, te pregunta y no la cuenta dos veces.',
      '💶 Entiende precios como 1.234,56 o 1\'50. Si no entiende uno, te señala la casilla.',
      '🥛 Los productos que empiezan por «Total» o «Tarjeta» ya no desaparecen del ticket.',
      '📅 No deja guardar compras con fecha futura, total negativo o pagando más de lo que costó.',
      '💾 Un dato estropeado ya no impide importar toda una copia.',
    ],
  },
  {
    version: '1.1',
    titulo: 'Versión 1.1 · 25 dic 2026',
    texto: 'Packs bien contados y compras que se pueden corregir.',
    puntos: [
      '📦 Packs: en el ticket, «Trae» dice cuántas unidades lleva. Un pack de 9 a 6 € entra como 9 unidades sueltas y en Gastos sigue costando 6 €. La app lo recuerda.',
      '💸 Descuentos: lo que el ticket resta también se resta en Gastos. Si falta alguno, usa «Añadir descuento».',
      '✨ Nombres limpios en casa: sin «pack», tamaños ni abreviaturas. El del ticket se guarda aparte.',
      '✏️ Gastos → una compra → «Corregir»: cambia precios, cantidades, la fecha o las líneas.',
      '⚠️ Aviso si un precio se aleja mucho del de la última vez.',
      '📷 Escanea varios productos seguidos sin cerrar la cámara.',
      '🧾 Si un producto está en dos sitios, el ticket pregunta a cuál va.',
      '🔎 Al poner un código en un producto se rellenan más datos y puedes usar el nombre del catálogo.',
      '🎉 Estas novedades salen una vez al estrenar versión.',
    ],
  },
  {
    version: '1.0',
    titulo: 'Versión 1.0 · 25 dic 2026',
    texto: 'Primera versión de ComprApp, hecha de nuevo a partir de Nevera.',
    puntos: [
      '🛒 Modo compra: letra grande, un toque para tachar y la pantalla no se apaga.',
      '🥦 La lista sale por pasillos, en el orden de tu súper.',
      '🎯 «Quiero tener»: la lista apunta justo lo que falta.',
      '✍️ Apunta escribiendo «3 tomates», sin abrir ninguna ventana.',
      '🗑️ «Lo he tirado»: mira cuánto dinero se desperdicia.',
      '🏷️ Aviso de los precios que han cambiado.',
      '💾 Recordatorio de copia, y las importaciones se comprueban y se pueden deshacer.',
      '🧊 Trae los datos de Nevera sin tocarlos.',
    ],
  },
];

export const GUIA = [
  { titulo: '🏠 Inicio', texto: 'Desliza la cocina o toca un mueble para entrar. Arriba tienes el buscador y ⚙ Opciones; abajo, Lista, Gastos y Escanear.' },
  { titulo: '📷 Escanear', texto: 'Gastar resta uno y Añadir suma. La cámara sigue abierta para que pases varios productos; al acabar, pulsa Listo. Lee códigos de barras y los QR de algunas etiquetas, que ya traen la caducidad. Si el código es nuevo, le pones nombre la primera vez y lo recordará.' },
  { titulo: '⋯ Menú de cada producto', texto: 'Desde ahí puedes abrir una unidad, moverla de sitio, añadirla a la lista o marcar que la has tirado. Toca el nombre para editarlo.' },
  { titulo: '📂 Abiertos', texto: 'Al abrir algo, aparece aparte con los días que le quedan. Cambia su nivel (Lleno, Mitad, Casi vacío) o márcalo como gastado. Si lo abriste sin querer, usa «Volver a cerrar» en su menú ⋯.' },
  { titulo: '📅 Caducidad', texto: 'Rojo: 3 días o menos. Ámbar: esta semana. Un producto puede tener unidades con fechas distintas. En el congelador y en Hogar no se controla.' },
  { titulo: '🛒 Lista', texto: 'Escribe lo que necesites. Los esenciales (⭐) entran solos cuando queda poco. En «Quiero tener» indica cuántos te gusta tener y se apuntarán los que falten.' },
  { titulo: '🏪 En el súper', texto: 'Abre el Modo compra y ve tachando. Tachar no suma nada a casa: al pulsar Terminar eliges entre importar el ticket o guardarlo todo tal cual.' },
  { titulo: '🧾 Tickets', texto: 'Haz la foto, compártela con Gemini o ChatGPT y pega su respuesta. La app recuerda cómo llama el ticket a cada producto. En un pack, deja la cantidad y el precio del ticket y pon en «Trae» sus unidades: en casa entran sueltas. Lo mismo con la fruta o verdura a peso: 1 línea de 1,85 € con «Trae» 3 son 3 pimientos. Marca «Cambia cada vez» y te preguntará cuántas son en cada ticket. Lo nuevo espera en «Nuevos por ubicar».' },
  { titulo: '📊 Gastos', texto: 'Cada compra puede llevar nombre y reparto: solo cuenta tu parte. Si algo está mal, abre la compra y pulsa «Corregir». También verás lo que se ha tirado y los precios que han cambiado.' },
  { titulo: '🍳 Recetas', texto: 'Marca lo que hay que gastar primero y comparte el texto con tu IA para que te proponga recetas.' },
  { titulo: '💾 Copias', texto: 'Si no compartes tu casa, tus datos viven solo en este dispositivo. Exporta una copia de vez en cuando y guárdala en otro sitio.' },
  { titulo: '🏡 Compartir mi casa', texto: 'Es opcional y está en ⚙ Opciones. Sin cuenta, todo sigue solo en tu móvil. Si compartes, los datos de la casa se guardan en Firebase, un servicio de Google, en Madrid. Los ve y los cambia toda la casa: productos, lista, compras y también los gastos. Tu correo y tu contraseña los guarda Google aparte, en Estados Unidos. Quien administra el proyecto de Firebase de esta app puede ver los datos de la casa y tu correo, pero no tu contraseña.' },
];

export const COPIAS_EN_CASA = { titulo: '💾 Copias', texto: 'Los datos de la casa los compartís entre todos. Exporta una copia de vez en cuando y guárdala en otro sitio. Lo que tenías antes sigue aparte en este móvil y vuelve si sales de la casa.' };
