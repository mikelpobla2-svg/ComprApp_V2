// Textos de ayuda y versión. Al publicar cambios visibles, añade una entrada a NOVEDADES.

export const VERSION = '1.0';

export const NOVEDADES = [
  {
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
  { titulo: '📷 Escanear', texto: 'Gastar resta uno y Añadir suma. Lee códigos de barras y los QR de algunas etiquetas, que ya traen la caducidad. Si el código es nuevo, le pones nombre la primera vez y lo recordará.' },
  { titulo: '⋯ Menú de cada producto', texto: 'Desde ahí puedes abrir una unidad, moverla de sitio, añadirla a la lista o marcar que la has tirado. Toca el nombre para editarlo.' },
  { titulo: '📂 Abiertos', texto: 'Al abrir algo, aparece aparte con los días que le quedan. Cambia su nivel (Lleno, Mitad, Casi vacío) o márcalo como gastado.' },
  { titulo: '📅 Caducidad', texto: 'Rojo: 3 días o menos. Ámbar: esta semana. Un producto puede tener unidades con fechas distintas. En el congelador y en Hogar no se controla.' },
  { titulo: '🛒 Lista', texto: 'Escribe lo que necesites. Los esenciales (⭐) entran solos cuando queda poco. En «Quiero tener» indica cuántos te gusta tener y se apuntarán los que falten.' },
  { titulo: '🏪 En el súper', texto: 'Abre el Modo compra y ve tachando. Tachar no suma nada a casa: al pulsar Terminar eliges entre importar el ticket o guardarlo todo tal cual.' },
  { titulo: '🧾 Tickets', texto: 'Haz la foto, compártela con Gemini o ChatGPT y pega su respuesta. La app recuerda cómo llama el ticket a cada producto. Lo nuevo espera en «Nuevos por ubicar».' },
  { titulo: '📊 Gastos', texto: 'Cada compra puede llevar nombre y reparto: solo cuenta tu parte. También verás lo que se ha tirado y los precios que han cambiado.' },
  { titulo: '🍳 Recetas', texto: 'Marca lo que hay que gastar primero y comparte el texto con tu IA para que te proponga recetas.' },
  { titulo: '💾 Copias', texto: 'Tus datos viven solo en este dispositivo. Exporta una copia de vez en cuando y guárdala en otro sitio.' },
];
