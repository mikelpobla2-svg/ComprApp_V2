// Lo que se puede hacer con un producto. Cada acción guarda, avisa y se puede deshacer.

import { hoy, corta, errorCaducidad, errorDias, textoQuedan } from './util/fechas.js';
import { euros, MAX_UNIDADES, mismoNombre, plural, simple } from './util/texto.js';
import { hacer, mensaje, preguntar, confirmar } from './util/dialogo.js';
import * as m from './datos/modelo.js';
import {
  productos, articulos, compras, buscarProducto, guardar, borrar, guardarProducto, cambiarProducto,
} from './datos/estado.js';

/** El producto tal como está ahora: una ventana abierta puede tener uno antiguo. Si se ha borrado, avisa. */
export function vigente({ id, name }) {
  const p = buscarProducto(id);
  if (!p) mensaje(`«${name}» ya no está: se ha borrado mientras tanto.`);
  return p;
}
const yaNoQuedan = (p) => { mensaje(`Ya no quedan unidades de «${p.name}».`); return null; };

/** Los productos temporales (abiertos que pasaron a la nevera) se borran al acabarse. */
const guardarOBorrar = (p) => cambiarProducto(p.id, p.ephemeral && p.quantity === 0 ? null : p);

// ---------- Entrar y salir de casa ----------

export async function pedirFecha(titulo = 'Caducidad') {
  return (await preguntar(titulo, { tipo: 'date', error: errorCaducidad })) || null;
}

/** Las n unidades ya sumadas pasan de la fecha que se les puso a la que se escriba. */
async function ponerCaducidad(antes, sumado, n) {
  const fecha = await pedirFecha(`Caducidad de ${antes.name}`);
  if (!fecha || !vigente(antes)) return;
  await hacer([guardar('productos', m.sumar(antes, n, fecha), sumado)], `${antes.name}: caduca el ${corta(fecha)}`);
}

/** precio es lo pagado por las n unidades. Sin él, el que tenía no cambia. */
export function sumarUnidades(visto, n = 1, { caducidad, precio } = {}) {
  const p = vigente(visto);
  if (!p) return null;
  const nuevo = caducidad || precio !== undefined ? m.sumar(p, n, caducidad) : m.contarPiezas(p, n);
  if (precio !== undefined) Object.assign(nuevo, { price: precio, priceUnits: n });
  const conFecha = !m.sinCaducidad(p.location);
  const nota = caducidad && conFecha ? ` · caduca el ${corta(caducidad)}` : '';
  return hacer([guardarProducto(nuevo)], `+${n} ${p.name} · ahora ${nuevo.quantity}${nota}`, {
    acciones: conFecha && !caducidad ? [['📅 Caducidad', () => ponerCaducidad(p, nuevo, n)]] : [],
  });
}

/** Tras gastar, avisa si queda poco y ofrece apuntarlo. */
function avisoStock(antes, ahora) {
  if (m.faltaStock(antes) || !m.faltaStock(ahora) || ahora.ephemeral) return { nota: '', acciones: [] };
  if (m.enLista(ahora)) return { nota: ' · queda poco: ya está en la lista', acciones: [] };
  return { nota: ' · queda poco', acciones: [['🛒 A la lista', () => ponerEnLista(ahora)]] };
}

export function gastarUnidades(visto, n = 1, { abiertasPrimero = false } = {}) {
  const p = vigente(visto);
  if (!p) return null;
  if (p.quantity === 0) return yaNoQuedan(p);
  const nuevo = m.gastar(p, n, { abiertasPrimero });
  const { nota, acciones } = avisoStock(p, nuevo);
  return hacer([guardarOBorrar(nuevo)], `−${n} ${p.name} · ahora ${nuevo.quantity}${nota}`, { acciones });
}

export async function abrirUnidad(visto) {
  let dias = visto.openDays;
  if (!dias) {
    const r = await preguntar(`¿Cuántos días dura abierto?`, {
      modo: 'numeric', tipo: 'number', valor: '4', ayuda: `Se recordará para «${visto.name}». Puedes cambiarlo al editarlo.`, error: (x) => errorDias(x || '0'),
    });
    if (r === null) return;
    dias = Number(r);
  }
  const p = vigente(visto);
  if (!p) return;
  if (!m.cerradas(p)) { yaNoQuedan(p); return; }
  const nuevo = m.abrir(p, dias);
  const fecha = nuevo.opened.at(-1).expiry;
  await hacer([guardarProducto(nuevo)], `Abierto: ${p.name} · ${textoQuedan(fecha).toLowerCase()}`);
}

export function cerrarAbierto(visto, unidad) {
  const p = vigente(visto);
  if (!p) return null;
  const nuevo = m.cerrarAbierto(p, unidad);
  return nuevo === p ? yaNoQuedan(p) : hacer([guardarProducto(nuevo)], `${p.name}: vuelve a estar sin abrir`);
}

export function terminarAbierto(visto, unidad) {
  const p = vigente(visto);
  if (!p) return null;
  const nuevo = m.terminarAbierto(p, unidad);
  if (nuevo === p) return yaNoQuedan(p);
  const { nota, acciones } = avisoStock(p, nuevo);
  return hacer([guardarOBorrar(nuevo)], `${p.name}: gastado · ahora ${nuevo.quantity}${nota}`, { acciones });
}

/** Lo que se tira se apunta aparte, para saber cuánto se desperdicia. */
export async function tirar(visto, unidad) {
  let n = 1;
  const varias = !unidad && m.cerradas(visto) > 1;
  if (varias) {
    const r = await preguntar('¿Cuántas has tirado?', { modo: 'numeric', tipo: 'number', valor: '1', aceptar: 'Tirar', ayuda: `Tienes ${m.cerradas(visto)} de «${visto.name}» sin abrir.`,
      error: (x) => (Number(x) >= 1 && Number(x) <= m.cerradas(visto) ? '' : `Pon un número del 1 al ${m.cerradas(visto)}.`) });
    if (r === null) return;
    n = Number(r);
  }
  const p = vigente(visto);
  if (!p) return;
  if (varias && n > m.cerradas(p) && m.cerradas(p)) { mensaje(`Ahora solo quedan ${m.cerradas(p)} de «${p.name}» sin abrir. No he apuntado nada.`); return; }
  const nuevo = unidad ? m.terminarAbierto(p, unidad) : m.gastar(p, n);
  if (!p.quantity || (varias && !m.cerradas(p)) || nuevo === p) { yaNoQuedan(p); return; }
  const baja = { id: m.nuevoId(), date: hoy(), productId: p.id, name: p.name, qty: n, price: m.valorUnidad(p) };
  const valor = p.price ? ` · ${euros(baja.price * n)}` : '';
  await hacer([guardarOBorrar(nuevo), guardar('bajas', baja)], `Tirado: ${n} ${p.name}${valor}`);
}

export function cambiarNivel(visto, nivel, unidad) {
  const p = vigente(visto);
  if (!p) return null;
  const nuevo = unidad ? m.nivelAbierto(p, unidad, nivel) : { ...p, level: nivel };
  return hacer([guardarProducto(nuevo)]);
}

export async function eliminar(p) {
  if (!(await confirmar(`Se borrará «${p.name}» de la app. Tus gastos no cambian.`, { titulo: '¿Eliminar producto?', aceptar: 'Eliminar', peligro: true }))) return false;
  await hacer([borrar('productos', p.id)], `«${p.name}» eliminado`);
  return true;
}

// ---------- Cambiar de sitio ----------

export function ubicar(visto, sitio) {
  const p = vigente(visto);
  if (!p) return null;
  return hacer([guardarProducto({ ...m.cambiarSitio(p, sitio), unplaced: false })], `«${p.name}» → ${m.SITIOS[sitio].nombre}`);
}

export const mismoEn = (p, sitio) => articulos().find((x) => x.id !== p.id && x.location === sitio && !x.unplaced && m.esElMismo(x, p));

/** n puede venir de una ventana abierta hace rato: se mueven las que queden, y las que hayan entrado no se tocan. */
export function moverUnidades(visto, sitio, pedidas) {
  const p = vigente(visto);
  if (!p) return null;
  const n = Math.min(pedidas, m.cerradas(p));
  if (!n) return yaNoQuedan(p);
  if (p.location === sitio) return mensaje(`«${p.name}» ya está en ${m.SITIOS[sitio].nombre}.`);
  const { origen, destino } = m.mover(p, mismoEn(p, sitio) ?? m.gemelo(p, sitio), n);
  return hacer([cambiarProducto(p.id, origen), guardarProducto(destino)], `${n} × ${p.name} → ${m.SITIOS[sitio].nombre}`);
}

export function abiertoALaNevera(visto, unidad) {
  const p = vigente(visto);
  if (!p) return null;
  const { origen, destino } = m.moverAbierto(
    p, unidad,
    mismoEn(p, 'nevera') ?? { ...m.gemelo(p, 'nevera'), min: 0, ideal: undefined, essential: false, ephemeral: true },
  );
  if (origen === p) return yaNoQuedan(p);
  return hacer([guardarOBorrar(origen), guardarProducto(destino)], `${p.name} abierto → Nevera`);
}

// ---------- Lista de la compra ----------

export function ponerEnLista(visto) {
  const p = vigente(visto);
  return p && hacer([guardarProducto(m.ponerEnLista(p))], `«${p.name}» añadido a la lista`);
}

export function quitarDeLista(visto) {
  const p = vigente(visto);
  return p && hacer([cambiarProducto(p.id, m.opQuitarDeLista(p))], `«${p.name}» quitado de la lista`);
}

export const alternarLista = (p) => (m.enLista(p) ? quitarDeLista(p) : ponerEnLista(p));
export const tachar = (p) => hacer([guardarProducto({ ...p, ticked: !p.ticked })]);

export function cambiarCantidadLista(p, d) {
  const n = m.cantidadLista(p);
  if (d > 0 && n >= MAX_UNIDADES) return mensaje(`Como mucho, ${MAX_UNIDADES} unidades.`);
  return hacer([guardarProducto({ ...p, listQty: Math.max(1, n + d) })]);
}

/** Añade [{ name, qty? }] a la lista: usa el producto que ya se llame así o lo apunta como texto. */
export function apuntar(apuntes) {
  const cambiados = new Map();
  let aviso = '';
  for (const { name, qty } of apuntes) {
    const todos = [...cambiados.values(), ...productos().filter((p) => !cambiados.has(p.id))];
    const existente = todos.find((p) => simple(p.name) === simple(name)) ?? todos.find((p) => mismoNombre(p.name, name));
    const base = existente
      ? (m.enLista(existente) ? existente : m.ponerEnLista(existente))
      : m.producto({ id: m.nuevoId(), name: name[0].toUpperCase() + name.slice(1), freeText: true, onList: true, min: 0 });
    aviso = existente && m.enLista(existente) && !qty ? `«${base.name}» ya estaba en la lista` : `«${base.name}» apuntado`;
    cambiados.set(base.id, { ...base, ticked: false, listQty: qty ?? base.listQty });
  }
  return hacer([...cambiados.values()].map(guardarProducto), cambiados.size > 1 ? `${plural(cambiados.size, 'producto')} en la lista` : aviso);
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
function comprarTexto(p, n, precio, datos) {
  return m.producto({ ...m.comprar(p, n, precio, datos), freeText: undefined, unplaced: true, pending: true, min: n > 1 ? 1 : 0 });
}

/** Todo lo tachado entra en casa y queda apuntado en Gastos. */
export function guardarTachados(datos) {
  const lista = tachados();
  if (!lista.length) return mensaje('Ya no hay nada tachado. No he guardado nada.');
  // A peso, el precio es el de todas las piezas juntas.
  const lineas = lista.map((p) => ({ name: p.name, productId: p.id, ...(p.varies
    ? { qty: 1, price: p.price, units: m.cantidadLista(p) }
    : { qty: m.cantidadLista(p), price: m.precioUd(p) }) }));
  return hacer([
    ...lista.map((p) => guardarProducto((p.freeText ? comprarTexto : m.comprar)(
      p, m.cantidadLista(p), p.price === undefined ? undefined : m.importeEstimado(p, m.cantidadLista(p)), { desde: datos?.fecha }))),
    apuntarCompra('lista', lineas, datos),
  ], `Compra guardada: ${plural(lista.length, 'producto')}`);
}
