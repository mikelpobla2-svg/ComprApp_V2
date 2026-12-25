// Interpreta lo que lee el escáner. Puede ser un código de barras normal o un
// código GS1 (los QR de algunas etiquetas), que además trae caducidad y precio.
// Devuelve { code, expiry?, price? }.

// Datos GS1 que usamos: 01 = artículo, 15/17 = fechas, 392x = precio.
const LARGO_FIJO = { '01': 14, 11: 6, 13: 6, 15: 6, 16: 6, 17: 6 };
const SEPARADOR = '\x1d';

/** Un artículo de 14 cifras con ceros delante es un código de barras corriente. */
function sinCeros(gtin) {
  if (gtin.startsWith('000000')) return gtin.slice(6);
  return gtin.startsWith('0') ? gtin.slice(1) : gtin;
}

/** AAMMDD -> AAAA-MM-DD. El día 00 significa "fin de mes". */
function fechaGS1(s) {
  if (!/^\d{6}$/.test(s ?? '') || s === '990101') return undefined;
  const año = 2000 + Number(s.slice(0, 2));
  const mes = Number(s.slice(2, 4));
  if (mes < 1 || mes > 12) return undefined;
  const ultimo = new Date(año, mes, 0).getDate();
  const dia = Number(s.slice(4, 6)) || ultimo;
  if (dia > ultimo) return undefined;
  return `${año}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function interpretar(campos) {
  const articulo = campos.get('01');
  if (!/^\d{14}$/.test(articulo ?? '')) return undefined;
  const leido = { code: sinCeros(articulo) };
  const expiry = fechaGS1(campos.get('17')) ?? fechaGS1(campos.get('15'));
  if (expiry) leido.expiry = expiry;
  for (const [id, valor] of campos) {
    if (/^392\d$/.test(id) && /^\d+$/.test(valor)) leido.price = Number(valor) / 10 ** Number(id[3]);
  }
  return leido;
}

/** (01)08410000000001(17)261231 */
function conParentesis(texto) {
  const campos = new Map();
  for (const [, id, valor] of texto.matchAll(/\((\d{2,4})\)([^(]*)/g)) campos.set(id, valor.trim());
  return interpretar(campos);
}

/** 010841000000000117261231... */
function seguido(texto) {
  const campos = new Map();
  let i = texto.startsWith(SEPARADOR) ? 1 : 0;
  while (i < texto.length) {
    const dos = texto.slice(i, i + 2);
    const cuatro = texto.slice(i, i + 4);
    if (LARGO_FIJO[dos]) {
      campos.set(dos, texto.slice(i + 2, i + 2 + LARGO_FIJO[dos]));
      i += 2 + LARGO_FIJO[dos];
    } else if (/^310\d$/.test(cuatro)) {
      i += 10; // peso: no lo usamos
    } else if (dos === '10' || dos === '21' || /^392\d$/.test(cuatro)) {
      const inicio = i + (/^392\d$/.test(cuatro) ? 4 : 2);
      const corte = texto.indexOf(SEPARADOR, inicio);
      const fin = corte < 0 ? texto.length : corte;
      campos.set(texto.slice(i, inicio), texto.slice(inicio, fin));
      i = fin;
    } else if (texto[i] !== SEPARADOR) break;
    if (texto[i] === SEPARADOR) i++;
  }
  return interpretar(campos);
}

/** https://tienda.es/01/08410000000001?17=261231 */
function enlace(texto) {
  let url;
  try { url = new URL(texto); } catch { return undefined; }
  const campos = new Map();
  const trozos = url.pathname.split('/').filter(Boolean);
  for (let i = 0; i + 1 < trozos.length; i++) {
    if (/^(01|10|21)$/.test(trozos[i]) && !campos.has(trozos[i])) campos.set(trozos[i], trozos[++i]);
  }
  for (const [id, valor] of url.searchParams) if (/^\d{2,4}$/.test(id)) campos.set(id, valor);
  const gtin = campos.get('01');
  if (gtin && /^\d{8,13}$/.test(gtin)) campos.set('01', gtin.padStart(14, '0'));
  return interpretar(campos);
}

export function leerCodigo(texto) {
  const limpio = (texto ?? '').trim().replace(/^"+|"+$/g, '');
  if (!limpio) return null;
  const ean = limpio.match(/^EAN[-\s:]*(\d{8,14})$/i);
  if (ean) return { code: ean[1] };
  if (/^\d{1,14}$/.test(limpio)) return { code: limpio };
  return enlace(limpio) ?? conParentesis(limpio) ?? seguido(limpio) ?? { code: limpio };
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
