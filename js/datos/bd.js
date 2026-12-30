// Base de datos del dispositivo (IndexedDB). Único sitio que habla con ella.

const NOMBRE = 'comprapp';
const VERSION = 1;

export const ALMACENES = ['productos', 'compras', 'categorias', 'bajas', 'ajustes'];

const promesa = (peticion) =>
  new Promise((ok, mal) => {
    peticion.onsuccess = () => ok(peticion.result);
    peticion.onerror = () => mal(peticion.error);
  });

let conexion;

function abrir() {
  conexion ??= new Promise((ok, mal) => {
    const peticion = indexedDB.open(NOMBRE, VERSION);
    // Para cambiar la estructura: subir VERSION y añadir aquí un "if (e.oldVersion < 2)".
    peticion.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) {
        for (const almacen of ALMACENES) peticion.result.createObjectStore(almacen, { keyPath: 'id' });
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
  return conexion;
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
