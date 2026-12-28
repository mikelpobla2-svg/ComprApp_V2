// Ida y vuelta con la IA. La app no se conecta a ninguna: prepara el texto,
// tú lo compartes con la que quieras y aquí se entiende su respuesta.

import { aNumero, comparable, porNombre } from '../util/texto.js';
import { corta, diasHasta } from '../util/fechas.js';
import { SITIOS, primeraCaducidad, totalLotes } from '../datos/modelo.js';
import { PEDIR_RECETAS } from './instrucciones-ia.js';

const CABECERA = /^(cantidad|cant\.?|uds?\.?|unidades|producto|nombre)$/i;
const PARECE_PAGO = /^(total|subtotal|iva|entregado|cambio|tarjeta|a pagar|ahorro|has ahorrado|bolsa)\b/i;
const DE_PAGO = new Set('total subtotal iva entregado cambio tarjeta a pagar pagado ahorro ahorrado has bolsa compra ticket factura venta importe base cuota incluido reducido general eur euro euros art articulo articulos efectivo devuelto credito debito bancaria visa mastercard contactless de del en la el con su por'.split(' '));
/** 'TOTAL COMPRA' o 'IVA 10%' sí; 'TOTAL 0% FAGE' es un yogur. */
const esPago = (nombre) => PARECE_PAGO.test(nombre) && comparable(nombre).split(' ').every((p) => DE_PAGO.has(p) || /^\d+$/.test(p));
const ES_DESCUENTO = /^(descuentos?|dto|dcto|cup[oó]n)(?![a-zñáéíóú])/i;

/** '-1,50', '−1,50 €' o '1,50-' */
const esNegativo = (s) => /^\s*[-−–]\s*[\d.,]|\d\s*€?\s*[-−–]\s*$/.test(s ?? '');
const ES_CANTIDAD = /^\d+([.,]\d+)?\s*x?$/i;

/**
 * Entiende líneas "cantidad | nombre | precio | unidades que trae | nombre claro"
 * (también con ; o tabulador). Las tres últimas columnas pueden faltar.
 * Un descuento sale con discount y el precio en negativo.
 */
export function leerRespuesta(texto) {
  const lineas = [];
  for (const cruda of texto.split(/\r?\n/)) {
    const linea = cruda.replace(/`/g, '').replace(/^\s*[-*•]\s+/, '').trim();
    if (!linea || /^[\s|:\-–—]+$/.test(linea)) continue;
    const partes = linea.replace(/^\||\|$/g, '').split(/\s*[|;\t]\s*/).map((s) => s.trim());
    if (partes.filter(Boolean).length < 2 || CABECERA.test(partes[0])) continue;
    let qty = 1;
    let [name, precio, trae, claro] = partes;
    if (ES_CANTIDAD.test(partes[0])) {
      qty = Math.max(1, Math.round(aNumero(partes[0].replace(/x/i, '')) ?? 1));
      [, name, precio, trae, claro] = partes;
    }
    if (!/[a-zñáéíóú]/i.test(name) || esPago(name)) continue;
    const resta = esNegativo(precio) || ES_DESCUENTO.test(name);
    if (resta && PARECE_PAGO.test(name)) continue; // 'Total descuentos' repite los que ya vienen sueltos
    if (resta) {
      const importe = aNumero(precio?.replace(/[-−–]/g, ''));
      if (importe) lineas.push({ qty: 1, name, price: -Math.round(importe * qty * 100) / 100, discount: true });
      continue;
    }
    const leida = { qty, name, price: aNumero(precio) };
    if (/^\d{1,3}$/.test(trae ?? '') && Number(trae) > 0) leida.units = Number(trae);
    if (/[a-zñáéíóú]{2}/i.test(claro ?? '')) leida.clean = claro;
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

function describir(p) {
  const partes = [
    ...p.opened.map((a) => ({ fecha: a.expiry, texto: `1 ud. ABIERTA, ${cuando(a.expiry)}` })),
    ...p.lots.map((l) => ({ fecha: l.expiry, texto: `${l.qty} ud. ${cuando(l.expiry)}${l.approx ? ' (fecha aprox.)' : ''}` })),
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
