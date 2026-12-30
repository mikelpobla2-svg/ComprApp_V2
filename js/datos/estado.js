// Los datos en memoria y la única puerta para cambiarlos: aplicar().

import { ALMACENES, leerTodo, cambiar, escribir } from './bd.js';
import { exceso, producto, claveCategoria, idCategoria } from './modelo.js';
import { juntar } from './juntar.js';

const datos = Object.fromEntries(ALMACENES.map((a) => [a, new Map()]));
const oyentes = new Set();
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('comprapp') : null;

export const productos = () => [...datos.productos.values()];
export const compras = () => [...datos.compras.values()];
export const categorias = () => [...datos.categorias.values()];
export const bajas = () => [...datos.bajas.values()];
export const buscarProducto = (id) => datos.productos.get(id);

/** Productos de verdad, sin los apuntes de texto libre de la lista. */
export const articulos = () => productos().filter((p) => !p.freeText);

export const alCambiar = (fn) => oyentes.add(fn);
const avisar = () => oyentes.forEach((fn) => fn());

export async function cargar() {
  const todo = await leerTodo();
  for (const a of ALMACENES) datos[a] = new Map(todo[a].map((x) => [x.id, x]));
  datos.productos = new Map(todo.productos.map((p) => [p.id, producto(p)]));
}

// Si la app está abierta en dos pestañas, la otra se pone al día.
canal?.addEventListener('message', () => cargar().then(avisar));

// Atajos para describir cambios. base: el dato del que se partía, si no es el que hay ahora en memoria.
export const guardar = (almacen, valor, base) => ({ almacen, id: valor.id, valor, base });
export const borrar = (almacen, id) => ({ almacen, id, valor: null });
export const guardarProducto = (p) => guardar('productos', p);

/** Guarda un producto o, si es null, borra el que tenía ese id porque ya no le quedaba nada. */
export const cambiarProducto = (id, p) => (p ? guardarProducto(p) : { ...borrar('productos', id), siVacio: true });

/** Un producto con categoría nueva la da de alta en su sitio. cats: las que ya hay. */
function categoriasNuevas(cambios, cats) {
  const extra = new Map();
  for (const { almacen, valor } of cambios) {
    if (almacen !== 'productos' || !valor || valor.freeText || !claveCategoria(valor.category)) continue;
    const existe = [...cats, ...extra.values()].some(
      (c) => c.location === valor.location && claveCategoria(c.name) === claveCategoria(valor.category),
    );
    const id = idCategoria(valor.location, valor.category);
    if (!existe) extra.set(id, { id, location: valor.location, name: valor.category.trim() });
  }
  const yaVan = new Set(cambios.filter((c) => c.almacen === 'categorias').map((c) => c.id));
  return [...extra.values()].filter((c) => !yaVan.has(c.id)).map((c) => ({ ...guardar('categorias', c), actual: null }));
}

/** No se ha guardado nada, y el mensaje explica al usuario por qué. */
export class Rechazo extends Error {
  constructor(mensaje, titulo) {
    super(mensaje);
    this.titulo = titulo;
  }
}
const noSeDeshace = () => new Rechazo('No se puede deshacer: ha cambiado después');

/** Une un cambio con lo que hay guardado ahora. Devuelve el cambio con su valor definitivo; pedido es el que traía. */
function unir(c, actual, deshacer) {
  const valor = juntar(c.base, c.valor, actual, { deshacer, siVacio: c.siVacio });
  if (valor === c.valor) return { ...c, actual, pedido: c.valor };
  if (valor !== undefined) return { ...c, actual, pedido: c.valor, valor: valor && c.almacen === 'productos' ? producto(valor) : valor };
  if (!deshacer) {
    const { name } = c.base;
    throw new Rechazo(`${name ? `«${name}»` : 'Esta compra'} se ha borrado mientras tanto. No he guardado nada.`, 'Ya no está');
  }
  // Una categoría que ha cambiado se deja como está: no impide deshacer lo demás.
  if (c.almacen === 'categorias' && (actual || !c.valor)) return { ...c, actual, pedido: c.valor, valor: actual };
  throw noSeDeshace();
}

/** Al deshacer, una categoría recién creada no se quita si ya la usa otro producto. */
function conservarUsadas(cambios, guardados) {
  const otros = new Map(guardados.map((p) => [p.id, p]));
  for (const c of cambios.filter((x) => x.almacen === 'productos')) {
    if (c.valor && c.valor !== c.pedido) otros.set(c.id, c.valor);
    else otros.delete(c.id);
  }
  return cambios.map((c) => (c.almacen === 'categorias' && !c.valor && c.actual && [...otros.values()].some((p) =>
    !p.freeText && p.location === c.actual.location && claveCategoria(p.category) === claveCategoria(c.actual.name))
    ? { ...c, valor: c.actual } : c));
}

/** Lo que se va a guardar, decidido con lo que hay en la base de datos en ese momento. */
async function decidir(pedidos, leer, { exacto, deshacer }) {
  const guardados = await Promise.all(pedidos.map((c) => leer(c.almacen, c.id)));
  let cambios = pedidos.map((c, i) => {
    const actual = !guardados[i] ? null : c.almacen === 'productos' ? producto(guardados[i]) : guardados[i];
    return exacto ? { ...c, actual } : unir(c, actual, deshacer);
  });
  const deProducto = cambios.filter((c) => c.almacen === 'productos');
  if (!exacto) {
    // Volver justo a lo de antes se puede siempre, aunque ya se pasara del máximo.
    const vigilados = deshacer ? deProducto.filter((c) => c.valor !== c.pedido) : deProducto;
    const pega = exceso(vigilados.map((c) => c.actual).filter(Boolean), vigilados.map((c) => c.valor).filter(Boolean));
    if (pega) throw deshacer ? new Rechazo(`No se puede deshacer: ${pega}`) : new Rechazo(`${pega} No he guardado nada: corrígelo y vuelve a intentarlo.`, 'Demasiado');
  }
  if (deshacer) {
    const n = (p) => p?.quantity ?? 0;
    // Lo movido ya se ha gastado en el otro sitio: devolverlo aquí lo contaría dos veces.
    if (deProducto.some((c) => n(c.actual) + n(c.pedido) < n(c.base)) &&
      deProducto.some((c) => n(c.valor) > n(c.actual))) throw noSeDeshace();
    if (cambios.some((c) => c.almacen === 'categorias')) cambios = conservarUsadas(cambios, await leer('productos'));
  }
  return deProducto.length ? [...cambios, ...categoriasNuevas(cambios, await leer('categorias'))] : cambios;
}

/**
 * Aplica cambios en la base de datos y en memoria, y refresca la pantalla.
 * Cada cambio puede llevar su base (el dato del que se partía); si no, es lo que hay en memoria.
 * Lo que otro haya cambiado desde entonces se conserva: ver juntar().
 * Devuelve los cambios contrarios, listos para deshacer. Si no se puede guardar, lanza Rechazo.
 *  - deshacer: los cambios son los contrarios que devolvió esta función.
 *  - exacto: se guardan tal cual, sin juntar nada (copias de seguridad).
 */
export async function aplicar(cambios, { exacto = false, deshacer = false } = {}) {
  if (!cambios.length) return [];
  // Si un dato sale dos veces, vale la última.
  const pedidos = [...new Map(cambios.map((c) => [`${c.almacen}|${c.id}`,
    { ...c, base: c.base === undefined ? datos[c.almacen].get(c.id) ?? null : c.base }])).values()];
  let hechos;
  try {
    hechos = await cambiar([...new Set([...pedidos.map((c) => c.almacen), 'productos', 'categorias'])],
      (leer) => decidir(pedidos, leer, { exacto, deshacer }));
  } catch (e) {
    // La memoria puede ir por detrás de otra ventana: se pone al día.
    if (e instanceof Rechazo) { await cargar(); avisar(); }
    throw e;
  }
  for (const { almacen, id, valor } of hechos) {
    if (valor === null) datos[almacen].delete(id);
    else datos[almacen].set(id, valor);
  }
  canal?.postMessage('cambio');
  avisar();
  return hechos.map(({ almacen, id, valor, actual }) => ({ almacen, id, base: valor, valor: actual })).reverse();
}

// ---------- Ajustes ----------

export const ajuste = (id, porDefecto) => datos.ajustes.get(id)?.valor ?? porDefecto;

/** Los ajustes se guardan sin refrescar la pantalla (salvo que se pida). */
export async function ponerAjuste(id, valor, { refrescar = false } = {}) {
  datos.ajustes.set(id, { id, valor });
  await escribir([{ almacen: 'ajustes', id, valor: { id, valor } }]);
  if (refrescar) avisar();
}
