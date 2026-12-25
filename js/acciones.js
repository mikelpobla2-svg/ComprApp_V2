// Lo que se puede hacer con un producto. Cada acción guarda, avisa y se puede deshacer.

import { hoy, corta, textoQuedan } from './util/fechas.js';
import { euros, plural, simple } from './util/texto.js';
import { hacer, mensaje, preguntar, confirmar, elegir } from './util/dialogo.js';
import * as m from './datos/modelo.js';
import {
  productos, articulos, compras, buscarProducto, guardar, borrar, guardarProducto, cambiarProducto,
} from './datos/estado.js';

/** Los productos temporales (abiertos que pasaron a la nevera) se borran al acabarse. */
const guardarOBorrar = (p) => cambiarProducto(p.id, p.ephemeral && p.quantity === 0 ? null : p);

// ---------- Entrar y salir de casa ----------

export async function pedirFecha(titulo = 'Caducidad') {
  const fecha = await preguntar(titulo, { tipo: 'date' });
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha ?? '') ? fecha : null;
}

async function ponerCaducidad(antes, n) {
  const fecha = await pedirFecha(`Caducidad de ${antes.name}`);
  const ahora = buscarProducto(antes.id);
  if (!fecha || !ahora) return;
  const nuevo = ahora.quantity === antes.quantity + n
    ? m.sumar(antes, n, fecha)
    : m.producto({ ...ahora, lots: m.sumarLote(ahora.lots, { qty: n, expiry: fecha }) });
  await hacer([guardarProducto(nuevo)], `${antes.name}: caduca el ${corta(fecha)}`);
}

/** extra: más botones para el mensaje. */
export function sumarUnidades(p, n = 1, { caducidad, precio, extra = [] } = {}) {
  const nuevo = m.sumar(p, n, caducidad);
  if (precio !== undefined) nuevo.price = precio;
  const conFecha = !m.sinCaducidad(p.location);
  const nota = caducidad && conFecha ? ` · caduca el ${corta(caducidad)}` : '';
  return hacer([guardarProducto(nuevo)], `+${n} ${p.name} · ahora ${nuevo.quantity}${nota}`, {
    acciones: [...(conFecha && !caducidad ? [['📅 Caducidad', () => ponerCaducidad(p, n)]] : []), ...extra],
  });
}

/** Tras gastar, avisa si queda poco y ofrece apuntarlo. */
function avisoStock(antes, ahora) {
  if (m.faltaStock(antes) || !m.faltaStock(ahora) || ahora.ephemeral) return { nota: '', acciones: [] };
  if (m.enLista(ahora)) return { nota: ' · queda poco: ya está en la lista', acciones: [] };
  return { nota: ' · queda poco', acciones: [['🛒 A la lista', () => ponerEnLista(buscarProducto(ahora.id))]] };
}

export function gastarUnidades(p, n = 1, { abiertasPrimero = false, extra = [] } = {}) {
  if (p.quantity === 0) return null;
  const nuevo = m.gastar(p, n, { abiertasPrimero });
  const { nota, acciones } = avisoStock(p, nuevo);
  return hacer([guardarOBorrar(nuevo)], `−${n} ${p.name} · ahora ${nuevo.quantity}${nota}`, { acciones: [...acciones, ...extra] });
}

export async function abrirUnidad(p) {
  let dias = p.openDays;
  if (!dias) {
    const r = await preguntar(`¿Cuántos días dura abierto?`, {
      modo: 'numeric', tipo: 'number', valor: '4', ayuda: `Se recordará para «${p.name}». Puedes cambiarlo al editarlo.`,
    });
    dias = Math.floor(Number(r));
    if (!(dias > 0)) return;
  }
  const nuevo = m.abrir(p, dias);
  const fecha = nuevo.opened.at(-1).expiry;
  await hacer([guardarProducto(nuevo)], `Abierto: ${p.name} · ${textoQuedan(fecha).toLowerCase()}`);
}

export function terminarAbierto(p, unidad) {
  const nuevo = m.terminarAbierto(p, unidad);
  const { nota, acciones } = avisoStock(p, nuevo);
  return hacer([guardarOBorrar(nuevo)], `${p.name}: gastado · ahora ${nuevo.quantity}${nota}`, { acciones });
}

/** Lo que se tira se apunta aparte, para saber cuánto se desperdicia. */
export async function tirar(p, unidad) {
  let n = 1;
  if (!unidad && m.cerradas(p) > 1) {
    const r = await preguntar('¿Cuántas has tirado?', { modo: 'numeric', tipo: 'number', valor: '1', aceptar: 'Tirar', ayuda: `Tienes ${m.cerradas(p)} de «${p.name}» sin abrir.` });
    if (r === null) return;
    n = Math.min(m.cerradas(p), Math.floor(Number(r)));
    if (!(n > 0)) return;
  }
  const nuevo = unidad ? m.terminarAbierto(p, unidad) : m.gastar(p, n);
  const baja = { id: m.nuevoId(), date: hoy(), productId: p.id, name: p.name, qty: n, price: p.price };
  const valor = p.price ? ` · ${euros(p.price * n)}` : '';
  await hacer([guardarOBorrar(nuevo), guardar('bajas', baja)], `Tirado: ${n} ${p.name}${valor}`);
}

export function cambiarNivel(p, nivel, unidad) {
  const nuevo = unidad ? m.nivelAbierto(p, unidad, nivel) : { ...p, level: nivel };
  return hacer([guardarProducto(nuevo)]);
}

export async function eliminar(p) {
  if (!(await confirmar(`Se borrará «${p.name}» de la app. Tus gastos no cambian.`, { titulo: '¿Eliminar producto?', aceptar: 'Eliminar', peligro: true }))) return false;
  await hacer([borrar('productos', p.id)], `«${p.name}» eliminado`);
  return true;
}

// ---------- Cambiar de sitio ----------

export function ubicar(p, sitio) {
  return hacer([guardarProducto(m.producto({ ...p, location: sitio, unplaced: false }))], `«${p.name}» → ${m.SITIOS[sitio].nombre}`);
}

const mismoEn = (p, sitio) => articulos().find((x) => x.id !== p.id && x.location === sitio && !x.unplaced && m.esElMismo(x, p));

export function moverUnidades(p, sitio, n) {
  const { origen, destino } = m.mover(p, mismoEn(p, sitio) ?? m.gemelo(p, sitio), n);
  return hacer([cambiarProducto(p.id, origen), guardarProducto(destino)], `${n} × ${p.name} → ${m.SITIOS[sitio].nombre}`);
}

export function abiertoALaNevera(p, unidad) {
  const { origen, destino } = m.moverAbierto(
    p, unidad,
    mismoEn(p, 'nevera') ?? { ...m.gemelo(p, 'nevera'), min: 0, ideal: undefined, essential: false, ephemeral: true },
  );
  return hacer([guardarOBorrar(origen), guardarProducto(destino)], `${p.name} abierto → Nevera`);
}

// ---------- Lista de la compra ----------

export function ponerEnLista(p, { callado = false } = {}) {
  return hacer([guardarProducto(m.ponerEnLista(p))], callado ? null : `«${p.name}» añadido a la lista`);
}

export function quitarDeLista(p) {
  return hacer([cambiarProducto(p.id, m.opQuitarDeLista(p))], `«${p.name}» quitado de la lista`);
}

export const alternarLista = (p) => (m.enLista(p) ? quitarDeLista(p) : ponerEnLista(p));
export const tachar = (p) => hacer([guardarProducto({ ...p, ticked: !p.ticked })]);

export const cambiarCantidadLista = (p, d) =>
  hacer([guardarProducto({ ...p, listQty: Math.max(1, m.cantidadLista(p) + d) })]);

/** Añade lo escrito: "3 tomates" busca Tomates o lo apunta como texto, con 3 unidades. */
export async function apuntar(texto) {
  const [, numero, resto] = texto.trim().match(/^(?:(\d{1,2})\s*x?\s+)?(.+)$/i) ?? [];
  if (!resto) return;
  const existente = productos().find((p) => simple(p.name) === simple(resto));
  const base = existente
    ? (m.enLista(existente) ? existente : m.ponerEnLista(existente))
    : m.producto({ id: m.nuevoId(), name: resto[0].toUpperCase() + resto.slice(1), freeText: true, onList: true, min: 0 });
  await hacer([guardarProducto({ ...base, ticked: false, listQty: numero ? Number(numero) : base.listQty })], existente && m.enLista(existente) && !numero ? `«${existente.name}» ya estaba en la lista` : `«${base.name}» apuntado`);
}

export const tachados = () => productos().filter((p) => m.enLista(p) && p.ticked);

export function quitarTachados() {
  const lista = tachados();
  return hacer(lista.map((p) => cambiarProducto(p.id, m.opQuitarDeLista(p))), `${plural(lista.length, 'tachado')} fuera de la lista`);
}

/**
 * Cambios para apuntar una compra. Las compras de la lista del mismo día se
 * juntan en una, salvo que tengan nombre o reparto.
 */
export function apuntarCompra(origen, lineas, { fecha = hoy(), ...datos } = {}) {
  const conDatos = datos.name || datos.split || datos.mine !== undefined;
  const mismo = origen === 'lista' && !conDatos &&
    compras().find((c) => c.date === fecha && c.source === 'lista' && !c.name && !c.split && c.mine === undefined);
  return guardar('compras', mismo
    ? { ...mismo, lines: [...mismo.lines, ...lineas] }
    : { id: m.nuevoId(), date: fecha, source: origen, lines: lineas, ...datos });
}

/** Lo escrito a mano en la lista pasa a ser un producto de casa, pendiente de ubicar. */
function comprarTexto(p, n) {
  return m.producto({ ...m.comprar(p, n), freeText: undefined, unplaced: true, pending: true, min: n > 1 ? 1 : 0 });
}

/** Todo lo tachado entra en casa y queda apuntado en Gastos. */
export function guardarTachados(datos) {
  const lista = tachados();
  const lineas = lista.map((p) => ({ name: p.name, qty: m.cantidadLista(p), price: p.price, productId: p.id }));
  return hacer([
    ...lista.map((p) => guardarProducto((p.freeText ? comprarTexto : m.comprar)(p, m.cantidadLista(p)))),
    apuntarCompra('lista', lineas, datos),
  ], `Compra guardada: ${plural(lista.length, 'producto')}`);
}

export { mensaje, elegir };
