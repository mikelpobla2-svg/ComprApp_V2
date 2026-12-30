// Copia de seguridad: exportar, importar y traer los datos de Nevera.

import { hoy, diasHasta, esFecha } from '../util/fechas.js';
import { producto, SITIOS } from './modelo.js';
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
const conTexto = (x) => typeof x === 'string' && x.trim() !== '';
const texto = (x) => (conTexto(x) ? x : undefined);
/** Entero de 1 a 9999, o undefined. */
const cuantos = (x) => (Number(x) >= 1 && Number(x) <= 9999 ? Math.floor(Number(x)) : undefined);
/** Dos registros con el mismo identificador se pisarían: el segundo recibe otro. */
function sinRepetir(registros) {
  const ids = new Set();
  return registros.map((r) => {
    let { id } = r;
    while (ids.has(id)) id += '-2';
    ids.add(id);
    return id === r.id ? r : { ...r, id };
  });
}
// Solo fotos incrustadas o de internet: nada de otras direcciones raras.
const fotoValida = (x) => typeof x === 'string' && /^(data:image\/|https:\/\/)/.test(x);
const precioValido = (x) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : undefined);

function leerProducto(p, deNevera) {
  return producto({
    ...p,
    category: texto(p.category),
    section: texto(p.section),
    typicalDays: cuantos(p.typicalDays),
    openDays: cuantos(p.openDays),
    ideal: cuantos(p.ideal),
    price: precioValido(p.price),
    priceUnits: cuantos(p.priceUnits),
    typicalFor: SITIOS[p.typicalFor] ? p.typicalFor : undefined,
    buySite: SITIOS[p.buySite] ? p.buySite : undefined,
    image: fotoValida(p.image) ? p.image : undefined,
    lots: lista(p.lots).filter((l) => cuantos(l?.qty) && esFecha(l.expiry)).map((l) => ({ ...l, qty: cuantos(l.qty) })),
    opened: lista(p.opened).filter((a) => a && esFecha(a.expiry) && esFecha(a.openedAt))
      .map(({ lot, ...a }) => ({ ...a, ...(esFecha(lot?.expiry) && { lot }) })),
    aliases: lista(p.aliases).filter((a) => typeof a === 'string'),
    codes: lista(p.codes ?? (p.barcode ? [{ code: String(p.barcode), qty: 1 }] : []))
      .filter((c) => conTexto(c?.code)).map((c) => ({ ...c, qty: cuantos(c.qty) ?? 1 })),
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
    productos: sinRepetir(datos.products
      .filter((p) => esObjeto(p) && conTexto(p.name))
      .map((p) => leerProducto(p, deNevera))),
    compras: sinRepetir(lista(datos.purchases)
      .filter((c) => esObjeto(c) && esFecha(c.date) && Array.isArray(c.lines))
      .map((c) => ({
        ...c,
        name: texto(c.name),
        split: cuantos(c.split),
        mine: precioValido(c.mine),
        lines: c.lines
          .filter((l) => l && conTexto(l.name))
          .map(({ units, ...l }) => ({ ...l, qty: l.qty > 0 && Number.isFinite(Number(l.qty)) ? Number(l.qty) : 1, price: l.discount && l.price < 0 ? -precioValido(-l.price) : precioValido(l.price), ...(units > 1 && { units: Math.floor(units) }) })),
      }))),
    categorias: lista(datos.categories).filter(
      (c) => esObjeto(c) && conTexto(c.name) && SITIOS[c.location],
    ),
    bajas: lista(datos.waste).filter((b) => esObjeto(b) && esFecha(b.date) && conTexto(b.name))
      .map((b) => ({ ...b, qty: cuantos(b.qty) ?? 1, price: precioValido(b.price) })),
    pasillos: Array.isArray(datos.settings?.pasillos) ? datos.settings.pasillos : undefined,
  };
  copia.descartados = [
    [datos.products, copia.productos], [datos.purchases, copia.compras], [datos.categories, copia.categorias], [datos.waste, copia.bajas],
  ].reduce((t, [antes, ahora]) => t + lista(antes).length - ahora.length, 0);
  if (!copia.productos.length && !copia.compras.length) throw new Error('vacía');
  return copia;
}

const COLECCIONES = ['productos', 'compras', 'categorias', 'bajas'];

/** Cambios para guardar esos datos y, si se sustituye, borrar lo que no esté en ellos. */
function cambiosPara(datos, sustituir) {
  return COLECCIONES.flatMap((almacen) => {
    const ids = new Set(datos[almacen].map((x) => x.id));
    const sobran = sustituir ? estado[almacen]().filter((x) => !ids.has(x.id)) : [];
    return [...sobran.map((x) => estado.borrar(almacen, x.id)), ...datos[almacen].map((x) => estado.guardar(almacen, x))];
  });
}

/**
 * Importa una copia ya leída.
 *  - combinar: añade lo que falte y actualiza lo que coincida.
 *  - sustituir: deja la app exactamente como la copia.
 * Antes guarda cómo estaba todo, para poder volver atrás desde Opciones.
 */
export async function importarCopia(copia, { sustituir = false } = {}) {
  await estado.cargar(); // por si otra ventana ha guardado algo hace un instante
  await estado.ponerAjuste('antesDeImportar', { cuando: new Date().toISOString(), copia: crearCopia() });
  await estado.aplicar(cambiosPara(copia, sustituir), { exacto: true });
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
  await estado.cargar();
  const { copia } = copiaAnterior();
  const antes = { productos: copia.products, compras: copia.purchases, categorias: copia.categories, bajas: copia.waste };
  await estado.aplicar(cambiosPara(antes, true), { exacto: true });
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
