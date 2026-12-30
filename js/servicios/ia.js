// Ida y vuelta con la IA. La app no se conecta a ninguna: prepara el texto,
// tú lo compartes con la que quieras y aquí se entiende su respuesta.

import { aNumero, comparable, porNombre } from '../util/texto.js';
import { aTexto, corta, diasHasta, esFecha } from '../util/fechas.js';
import { SITIOS, primeraCaducidad, totalLotes } from '../datos/modelo.js';
import { PEDIR_RECETAS } from './instrucciones-ia.js';

const CABECERA = /^(#|n[º°.]|(cantidad|cant|uds?|unidades|art[ií]culos?|productos?|nombre|descripci[oó]n|precio|importe|trae|sitio|d[oó]nde|lugar|fecha|caducidad|dudas?|notas?)(?![a-zñáéíóú]))/i;
/** Numeración de la lista: '1. ', '2) ', '3.- '. No lo es '2 | ' ni '1.5 | '. */
const NUMERADA = /^\(?\d{1,3}(?:\)|[.º]-?\s|-\s)\s*(?!\s*\|)/;
const PARECE_PAGO = /^(total|subtotal|iva|entregado|cambio|tarjeta|a pagar|ahorro|has ahorrado|bolsa)\b/i;
const DE_PAGO = new Set('total subtotal iva entregado cambio tarjeta a pagar pagado ahorro ahorrado has bolsa compra ticket factura venta importe base cuota incluido reducido general eur euro euros art articulo articulos efectivo devuelto credito debito bancaria visa mastercard contactless de del en la el con su por plastico papel reutilizable rafia asas camiseta'.split(' '));
/** 'TOTAL COMPRA' o 'IVA 10%' sí; 'TOTAL 0% FAGE' es un yogur. */
const esPago = (nombre) => PARECE_PAGO.test(nombre) && comparable(nombre).split(' ').every((p) => DE_PAGO.has(p) || /^\d+$/.test(p));
const ES_DESCUENTO = /^(descuentos?|dto|dcto|cup[oó]n)(?![a-zñáéíóú])/i;

/** '-1,50', '−1,50 €' o '1,50-' */
const esNegativo = (s) => /^\s*[-−–]\s*[\d.,]|\d\s*€?\s*[-−–]\s*$/.test(s ?? '');
const ES_CANTIDAD = /^\d+([.,]\d+)?\s*(x|uds?\.?|kg|gr?)?$/i;
const ES_TOTAL = /^total( compra| ticket| factura| a pagar)?$/;
const SITIO_ESCRITO = [[/nevera|frigo/, 'nevera'], [/congela/, 'congelador'], [/despensa|armario/, 'despensa'], [/hogar|limpieza|bano/, 'hogar']];

/** '2027-01-15', '15/01/27' o '01/2027' (el último día del mes). null si no se entiende. */
function leerFecha(s) {
  const dos = (n) => n.padStart(2, '0');
  const [, a, m, d] = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/) ?? [];
  const [, d2, m2, a2] = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/) ?? [];
  const [, m3, a3] = s.match(/^(\d{1,2})[-/.](\d{4})$/) ?? [];
  const fecha = a ? `${a}-${dos(m)}-${dos(d)}` : a2 ? `${a2.padStart(4, '20')}-${dos(m2)}-${dos(d2)}` : a3 ? aTexto(new Date(a3, m3, 0)) : '';
  return esFecha(fecha) ? fecha : null;
}

/**
 * Entiende líneas "cantidad | nombre | precio | unidades que trae | nombre claro | sitio | fecha | duda"
 * (también con ; o tabulador). De la tercera en adelante pueden faltar.
 * Un descuento sale con discount y el precio en negativo.
 * En extra deja el total y la fecha del ticket, lo pagado en bolsas y las líneas que no ha entendido (raras).
 */
export function leerRespuesta(texto, extra = {}) {
  const lineas = [];
  extra.raras = [];
  for (const cruda of texto.split(/\r?\n/)) {
    const sinAdornos = (s) => s.replace(/^[\s*_]+|[\s*_]+$/g, '');
    const entera = sinAdornos(cruda.replace(/`|\*\*/g, '').replace(/^\s*[-*•]\s+/, ''));
    const linea = entera.replace(NUMERADA, '');
    const numerada = linea !== entera;
    if (!linea || /^[\s|:\-–—]+$/.test(linea)) continue;
    const partes = linea.replace(/^\||\|$/g, '').split(/\s*[|;\t]\s*/).map(sinAdornos);
    const suelto = linea.match(/^(total|fecha)\s*:?\s*([\d.,/-]+)\s*€?$/i);
    if (suelto) partes.splice(0, partes.length, suelto[1], suelto[2]);
    const llenas = partes.filter(Boolean);
    if (llenas.length < 2) {
      // Sin columnas puede ser una frase de la IA: solo cuenta si parece un producto de la lista.
      if (/[|;\t]/.test(linea) || (/[a-zñáéíóú]/i.test(linea) && (/^\s*([-*•]\s|\d)/.test(cruda) || /\d[.,]\d\d\s*€?$/.test(linea)))) extra.raras.push(entera);
      continue;
    }
    if (llenas.every((s) => CABECERA.test(s))) continue;
    if (/^fecha\b/i.test(partes[0])) {
      const fecha = leerFecha(partes[1]);
      if (fecha) extra.fecha = fecha;
      else extra.raras.push(entera);
      continue;
    }
    let qty = 1;
    let peso = false;
    let [name, precio, trae, claro, sitio, caduca, duda] = partes;
    if (ES_CANTIDAD.test(partes[0])) {
      const n = aNumero(partes[0].replace(/[a-z. ]+$/i, '')) ?? 1;
      peso = /g/i.test(partes[0]) || !Number.isInteger(n); // «0,850» son kilos, no piezas
      qty = peso ? 1 : Math.max(1, n);
      [, name, precio, trae, claro, sitio, caduca, duda] = partes;
    }
    // Sin letras no hay nombre. Y en «2. PAN | 1,00» no se sabe si el 2 es la cantidad o el orden.
    const sinCantidad = numerada && !ES_CANTIDAD.test(partes[0]) && !esPago(name) && !ES_DESCUENTO.test(name);
    if (!/[a-zñáéíóú]/i.test(name) || sinCantidad || /^(cantidad|cant\.?|uds?\.?|unidades|producto|nombre)$/i.test(name)) {
      extra.raras.push(entera);
      continue;
    }
    if (ES_TOTAL.test(comparable(name))) extra.total = partes.slice(1).map(aNumero).findLast((n) => n !== undefined) ?? extra.total;
    // La bolsa no es un producto de casa, pero sí un gasto.
    if (esPago(name) && /^bolsa/i.test(name)) extra.bolsas = (extra.bolsas ?? 0) + (aNumero(precio) ?? 0) * qty;
    if (esPago(name)) continue;
    const resta = esNegativo(precio) || ES_DESCUENTO.test(name);
    if (resta && PARECE_PAGO.test(name)) continue; // 'Total descuentos' repite los que ya vienen sueltos
    if (resta) {
      const importe = aNumero(precio?.replace(/[-−–]/g, ''));
      if (importe) lineas.push({ qty: 1, name, price: -Math.round(importe * qty * 100) / 100, discount: true });
      else extra.raras.push(entera);
      continue;
    }
    if (/peso|kg/i.test(trae ?? '')) peso = true;
    const leida = { qty: peso ? 1 : qty, name, price: aNumero(precio) };
    if (peso) leida.peso = true;
    else if (/^\d{1,3}$/.test(trae ?? '') && Number(trae) > 0) leida.units = Number(trae);
    if (/[a-zñáéíóú]{2}/i.test(claro ?? '')) leida.clean = claro;
    const donde = sitio && SITIO_ESCRITO.find(([patron]) => patron.test(comparable(sitio)));
    if (donde) leida.sitio = donde[1];
    const dudas = /[a-zñáéíóú?]/i.test(duda ?? '') && !/^(no|ninguna|nada|sin dudas?)\.?$/i.test(duda) ? [duda] : [];
    if (/\d/.test(precio ?? '') && leida.price === undefined) dudas.push(`no entiendo el precio «${precio}»`);
    if (/\d/.test(caduca ?? '')) {
      const fecha = leerFecha(caduca);
      if (fecha) leida.caduca = fecha;
      else dudas.push(`no entiendo la fecha «${caduca}»`);
    }
    if (dudas.length) leida.duda = dudas.join('; ');
    lineas.push(leida);
  }
  return lineas;
}

// ---------- Recetas ----------

export const comida = (productos) =>
  productos.filter((p) => !p.freeText && !p.unplaced && p.quantity > 0 && p.location !== 'hogar');

export const diasDe = (p) => {
  const primera = primeraCaducidad(p);
  return primera ? diasHasta(primera.expiry) : null;
};

export const porUrgencia = (a, b) => (diasDe(a) ?? Infinity) - (diasDe(b) ?? Infinity) || porNombre(a, b);

function cuando(fecha) {
  const d = diasHasta(fecha);
  if (d < 0) return `CADUCADO el ${corta(fecha)}`;
  if (d === 0) return `caduca HOY (${corta(fecha)})`;
  if (d === 1) return `caduca mañana (${corta(fecha)})`;
  return `caduca el ${corta(fecha)} (en ${d} días)`;
}
/** Una fecha orientativa no permite decir que algo está caducado. */
const cuandoLote = (l) => (l.approx ? `fecha aprox. ${corta(l.expiry)}${diasHasta(l.expiry) < 0 ? ' (ya pasada: revisar)' : ''}` : cuando(l.expiry));

function describir(p) {
  const partes = [
    ...p.opened.map((a) => ({ fecha: a.expiry, texto: `1 ud. ABIERTA, ${cuando(a.expiry)}` })),
    ...p.lots.map((l) => ({ fecha: l.expiry, texto: `${l.qty} ud. ${cuandoLote(l)}` })),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((x) => x.texto);
  const sinFecha = p.quantity - p.opened.length - totalLotes(p.lots);
  if (sinFecha > 0 && partes.length) partes.push(`${sinFecha} ud. sin fecha`);
  return `- ${p.name} — ${p.quantity} ud. en ${SITIOS[p.location].nombre}${partes.length ? `: ${partes.join('; ')}` : ''}`;
}

/** Texto para pedir recetas. prioritarios: Set con los id que hay que gastar antes. */
export function textoRecetas(productos, prioritarios) {
  const todos = comida(productos).sort(porUrgencia);
  if (!todos.length) return '';
  const primero = todos.filter((p) => prioritarios.has(p.id));
  const resto = todos.filter((p) => !prioritarios.has(p.id));
  const bloque = (titulo, lista) => (lista.length ? [[titulo, ...lista.map(describir)].join('\n')] : []);
  const fecha = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return [
    PEDIR_RECETAS,
    `Hoy es ${fecha}.`,
    ...(primero.length
      ? bloque('🔴 PRIORIDAD (gastar primero, de más a menos urgente):', primero)
      : ['🔴 PRIORIDAD: nada marcado (propón recetas con lo que tengo).']),
    ...bloque('🟢 EL RESTO DE LO QUE TENGO (para completar las recetas):', resto.filter((p) => p.location !== 'congelador')),
    ...bloque('❄️ CONGELADOR (sin fecha):', resto.filter((p) => p.location === 'congelador')),
  ].join('\n\n');
}
