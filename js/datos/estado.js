// Los datos en memoria y la única puerta para cambiarlos: aplicar().

import { ALMACENES, leerTodo, escribir } from './bd.js';
import { producto, claveCategoria, idCategoria } from './modelo.js';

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

// Atajos para describir cambios.
export const guardar = (almacen, valor) => ({ almacen, id: valor.id, valor });
export const borrar = (almacen, id) => ({ almacen, id, valor: null });
export const guardarProducto = (p) => guardar('productos', p);

/** Guarda un producto o, si es null, borra el que tenía ese id. */
export const cambiarProducto = (id, p) => (p ? guardarProducto(p) : borrar('productos', id));

/** Un producto con categoría nueva la da de alta en su sitio. */
function categoriasNuevas(cambios) {
  const extra = new Map();
  for (const { almacen, valor } of cambios) {
    if (almacen !== 'productos' || !valor || valor.freeText || !claveCategoria(valor.category)) continue;
    const existe = [...datos.categorias.values(), ...extra.values()].some(
      (c) => c.location === valor.location && claveCategoria(c.name) === claveCategoria(valor.category),
    );
    const id = idCategoria(valor.location, valor.category);
    if (!existe) extra.set(id, { id, location: valor.location, name: valor.category.trim() });
  }
  const yaVan = new Set(cambios.filter((c) => c.almacen === 'categorias').map((c) => c.id));
  return [...extra.values()].filter((c) => !yaVan.has(c.id)).map((c) => guardar('categorias', c));
}

/**
 * Aplica cambios en la base de datos y en memoria, y refresca la pantalla.
 * Devuelve los cambios contrarios, listos para deshacer.
 */
export async function aplicar(cambios) {
  const todos = [...cambios, ...categoriasNuevas(cambios)];
  if (!todos.length) return [];
  const contrarios = todos
    .map(({ almacen, id }) => ({ almacen, id, valor: datos[almacen].get(id) ?? null }))
    .reverse();
  await escribir(todos);
  for (const { almacen, id, valor } of todos) {
    if (valor === null) datos[almacen].delete(id);
    else datos[almacen].set(id, valor);
  }
  canal?.postMessage('cambio');
  avisar();
  return contrarios;
}

// ---------- Ajustes ----------

export const ajuste = (id, porDefecto) => datos.ajustes.get(id)?.valor ?? porDefecto;

/** Los ajustes se guardan sin refrescar la pantalla (salvo que se pida). */
export async function ponerAjuste(id, valor, { refrescar = false } = {}) {
  datos.ajustes.set(id, { id, valor });
  await escribir([{ almacen: 'ajustes', id, valor: { id, valor } }]);
  if (refrescar) avisar();
}
