// A partir del nombre de un producto: su emoji y su pasillo del súper.

import { PALABRAS, FRASES, GENERICAS, CON_SABOR, SABORES } from './diccionario.js';
import { comparable } from '../util/texto.js';

const EMOJI = {};
for (const [emoji, palabras] of PALABRAS) for (const p of palabras.split(' ')) EMOJI[p] = emoji;

const COLORES = {
  pimiento: { rojo: '🌶️', roja: '🌶️' },
  manzana: { verde: '🍏' },
};

/** Busca una palabra en el diccionario admitiendo plurales. */
function enDiccionario(palabra, diccionario) {
  const formas = [palabra, palabra.replace(/s$/, ''), palabra.replace(/es$/, ''), palabra.replace(/ces$/, 'z')];
  return formas.find((f) => Object.hasOwn(diccionario, f));
}

export function emojiDe(nombre) {
  const texto = comparable(nombre);
  const frase = FRASES.find(([f]) => texto.includes(f));
  if (frase) return frase[1];
  const palabras = texto.split(' ');
  const encontradas = palabras.map((p) => enDiccionario(p, EMOJI)).filter(Boolean);
  const palabra = encontradas.find((p) => !GENERICAS.has(p)) ?? encontradas[0];
  if (!palabra) return undefined;
  for (const p of palabras) {
    const color = COLORES[palabra]?.[p.replace(/s$/, '')];
    if (color) return color;
    const sabor = CON_SABOR.has(palabra) && enDiccionario(p, SABORES);
    if (sabor && sabor !== palabra) return SABORES[sabor];
  }
  return EMOJI[palabra];
}

// ---------- Pasillos del súper ----------

export const PASILLOS = {
  fruta: { nombre: 'Fruta y verdura', icono: '🥦' },
  carne: { nombre: 'Carne y embutido', icono: '🥩' },
  pescado: { nombre: 'Pescado', icono: '🐟' },
  pan: { nombre: 'Pan y bollería', icono: '🥖' },
  lacteos: { nombre: 'Lácteos y huevos', icono: '🥛' },
  despensa: { nombre: 'Despensa', icono: '🥫' },
  dulces: { nombre: 'Desayuno y dulces', icono: '🍪' },
  bebidas: { nombre: 'Bebidas', icono: '🥤' },
  congelados: { nombre: 'Congelados', icono: '❄️' },
  limpieza: { nombre: 'Limpieza y hogar', icono: '🧽' },
  higiene: { nombre: 'Higiene y farmacia', icono: '🧴' },
  mascotas: { nombre: 'Bebé y mascotas', icono: '🐾' },
  otros: { nombre: 'Otros', icono: '🛒' },
};
export const ORDEN_PASILLOS = Object.keys(PASILLOS);

const EMOJIS_DE_PASILLO = {
  fruta: '🍎 🍏 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🥑 🍅 🥕 🥔 🍠 🧅 🧄 🥬 🌿 🥦 🥒 🍆 🎃 🫑 🌶️ 🌽 🍄 🫛 🌱 🫚 🥗',
  carne: '🐄 🐖 🐑 🍗 🐔 🦃 🦆 🐇 🥩 🍔 🥓 🍖 🌭',
  pescado: '🍣 🐟 🐠 🐡 🍤 🦐 🦞 🦀 🦪 🐚 🦑 🐙 🍥',
  pan: '🍞 🥖 🥐 🥯 🥨 🫓 🥪 🌯',
  lacteos: '🥛 🧈 🧀 🥚 🍮',
  despensa: '🫒 🌻 🍚 🍝 🍜 🍛 🥘 🍲 🫘 🥜 🌰 🌾 🧂 🥫 🍟 🌮 🍿 🥙 🧆',
  dulces: '🍯 🥣 🍪 🍫 🍬 🍭 🍩 🧁 🍰 🥞 🧇 ☕ 🍵 🫖',
  bebidas: '💧 🧃 🥤 🍺 🍷 🍾 🥃 🧉',
  congelados: '🍦 🍨 🍕 🥟 🧊',
  limpieza: '🫧 🧽 🧹 🪣 🗑️ 🔋 💡 🕯️ 🔥 🦟 🌸 🛍️ 📦 🧤 🧻',
  higiene: '🧴 🧼 🚿 🪥 🦷 🪒 💊 🩹 🌡️',
  mascotas: '👶 🐶 🐱',
};
const PASILLO_DE_EMOJI = {};
for (const [pasillo, emojis] of Object.entries(EMOJIS_DE_PASILLO))
  for (const e of emojis.split(' ')) PASILLO_DE_EMOJI[e] = pasillo;

// Palabras que el emoji por sí solo clasificaría mal (yogur de fresa no es fruta).
const PISTAS = [
  [/\b(yogur|natilla|flan|cuajada|kefir|queso|batido|postre lacteo)/, 'lacteos'],
  [/\b(lejia|friegasuelos|fregasuelos|suavizante|limpia|estropajo)/, 'limpieza'],
  [/\b(zumo|nectar|refresco|licor|agua|cerveza|vino)/, 'bebidas'],
  [/\b(mermelada|galleta|bizcocho|magdalena|cereal|caramelo|gelatina)/, 'dulces'],
  [/\b(helado|polo|congelad)/, 'congelados'],
  [/\b(pimenton|especia|colorante|vinagre|levadura|oregano|laurel|comino|cayena)/, 'despensa'],
  [/\b(tortilla|hummus|gazpacho|masa|pizza fresca)/, 'lacteos'],
];

/** El pasillo elegido a mano manda; si no, se deduce del sitio y del nombre. */
export function pasilloDe(p) {
  if (PASILLOS[p.section]) return p.section;
  if (p.location === 'congelador') return 'congelados';
  const texto = comparable(p.name);
  const pista = PISTAS.find(([patron]) => patron.test(texto));
  if (pista) return pista[1];
  return PASILLO_DE_EMOJI[emojiDe(p.name)] ?? (p.location === 'hogar' ? 'limpieza' : 'otros');
}
