// Interpreta lo que lee el escáner. Puede ser un código de barras normal o un
// código GS1 (los QR y DataMatrix de algunas etiquetas), que además trae caducidad y precio.
// Todo sale del propio código: nunca se abre el enlace.
// Devuelve { code, expiry?, price?, aviso? }, { error } si no vale o null si está vacío.

import { codigoValido } from '../datos/modelo.js';
import { errorCaducidad, esFecha } from '../util/fechas.js';

// Datos GS1 que usamos: 01 = artículo, 17 = caducidad, 15 = consumo preferente, 392x = precio.
// Lo que ocupan, con su identificador, los que tienen largo fijo. Los demás acaban en un separador.
const LARGO_FIJO = { '00': 20, '01': 16, '02': 16, '03': 16, '04': 18, 20: 4, 41: 16 };
for (let i = 11; i <= 19; i++) LARGO_FIJO[i] = 8;
for (let i = 31; i <= 36; i++) LARGO_FIJO[i] = 10;
const SEPARADOR = '\x1d';

const SIN_DATOS = 'Este QR no trae datos del producto. Prueba con el código de barras';
const MAL_LEIDO = 'Ese código no es correcto. Revisa las cifras o vuelve a leerlo.';

/** Un artículo de 14 cifras con ceros delante es un código de barras corriente. */
function sinCeros(gtin) {
  if (gtin.startsWith('000000')) return gtin.slice(6);
  return gtin.startsWith('0') ? gtin.slice(1) : gtin;
}

/** AAMMDD -> AAAA-MM-DD. El día 00 significa "fin de mes". Si no se entiende, null. */
function fechaGS1(s) {
  if (!/^\d{6}$/.test(s)) return null;
  const [año, mes] = [2000 + Number(s.slice(0, 2)), s.slice(2, 4)];
  const dia = s.slice(4) === '00' ? new Date(año, Number(mes), 0).getDate() : s.slice(4);
  const fecha = `${año}-${mes}-${dia}`;
  return esFecha(fecha) ? fecha : null;
}

function interpretar(campos) {
  const articulo = campos.get('01');
  if (!/^\d{14}$/.test(articulo ?? '')) return undefined;
  if (!codigoValido(articulo)) return { error: MAL_LEIDO };
  const leido = { code: sinCeros(articulo) };
  const escrita = campos.get('17') ?? campos.get('15');
  if (escrita && escrita !== '990101') { // así se marca «sin caducidad»
    const fecha = fechaGS1(escrita);
    if (fecha && !errorCaducidad(fecha)) leido.expiry = fecha;
    else leido.aviso = `La fecha que trae el código (${fecha ?? escrita}) no puede ser: no la uso. Mírala en el envase.`;
  }
  for (const [id, valor] of campos) {
    if (/^392\d$/.test(id) && /^\d+$/.test(valor)) leido.price = Number(valor) / 10 ** Number(id[3]);
  }
  return leido;
}

/** (01)08410000000009(17)261231 */
function conParentesis(texto) {
  const campos = new Map();
  for (const [, id, valor] of texto.matchAll(/\((\d{2,4})\)([^(]*)/g)) campos.set(id, valor.trim());
  return interpretar(campos);
}

/** 010841000000000917261231... */
function seguido(texto) {
  const campos = new Map();
  let i = 0;
  while (i < texto.length) {
    const dos = texto.slice(i, i + 2);
    const corte = texto.indexOf(SEPARADOR, i);
    const fin = LARGO_FIJO[dos] ? i + LARGO_FIJO[dos] : corte < 0 ? texto.length : corte;
    const id = texto.startsWith('392', i) ? texto.slice(i, i + 4) : dos;
    campos.set(id, texto.slice(i + id.length, fin));
    i = texto[fin] === SEPARADOR ? fin + 1 : Math.max(fin, i + 1);
  }
  return interpretar(campos);
}

/** https://tienda.es/01/08410000000009?17=261231, con cada dato en la ruta o detrás de la «?». */
function enlace(texto) {
  let url;
  try { url = new URL(/^https?:/i.test(texto) ? texto : `https://${texto}`); } catch { return undefined; }
  const campos = new Map();
  const trozos = url.pathname.split('/').filter(Boolean);
  const inicio = trozos.findIndex((t, i) => t === '01' && /^\d{8,14}$/.test(trozos[i + 1] ?? ''));
  if (inicio >= 0) for (let i = inicio; i + 1 < trozos.length; i += 2) campos.set(trozos[i], trozos[i + 1]);
  for (const [id, valor] of url.searchParams) campos.set(id, valor);
  const gtin = campos.get('01');
  if (/^\d{8,13}$/.test(gtin ?? '')) campos.set('01', gtin.padStart(14, '0'));
  return interpretar(campos);
}

/** Los UPC-E (8 cifras) llevan el dígito de control del código largo que abrevian. */
function esUpcE(c) {
  const [, s, a, b, d, e, f, g, control] = c.match(/^([01])(\d)(\d)(\d)(\d)(\d)(\d)(\d)$/) ?? [];
  if (!s) return false;
  const largo = g <= '2' ? `${a}${b}${g}0000${d}${e}${f}` : g === '3' ? `${a}${b}${d}00000${e}${f}` : g === '4' ? `${a}${b}${d}${e}00000${f}` : `${a}${b}${d}${e}${f}0000${g}`;
  return codigoValido(s + largo + control);
}

/** aMano: lo ha escrito el usuario, y entonces valen también los códigos internos de una tienda. */
export function leerCodigo(texto, { aMano = false } = {}) {
  // Algunos lectores ponen delante el tipo de código: ]d2, ]Q3…
  const limpio = (texto ?? '').trim().replace(/^"+|"+$/g, '').replace(/^\][a-z]\d/i, '').replace(/^\x1d/, '');
  if (!limpio) return null;
  const cifras = limpio.replace(/^EAN[-\s:]*(?=\d+$)/i, '');
  if (/^\d{1,14}$/.test(cifras)) {
    if (codigoValido(cifras) || esUpcE(cifras)) return { code: cifras };
    // Con 12 cifras o más es un código de barras con alguna cifra mal, no uno interno.
    if (cifras.length >= 12) return { error: MAL_LEIDO };
    return aMano ? { code: cifras } : { error: cifras.length === 8 ? MAL_LEIDO : SIN_DATOS };
  }
  return enlace(limpio) ?? conParentesis(limpio) ?? seguido(limpio) ??
    { error: aMano ? 'Escribe solo los números del código.' : SIN_DATOS };
}

/** Si la cámara ve varios a la vez (el de barras y el QR), se queda con el que trae más. */
export function elMejor(textos) {
  const valor = (l) => (l.expiry ? 2 : l.code ? 1 : 0);
  return textos.map((t) => leerCodigo(t)).filter(Boolean).sort((a, b) => valor(b) - valor(a))[0] ?? null;
}

/** Lo mismo que unidadesDe con las abreviaturas de los tickets: 'CERV PK9' -> 9, 'YOG NAT 4X' -> 4. */
export function unidadesDeTicket(texto) {
  const t = (texto ?? '').toLowerCase();
  if (/\bdocena\b/.test(t)) return /\bmedia\b/.test(t) ? 6 : 12;
  const m =
    t.match(/\b(?:pack|pk)[\s.-]*(?:de\s+)?(\d{1,3})\b/) ??
    t.match(/\b(\d{1,3})\s*(?:pack|pk|x|u|un)\b/) ??
    t.match(/(?:\b|\d(?:cl|ml|l|g))x\s*(\d{1,3})\b(?!\s*(?:cl|ml|kg|gr?|l)\b)/);
  const n = Number(m?.[1]);
  return n >= 2 && n <= 100 ? n : unidadesDe(t);
}

/** Unidades de un paquete según su texto: '6 x 125 g' -> 6, '12 huevos' -> 12. */
export function unidadesDe(texto) {
  if (!texto) return undefined;
  const t = texto.toLowerCase();
  const m =
    t.match(/(\d+)\s*[x×]\s*\d/) ??
    t.match(/pack\s*(?:de\s*)?(\d+)/) ??
    t.match(/(\d+)\s*(?:huevos?|uds?\b\.?|unidades?|piezas?|latas?|botellas?|briks?|yogures?|sobres?|rollos?|bolsitas?|c[aá]psulas?|porciones?|barritas?)/) ??
    t.match(/^\s*(\d+)\s*$/);
  const n = Number(m?.[1]);
  return n >= 2 && n <= 100 ? n : undefined;
}
