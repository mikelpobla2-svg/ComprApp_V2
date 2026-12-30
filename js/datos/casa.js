// Compartir los datos de una casa: qué se apunta para enviar y cómo se junta con lo que hay en el servidor.
// Reglas puras: aquí no se toca ni la pantalla, ni la base de datos, ni internet.
//
// Un pendiente es { id, marca, deshacer, cambios: [{ almacen, id, base, valor, siVacio }], fotos, enviado? }.
// En el servidor cada producto, compra y baja lleva en «hechos» las marcas de los últimos cambios que ha recibido.
// La foto propia va aparte: el producto lleva solo su huella, en «foto».

import { producto } from './modelo.js';
import { igual, juntar } from './juntar.js';

const MAX_FOTO = 700000; // el mismo que en las reglas
const MAX_HECHOS = 30;
/** Lo ya enviado que no se ve llegar en este tiempo se da por llegado. */
export const ESPERA_ENVIADO = 30000;

export const conMarca = (almacen) => ['productos', 'compras', 'bajas'].includes(almacen);

// ---------- Fotos ----------

const esPropia = (foto) => !!foto?.startsWith('data:');
export const fotoCompartible = (foto) => !foto ||
  (/^data:image\//.test(foto) ? foto.length <= MAX_FOTO : /^https:\/\//.test(foto) && foto.length <= 2000);

/** Huella corta: dos fotos distintas dan, a efectos prácticos, huellas distintas. */
export function huella(texto) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return `${texto.length.toString(36)}-${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

/** El producto como va al servidor: con la huella en lugar de la foto. */
export function sinFoto(p) {
  if (!esPropia(p?.image)) return p;
  const { image, ...resto } = p;
  return { ...resto, foto: huella(image) };
}

// ---------- Apuntar ----------

/** El pendiente de unos cambios ya guardados aquí: actual es lo que había y valor, lo que ha quedado. null si no cambia nada. */
export function apuntar(cambios, deshacer = false) {
  const fotos = {};
  const lista = cambios.filter((c) => !igual(c.actual ?? null, c.valor)).map(({ almacen, id, valor, actual, siVacio }) => {
    const [base, nuevo] = almacen === 'productos' ? [sinFoto(actual), sinFoto(valor)] : [actual, valor];
    if (almacen === 'productos' && nuevo?.foto && nuevo.foto !== base?.foto) fotos[nuevo.foto] = valor.image;
    return { almacen, id, base: base ?? null, valor: nuevo, ...(siVacio && { siVacio }) };
  });
  return lista.length ? { marca: crypto.randomUUID(), deshacer, cambios: lista, fotos } : null;
}

/** Todo lo de este móvil, listo para estrenar una casa: cada dato, un pendiente. Las categorías van juntas: son un solo documento. */
export function apuntarTodo({ productos, compras, bajas, categorias, pasillos }) {
  const nuevo = (almacen) => (valor) => ({ almacen, id: valor.id, actual: null, valor });
  return [
    categorias.map(nuevo('categorias')),
    ...(pasillos ? [[nuevo('ajustes')(pasillos)]] : []),
    ...[['productos', productos], ['compras', compras], ['bajas', bajas]].flatMap(([a, lista]) => lista.map((x) => [nuevo(a)(x)])),
  ].map((cambios) => apuntar(cambios)).filter(Boolean);
}

// ---------- Juntar ----------

/** El dato sin las marcas: así se junta y así se ve en la app. */
function limpio(doc) {
  if (!doc) return null;
  const { hechos, ...dato } = doc;
  return dato;
}

/** undefined: no se puede, lo que había que cambiar ya no está. */
function unir(c, actual, deshacer) {
  if (c.almacen === 'ajustes') return c.valor; // el orden de los pasillos: vale el último
  const r = juntar(c.base, c.valor, actual, { deshacer, siVacio: c.siVacio });
  return r && c.almacen === 'productos' ? producto(r) : r;
}

/** Deshacer un movimiento cuando lo movido ya se ha gastado en el otro sitio lo contaría dos veces. */
export function devuelveDeMas(cambios) {
  const n = (p) => p?.quantity ?? 0;
  const deProducto = cambios.filter((c) => c.almacen === 'productos');
  return deProducto.some((c) => n(c.actual) + n(c.pedido) < n(c.base)) && deProducto.some((c) => n(c.valor) > n(c.actual));
}

/**
 * Qué hay que escribir en el servidor para aplicar un pendiente. leer(almacen, id): lo que hay allí, o null.
 *  - escribir: [{ almacen, id, valor, antes }]; valor null es borrar.
 *  - perdidos: cambios que no se han podido hacer porque ese dato se ha borrado.
 *  - noSeDeshace: era un «Deshacer» y otro lo ha cambiado después. No se escribe nada.
 */
export function resolver(p, leer) {
  const hechos = p.cambios.map((c) => {
    const antes = leer(c.almacen, c.id) ?? null;
    const actual = limpio(antes);
    return { ...c, antes, actual, pedido: c.valor, valor: unir(c, actual, p.deshacer) };
  });
  const perdidos = hechos.filter((c) => c.valor === undefined && c.almacen !== 'categorias');
  // Todo se guardó de una vez: si está la marca en uno, están hechos todos.
  if (hechos.some((c) => c.antes?.hechos?.includes(p.marca))) return { escribir: [], perdidos: [] };
  if (p.deshacer && (perdidos.length || devuelveDeMas(hechos))) return { escribir: [], perdidos: [], noSeDeshace: true };
  const escribir = hechos.filter((c) => c.valor !== undefined && (c.valor || c.antes)).map(({ almacen, id, valor, antes }) => ({
    almacen, id, antes,
    valor: valor && conMarca(almacen) ? { ...valor, hechos: [...(antes?.hechos ?? []), p.marca].slice(-MAX_HECHOS) } : valor,
  }));
  return { escribir, perdidos: perdidos.map(({ almacen, id, base }) => ({ almacen, id, name: base?.name })) };
}

/** Lo que tiene que verse aquí: lo que dice el servidor más mis pendientes que todavía no lleva. */
export function conPendientes(almacen, id, doc, pendientes) {
  const mios = pendientes.flatMap((p) => p.cambios.filter((c) => c.almacen === almacen && c.id === id).map((c) => ({ ...c, marca: p.marca, deshacer: p.deshacer })));
  // Se envían en orden: si lleva uno, lleva también los anteriores.
  const ultimo = mios.findLastIndex((c) => doc?.hechos?.includes(c.marca));
  return mios.slice(ultimo + 1).reduce((x, c) => {
    const r = unir(c, x, c.deshacer);
    return r === undefined ? x : r;
  }, limpio(doc));
}

/** ¿Lo que ha llegado del servidor incluye ya este pendiente enviado? remoto: { almacen: Map }. */
export function haLlegado(p, pendientes, remoto) {
  if (Date.now() - p.enviado > ESPERA_ENVIADO) return true;
  const siguientes = pendientes.slice(pendientes.indexOf(p));
  return p.cambios.every(({ almacen, id, valor }) => {
    if (!conMarca(almacen)) return true; // al enviarlo se vuelve a leer: ver sincro.js
    const doc = remoto[almacen]?.get(id);
    if (!doc) return !!remoto[almacen] && valor === null;
    return siguientes.some((x) => doc.hechos?.includes(x.marca) && x.cambios.some((c) => c.almacen === almacen && c.id === id));
  });
}
