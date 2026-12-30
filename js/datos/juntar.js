// Junta dos cambios hechos a la vez sobre el mismo dato, para que uno no pise al otro.
// Aquí no se toca ni la pantalla ni la base de datos.

import { comparable } from '../util/texto.js';

const esObjeto = (x) => x !== null && typeof x === 'object';
/** Un campo ausente y uno undefined son lo mismo, y approx: false es no tenerlo. */
const campos = (o) => Object.keys(o).filter((k) => o[k] !== undefined && !(k === 'approx' && o[k] === false));

/** ¿Dicen lo mismo? El orden de las propiedades no cuenta. */
export function igual(a, b) {
  if (Object.is(a, b)) return true;
  if (!esObjeto(a) || !esObjeto(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const suyos = campos(a);
  return suyos.length === campos(b).length && suyos.every((k) => igual(a[k], b[k]));
}

// Campos que solo tienen sentido juntos: se cambian a la vez o no se cambian.
// foto solo existe en el servidor: es la huella de una foto propia, que sustituye a la de internet (image).
const GRUPOS = [['price', 'priceUnits'], ['typicalDays', 'typicalFor'], ['split', 'mine'], ['image', 'foto']];

const claveLote = (l) => `${l.expiry}|${!!l.approx}|${l.rel ?? ''}`;
const mismoAbierto = (a, b) => a.openedAt === b.openedAt && a.expiry === b.expiry;
const mismaLinea = (a, b) => !!a.discount === !!b.discount &&
  (a.productId || b.productId ? a.productId === b.productId : comparable(a.name) === comparable(b.name));

function juntarLotes(base, nuevo, actual) {
  const lotes = new Map();
  for (const [lista, signo] of [[actual, 1], [nuevo, 1], [base, -1]]) {
    for (const l of lista) lotes.set(claveLote(l), { ...l, qty: (lotes.get(claveLote(l))?.qty ?? 0) + signo * l.qty });
  }
  return [...lotes.values()].filter((l) => l.qty > 0);
}

/** Lo que hay en a y no en b, contando las repetidas. */
function diferencia(a, b) {
  const resto = [...b];
  return a.filter((x) => {
    const i = resto.findIndex((y) => igual(x, y));
    if (i >= 0) resto.splice(i, 1);
    return i < 0;
  });
}

/** Unidades abiertas y líneas de compra: no tienen identificador, así que se reconocen por lo que dicen. */
function juntarLista(base, nuevo, actual, esLaMisma, deshacer) {
  const resultado = [...actual];
  const perdidas = []; // había que quitarlas, pero ya no están o han cambiado
  for (const x of diferencia(base, nuevo)) {
    let i = resultado.findIndex((y) => igual(x, y));
    // La otra ventana la cambió: vale el último en guardar, salvo al deshacer.
    if (i < 0 && !deshacer) i = resultado.findIndex((y) => esLaMisma(x, y) && !base.some((z) => igual(y, z)));
    if (i >= 0) resultado.splice(i, 1);
    else perdidas.push(x);
  }
  for (const x of diferencia(nuevo, base)) {
    // Es el cambio de una que ya no está: no se vuelve a crear.
    const i = perdidas.findIndex((y) => esLaMisma(x, y));
    if (i >= 0) perdidas.splice(i, 1);
    else resultado.push(x);
  }
  return resultado;
}

/** Elemento a elemento: base, nuevo y actual son Map. */
function juntarMapas(base, nuevo, actual, deshacer) {
  const resultado = new Map(actual);
  for (const k of new Set([...base.keys(), ...nuevo.keys()])) {
    if (igual(base.get(k), nuevo.get(k)) || (deshacer && !igual(base.get(k), actual.get(k)))) continue;
    if (nuevo.has(k)) resultado.set(k, nuevo.get(k));
    else resultado.delete(k);
  }
  return resultado;
}

const mapas = (aMapa, deMapa) => (b, n, a, deshacer) => deMapa(juntarMapas(aMapa(b), aMapa(n), aMapa(a), deshacer));
const ESPECIALES = {
  quantity: (b = 0, n = 0, a = 0) => Math.max(0, a + n - b),
  lots: (b = [], n = [], a = []) => juntarLotes(b, n, a),
  opened: (b = [], n = [], a = [], deshacer) => juntarLista(b, n, a, mismoAbierto, deshacer),
  lines: (b = [], n = [], a = [], deshacer) => juntarLista(b, n, a, mismaLinea, deshacer),
  codes: mapas((x = []) => new Map(x.map((c) => [c.code, c])), (r) => [...r.values()]),
  aliases: mapas((x = []) => new Map(x.map((c) => [c, c])), (r) => [...r.values()]),
  packs: mapas((x = {}) => new Map(Object.entries(x)), (r) => Object.fromEntries(r)),
};

/**
 * base: el dato del que se partía. nuevo: el que se quiere guardar. actual: el que hay guardado. null es «no existe».
 * Si nadie más lo ha tocado, sale nuevo tal cual; si no, a actual solo se le aplica lo que cambia de base a nuevo.
 * Devuelve null si no debe quedar nada y undefined si no se puede: lo que había que cambiar ya no está.
 *  - deshacer: lo que otro cambió después se respeta, y lo creado o borrado solo se deshace si sigue igual.
 *  - siVacio: se borra porque se quedó sin unidades; si mientras tanto han entrado más, esas se quedan.
 */
export function juntar(base, nuevo, actual, { deshacer = false, siVacio = false } = {}) {
  if (igual(base, actual)) return nuevo;
  if (deshacer && !(base && nuevo && actual)) return undefined;
  if (!nuevo && siVacio && base && actual) {
    const queda = juntar(base, { ...base, quantity: 0, lots: [], opened: [] }, actual);
    return queda.quantity > 0 ? queda : null;
  }
  if (!nuevo) return null;
  if (!actual) return undefined;
  if (!base) return { ...actual, ...nuevo };
  const resultado = { ...actual };
  for (const k of new Set([...Object.keys(base), ...Object.keys(nuevo)])) {
    if (igual(base[k], nuevo[k])) continue;
    if (ESPECIALES[k]) {
      resultado[k] = ESPECIALES[k](base[k], nuevo[k], actual[k], deshacer);
      continue;
    }
    const grupo = GRUPOS.find((g) => g.includes(k)) ?? [k];
    if (deshacer && grupo.some((c) => !igual(base[c], actual[c]))) continue;
    for (const c of grupo) if (c in base || c in nuevo || c in actual) resultado[c] = nuevo[c];
  }
  return resultado;
}
