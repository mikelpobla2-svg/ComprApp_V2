// Copia de seguridad: exportar, importar y traer los datos de Nevera.

import { hoy, diasHasta } from '../util/fechas.js';
import { producto } from './modelo.js';
import * as estado from './estado.js';

const DIAS_ENTRE_COPIAS = 14;

export function crearCopia() {
  return {
    app: 'comprapp',
    version: 1,
    exportedAt: new Date().toISOString(),
    products: estado.productos(),
    purchases: estado.compras(),
    categories: estado.categorias(),
    waste: estado.bajas(),
    settings: { pasillos: estado.ajuste('pasillos') },
  };
}

export function descargarCopia() {
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob([JSON.stringify(crearCopia())], { type: 'application/json' }));
  enlace.download = `comprapp-${hoy()}.json`;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
  return estado.ponerAjuste('ultimaCopia', hoy(), { refrescar: true });
}

/** ¿Toca recordar que haga una copia? */
export function tocaCopia() {
  if (estado.articulos().length < 5) return false;
  const pospuesto = estado.ajuste('copiaPospuesta');
  if (pospuesto && diasHasta(pospuesto) > 0) return false;
  const ultima = estado.ajuste('ultimaCopia');
  return !ultima || -diasHasta(ultima) >= DIAS_ENTRE_COPIAS;
}

const esObjeto = (x) => x && typeof x === 'object' && typeof x.id === 'string';
const lista = (x) => (Array.isArray(x) ? x : []);
const esFecha = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x);
// Solo fotos incrustadas o de internet: nada de otras direcciones raras.
const fotoValida = (x) => typeof x === 'string' && /^(data:image\/|https:\/\/)/.test(x);
const precioValido = (x) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : undefined);

function leerProducto(p, deNevera) {
  return producto({
    ...p,
    price: precioValido(p.price),
    image: fotoValida(p.image) ? p.image : undefined,
    lots: lista(p.lots).filter((l) => l?.qty > 0 && esFecha(l.expiry)),
    opened: lista(p.opened).filter((a) => a && esFecha(a.expiry) && esFecha(a.openedAt)),
    aliases: lista(p.aliases).filter((a) => typeof a === 'string'),
    codes: lista(p.codes ?? (p.barcode ? [{ code: String(p.barcode), qty: 1 }] : []))
      .filter((c) => typeof c?.code === 'string'),
    packs: Object.fromEntries(Object.entries(p.packs ?? {}).filter(([, trae]) => Number.isInteger(trae) && trae > 0)),
    // En Nevera la cantidad de la lista era siempre 1 si no la tocabas: aquí pasa a automática.
    listQty: deNevera && p.listQty === 1 ? 0 : p.listQty,
  });
}

/** Comprueba un archivo de copia (de ComprApp o de Nevera) y lo deja listo para importar. */
export function leerCopia(datos) {
  if (!datos || !Array.isArray(datos.products)) throw new Error('formato');
  const deNevera = datos.app !== 'comprapp';
  const copia = {
    app: deNevera ? 'Nevera' : 'ComprApp',
    fecha: typeof datos.exportedAt === 'string' ? datos.exportedAt.slice(0, 10) : undefined,
    productos: datos.products
      .filter((p) => esObjeto(p) && typeof p.name === 'string')
      .map((p) => leerProducto(p, deNevera)),
    compras: lista(datos.purchases)
      .filter((c) => esObjeto(c) && esFecha(c.date) && Array.isArray(c.lines))
      .map((c) => ({
        ...c,
        lines: c.lines
          .filter((l) => l && typeof l.name === 'string')
          .map(({ units, ...l }) => ({ ...l, qty: Number(l.qty) || 1, price: l.discount && l.price < 0 ? -precioValido(-l.price) : precioValido(l.price), ...(units > 1 && { units: Math.floor(units) }) })),
      })),
    categorias: lista(datos.categories).filter(
      (c) => esObjeto(c) && typeof c.name === 'string' && typeof c.location === 'string',
    ),
    bajas: lista(datos.waste).filter((b) => esObjeto(b) && esFecha(b.date)),
    pasillos: Array.isArray(datos.settings?.pasillos) ? datos.settings.pasillos : undefined,
  };
  copia.descartados =
    datos.products.length - copia.productos.length + (lista(datos.purchases).length - copia.compras.length);
  if (!copia.productos.length && !copia.compras.length) throw new Error('vacía');
  return copia;
}

const COLECCIONES = ['productos', 'compras', 'categorias', 'bajas'];

/**
 * Importa una copia ya leída.
 *  - combinar: añade lo que falte y actualiza lo que coincida.
 *  - sustituir: deja la app exactamente como la copia.
 * Antes guarda cómo estaba todo, para poder volver atrás desde Opciones.
 */
export async function importarCopia(copia, { sustituir = false } = {}) {
  await estado.ponerAjuste('antesDeImportar', { cuando: new Date().toISOString(), copia: crearCopia() });
  const cambios = [];
  for (const almacen of COLECCIONES) {
    const nuevos = new Set(copia[almacen].map((x) => x.id));
    if (sustituir) {
      for (const x of estado[almacen]()) if (!nuevos.has(x.id)) cambios.push(estado.borrar(almacen, x.id));
    }
    for (const x of copia[almacen]) cambios.push(estado.guardar(almacen, x));
  }
  await estado.aplicar(cambios);
  if (copia.pasillos) await estado.ponerAjuste('pasillos', copia.pasillos);
  // Se vuelve a leer del disco para comprobar lo que de verdad ha quedado guardado.
  await estado.cargar();
  const comprobar = (almacen) => {
    const ids = new Set(estado[almacen]().map((x) => x.id));
    return copia[almacen].filter((x) => ids.has(x.id)).length;
  };
  return {
    productos: { copia: copia.productos.length, guardados: comprobar('productos') },
    compras: { copia: copia.compras.length, guardados: comprobar('compras') },
    categorias: { copia: copia.categorias.length, guardados: comprobar('categorias') },
  };
}

export const copiaAnterior = () => estado.ajuste('antesDeImportar');

export async function deshacerImportacion() {
  const { copia } = copiaAnterior();
  const cambios = [];
  const antes = { productos: copia.products, compras: copia.purchases, categorias: copia.categories, bajas: copia.waste };
  for (const almacen of COLECCIONES) {
    const ids = new Set(antes[almacen].map((x) => x.id));
    for (const x of estado[almacen]()) if (!ids.has(x.id)) cambios.push(estado.borrar(almacen, x.id));
    for (const x of antes[almacen]) cambios.push(estado.guardar(almacen, x));
  }
  await estado.aplicar(cambios);
  await estado.ponerAjuste('antesDeImportar', null, { refrescar: true });
}

/** Pide al navegador que no borre los datos si le falta espacio. */
export async function protegerDatos() {
  try {
    return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false;
  } catch {
    return false;
  }
}
