// Base de datos del dispositivo (IndexedDB). Único sitio que habla con ella.

import { firebaseConfig } from '../config.js';

const VERSION = 1;

export const ALMACENES = ['productos', 'compras', 'categorias', 'bajas', 'ajustes'];

// Lo mío está siempre en «comprapp». Lo de una casa compartida, en su propia base: aquí se apunta cuál toca abrir.
const CLAVE = 'comprapp-casa';
const baseDe = (id) => (id ? `comprapp-casa-${id}` : 'comprapp');
const casaApuntada = () => (firebaseConfig ? localStorage.getItem(CLAVE) : null);
let casa = casaApuntada();
export const casaActual = () => casa;

const promesa = (peticion) =>
  new Promise((ok, mal) => {
    peticion.onsuccess = () => ok(peticion.result);
    peticion.onerror = () => mal(peticion.error);
  });

let conexion;

function abrir() {
  conexion ??= new Promise((ok, mal) => {
    // Otra ventana ha salido de esta casa: abrirla volvería a crear su base, ya borrada.
    if (casa && casa !== casaApuntada()) throw new Error('Ya no estás en esa casa');
    const peticion = indexedDB.open(baseDe(casa), VERSION);
    // Para cambiar la estructura: subir VERSION y añadir aquí un "if (e.oldVersion < 2)".
    peticion.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) {
        for (const almacen of ALMACENES) peticion.result.createObjectStore(almacen, { keyPath: 'id' });
        if (casa) crearPendientes(peticion.result); // el navegador la había borrado: los datos vuelven del servidor
      }
    };
    peticion.onsuccess = () => {
      const bd = peticion.result;
      const cerrar = () => { bd.close(); conexion = undefined; };
      bd.onversionchange = cerrar;
      bd.onclose = () => { conexion = undefined; };
      ok(bd);
    };
    peticion.onerror = () => { conexion = undefined; mal(peticion.error); };
  });
  conexion.catch(() => { conexion = undefined; });
  return conexion;
}

// ---------- La base de la casa ----------

const crearPendientes = (bd) => bd.createObjectStore('pendientes', { keyPath: 'id', autoIncrement: true });
const borrarBase = (nombre) => promesa(indexedDB.deleteDatabase(nombre));

/** Crea la base de una casa ya con sus datos: [{ almacen, valor }]. O queda entera o no queda. */
export async function crearBaseCasa(id, contenido) {
  await borrarBase(baseDe(id));
  const peticion = indexedDB.open(baseDe(id), VERSION);
  peticion.onupgradeneeded = () => {
    for (const almacen of ALMACENES) peticion.result.createObjectStore(almacen, { keyPath: 'id' });
    crearPendientes(peticion.result);
    for (const { almacen, valor } of contenido) peticion.transaction.objectStore(almacen).put(valor);
  };
  (await promesa(peticion)).close();
}

/** Pasa a trabajar con la base de esa casa o, sin ella, con la mía. */
export async function usarBase(id) {
  const antes = conexion;
  conexion = undefined;
  casa = id;
  if (id) localStorage.setItem(CLAVE, id);
  else localStorage.removeItem(CLAVE);
  (await antes?.catch(() => null))?.close();
}

/** Otra ventana ha entrado en una casa o ha salido de ella: esta la sigue. fn se llama cuando ya apunta a la nueva. */
export const alCambiarBase = (fn) => window.addEventListener('storage', async (e) => {
  if (!firebaseConfig || e.key !== CLAVE || casa === casaApuntada()) return;
  await usarBase(casaApuntada());
  fn();
});

/** Borra las bases de casas en las que ya no estoy. */
export async function borrarCasas() {
  for (const { name } of await indexedDB.databases()) {
    if (name.startsWith('comprapp-casa-') && name !== baseDe(casa)) await borrarBase(name);
  }
}

export async function leerTodo() {
  const bd = await abrir();
  const tx = bd.transaction(ALMACENES, 'readonly');
  const listas = await Promise.all(ALMACENES.map((a) => promesa(tx.objectStore(a).getAll())));
  return Object.fromEntries(ALMACENES.map((a, i) => [a, listas[i]]));
}

/**
 * Lee y guarda en una sola operación, sin que otra ventana pueda cambiar nada en medio.
 * decidir(leer) devuelve los cambios { almacen, id, valor } (valor null = borrar); leer(almacen)
 * da todo el almacén y leer(almacen, id), un dato. O se guardan todos o no se guarda ninguno.
 */
export async function cambiar(almacenes, decidir) {
  const bd = await abrir();
  const tx = bd.transaction(almacenes, 'readwrite');
  const fin = new Promise((ok, mal) => {
    tx.oncomplete = ok;
    tx.onerror = tx.onabort = () => mal(tx.error ?? new Error('No se ha podido guardar'));
  });
  fin.catch(() => {}); // si falla antes de esperarla, el error que cuenta es el otro
  try {
    const cambios = await decidir((almacen, id) =>
      promesa(id === undefined ? tx.objectStore(almacen).getAll() : tx.objectStore(almacen).get(id)));
    for (const { almacen, id, valor } of cambios) {
      if (valor === null) tx.objectStore(almacen).delete(id);
      else tx.objectStore(almacen).put(valor);
    }
    await fin;
    return cambios;
  } catch (e) {
    try { tx.abort(); } catch { /* ya estaba cerrada */ }
    throw e;
  }
}

/** Guarda esos cambios tal cual. */
export const escribir = (cambios) => cambiar([...new Set(cambios.map((c) => c.almacen))], () => cambios);

/**
 * Lee la base de datos de la app Nevera si existe en este mismo navegador.
 * Solo lectura: no la crea, no la actualiza y no cambia nada en ella.
 */
export function leerNevera() {
  return new Promise((ok, mal) => {
    const peticion = indexedDB.open('nevera');
    peticion.onupgradeneeded = () => peticion.transaction.abort(); // no existía: no crearla
    peticion.onerror = (e) => {
      e.preventDefault();
      if (peticion.error?.name === 'AbortError') ok(null);
      else mal(peticion.error);
    };
    peticion.onsuccess = async () => {
      const bd = peticion.result;
      try {
        const almacenes = ['products', 'purchases', 'categories'].filter((a) => bd.objectStoreNames.contains(a));
        if (!almacenes.includes('products')) return ok(null);
        const tx = bd.transaction(almacenes, 'readonly');
        const listas = await Promise.all(almacenes.map((a) => promesa(tx.objectStore(a).getAll())));
        const datos = Object.fromEntries(almacenes.map((a, i) => [a, listas[i]]));
        ok({ app: 'nevera', products: datos.products, purchases: datos.purchases ?? [], categories: datos.categories ?? [] });
      } catch (e) {
        mal(e);
      } finally {
        bd.close();
      }
    };
  });
}
