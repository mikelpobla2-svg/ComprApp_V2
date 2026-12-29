// Tabla de caducidades aproximadas: cuánto suele durar cada tipo de producto, sin abrir.
// Fuentes: tablas de las universidades de Nebraska (food.unl.edu/food-storage), Nuevo México
// (pubs.nmsu.edu/_e/E118) y Clemson (hgic.clemson.edu/factsheet/food-storage), con el plazo
// más corto. El usuario la revisó el 29-12-2026: no cambiar los días sin preguntarle.

import { comparable } from '../util/texto.js';
import { corta, diasHasta } from '../util/fechas.js';
import { pasilloDe } from './clasificar.js';

/** Palabras sueltas, en singular o plural. */
const con = (palabras) => new RegExp(`\\b(?:${palabras})(?:s|es)?\\b`);
const alta = (dias) => [dias, 'alta'];
const media = (dias) => [dias, 'media'];
const baja = (dias) => [dias, 'baja'];
const MES = 30;
const ANO = 365;

// [palabras, { nevera, despensa }]. Manda la primera que encaja, así que lo elaborado
// (galletas de limón, zumo de naranja) va antes que sus ingredientes. El primer sitio es el habitual.
const DESCONOCIDO = { nevera: baja(3), despensa: baja(14) };
const TABLA = [
  [/^(caldo|sopa|crema|pure|pienso|comida|leche condensada|leche de coco)\b/, DESCONOCIDO],
  [con('arroz con leche|natilla|flan|cuajada|kefir'), { nevera: baja(7) }],
  [con('yogur|yog|yogurt|bifidus'), { nevera: baja(14) }],
  [/^leche fresca\b/, { nevera: baja(7) }],
  [/^(leche|batido|horchata|bebida de (soja|avena|almendra|arroz|coco))\b/, { despensa: alta(3 * MES), nevera: baja(7) }],
  [con('preparado|preparada|precocinado|pizza|croqueta|empanada|empanadilla|ensaladilla|sushi|tortilla de patata|tortilla espanola|gazpacho|salmorejo'), { nevera: baja(3) }],
  [con('galleta|cookie|patatas? fritas?|patatas? chip|aperitivo|snack|palomita|nacho|pico|cracker|tortitas? de (?:arroz|maiz)'), { despensa: media(2 * MES) }],
  [con('pan rallado|harina|maicena|cereal|muesli|granola|avena|copo'), { despensa: alta(6 * MES) }],
  [con('chocolate|cacao|cola cao|bombon'), { despensa: alta(ANO) }],
  [con('cafe'), { despensa: alta(3 * MES) }],
  [con('mermelada|confitura|te|infusion|manzanilla|poleo|tila'), { despensa: alta(6 * MES) }],
  [con('lata|conserva|en aceite|al natural|escabeche|aceituna|pepinillo|encurtido|tomate (?:triturado|natural|entero)'), { despensa: alta(ANO) }],
  [con('salsa|mayonesa|ketchup|mostaza|tomate frito'), { despensa: media(3 * MES) }],
  [/^aceite\b/, { despensa: alta(6 * MES) }],
  [con('pimenton|especia|oregano|comino|canela|curry|pimienta|nuez moscada|laurel|sazonador|en polvo'), { despensa: alta(ANO) }],
  [con('pasta fresca|tofu|seitan|ahumado|ahumada'), { nevera: baja(3) }],
  [con('pasta|espagueti|spaghetti|macarron|tallarin|fideo|lasana|tortellini|ravioli|canelon'), { despensa: alta(ANO), nevera: baja(3) }],
  [con('arroz integral'), { despensa: alta(6 * MES), nevera: baja(3) }],
  [con('arroz|lenteja|garbanzo|alubia|legumbre|judias? (?:blanca|pinta)|quinoa'), { despensa: alta(ANO), nevera: baja(3) }],
  [con('hummus|queso (?:fresco|blanco|batido|crema|untar|de untar)|mozzarella|requeson|ricotta|cottage|brie|camembert|feta|burrata|mascarpone'), { nevera: baja(7) }],
  [con('queso (?:muy )?(?:curado|semicurado|viejo|anejo|manchego)|manchego|parmesano|emmental|gouda|edam|cheddar'), { nevera: baja(21) }],
  [con('queso'), { nevera: baja(7) }],
  [con('mantequilla|margarina'), { nevera: baja(30) }],
  [con('nata'), { nevera: baja(3) }],
  [con('huevo'), { nevera: baja(21) }],
  [con('jamon (?:serrano|iberico|curado)|chorizo|salchichon|fuet|salami|cecina|sobrasada|lomo (?:embuchado|curado)|embutido'), { nevera: baja(14) }],
  [con('beicon|bacon'), { nevera: baja(5) }],
  [con('jamon|york|fiambre|mortadela|pavo (?:cocido|en lonchas)|choped|chopped|pate'), { nevera: baja(3) }],
  [con('atun|sardina|caballa|mejillon|berberecho|anchoa|bonito|melva|almeja|navaja'), { nevera: baja(1), despensa: alta(ANO) }],
  [con('pescado|marisco|merluza|salmon|bacalao|trucha|boqueron|lubina|dorada|rodaballo|lenguado|mero|besugo|rape|gallo|pescadilla|emperador|cazon|gamba|langostino|cigala|cangrejo|calamar|sepia|chipiron|pulpo'), { nevera: baja(1) }],
  [con('picada|picado|hamburguesa|burger|albondiga|salchicha|longaniza|butifarra|morcilla|chistorra|pollo|pavo|pechuga|muslo|contramuslo|alita|codorniz|pato|conejo'), { nevera: baja(1) }],
  [con('ternera|cerdo|cordero|vaca|buey|entrecot|solomillo|chuleta|chuleton|costilla|lomo|filete|carne|secreto|presa|panceta|lacon|bistec|carrillera'), { nevera: baja(3) }],
  [con('zumo|nectar'), { despensa: alta(8 * MES), nevera: baja(3) }],
  [con('refresco|cola|fanta|gaseosa|tonica|agua|cerveza|vino|sidra|cava'), { despensa: alta(8 * MES) }],
  [con('nuez|nuec|almendra|avellana|pistacho|anacardo|cacahuete|pipa|frutos? seco'), { despensa: media(MES) }],
  [con('miel'), { despensa: alta(ANO) }],
  [con('pan|baguette|chapata|hogaza|tortillas? de (?:trigo|maiz)|wrap|fajita'), { despensa: media(3) }],
  [con('fresa|freson|frambuesa|mora|arandano|cereza|melocoton|nectarina|paraguayo|albaricoque|ciruela|pera|melon|sandia|tomate|perejil|cilantro|albahaca|menta|hierbabuena|eneldo'), { nevera: media(2), despensa: media(3) }],
  [con('pimiento|pepino|calabacin'), { nevera: media(4), despensa: media(3) }],
  [con('uva'), { nevera: media(7), despensa: media(3) }],
  [con('naranja|mandarina|clementina|limon|lima|pomelo'), { nevera: media(10), despensa: media(3) }],
  [con('zanahoria'), { nevera: media(14), despensa: media(3) }],
  [con('manzana'), { nevera: media(28), despensa: media(3) }],
  [con('patata'), { despensa: media(7), nevera: media(3) }],
  [con('cebolla'), { despensa: media(14), nevera: media(3) }],
  [con('ajo'), { despensa: media(MES), nevera: media(3) }],
  [con('platano|banana|aguacate'), { despensa: media(3), nevera: media(3) }],
  [con('sal|azucar|vinagre'), { despensa: alta(ANO) }],
];
const OTRA_FRUTA = { nevera: media(3), despensa: media(3) };

function fila(nombre) {
  const texto = comparable(nombre);
  return TABLA.find(([palabras]) => palabras.test(texto))?.[1] ?? (pasilloDe({ name: nombre }) === 'fruta' ? OTRA_FRUTA : undefined);
}

/** { dias, fiable } de un producto en la nevera o la despensa; null donde no hay caducidad. */
export function plazo(nombre, sitio) {
  if (!DESCONOCIDO[sitio]) return null;
  const suya = fila(nombre) ?? DESCONOCIDO;
  const [dias, fiable] = suya[sitio] ?? Object.values(suya)[0];
  return { dias, fiable };
}

/** Dónde se suele guardar, o undefined si no se sabe. */
export function sitioHabitual(nombre) {
  const pasillo = pasilloDe({ name: nombre });
  if (pasillo === 'congelados') return 'congelador';
  if (['limpieza', 'higiene', 'mascotas'].includes(pasillo)) return 'hogar';
  const suya = fila(nombre);
  return suya && suya !== DESCONOCIDO ? Object.keys(suya)[0] : undefined;
}

/** Los días corregidos a mano mandan, pero solo en el sitio donde se corrigieron. */
export const diasQueDura = (p) =>
  (p.typicalDays && (p.typicalFor ?? p.location) === p.location ? p.typicalDays : plazo(p.name, p.location)?.dias);

/** 'confirmada', 'alta', 'media' o 'baja'. */
export const fiabilidad = (p, lote) => (!lote.approx ? 'confirmada' : lote.rel ?? plazo(p.name, p.location)?.fiable ?? 'baja');

/** Lo que se lee en la etiqueta de un lote. Una fecha aproximada nunca dice «caducado». */
export function textoLote(p, lote, pronto = 3) {
  const d = diasHasta(lote.expiry);
  // Con casi un año por delante, el día y el mes solos parecerían de ahora.
  const dia = d === 0 ? 'hoy' : d === 1 ? 'mañana' : corta(lote.expiry) + (Math.abs(d) > 300 ? `/${lote.expiry.slice(0, 4)}` : '');
  const fiable = fiabilidad(p, lote);
  if (fiable === 'confirmada') return d < 0 ? `Caducado el ${dia} · confirmada` : `Caduca ${dia} · confirmada`;
  return `Aprox. ${dia} · fiabilidad ${fiable}${fiable === 'baja' && d <= pronto ? ': mira el envase' : ''}`;
}
