// Los datos en memoria y la única puerta para cambiarlos: aplicar().

import { ALMACENES, alCambiarBase, borrarCasas, cambiar, casaActual, crearBaseCasa, escribir, leerTodo, usarBase } from './bd.js';
import { apuntar, apuntarTodo, conPendientes, devuelveDeMas, fotoCompartible, haLlegado, huella, movimientos, quitadas } from './casa.js';
import { exceso, producto, claveCategoria, idCategoria } from './modelo.js';
import { igual, juntar } from './juntar.js';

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
    if (devuelveDeMas(cambios)) throw noSeDeshace();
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
export function aplicar(cambios, opciones) {
  const guardado = aplicarYa(cambios, opciones);
  ultimo = guardado.catch(() => {});
  return guardado;
}
// Todos usan el almacén de productos, así que se guardan por turno: cuando acaba el último, han acabado todos.
let ultimo = Promise.resolve();
/** Espera a lo que se esté guardando: hasta entonces no está en memoria. */
export const loAnterior = () => ultimo;

async function aplicarYa(cambios, { exacto = false, deshacer = false } = {}) {
  if (!cambios.length) return [];
  // Si un dato sale dos veces, vale la última.
  const pedidos = [...new Map(cambios.map((c) => [`${c.almacen}|${c.id}`,
    { ...c, base: c.base === undefined ? datos[c.almacen].get(c.id) ?? null : c.base }])).values()];
  const enCasa = casaActual();
  if (enCasa) quitarFotosGrandes(pedidos);
  let hechos;
  try {
    // En una casa, el cambio y su pendiente de enviar se guardan a la vez.
    await cambiar([...new Set([...pedidos.map((c) => c.almacen), 'productos', 'categorias', ...(enCasa ? ['pendientes', 'ajustes'] : [])])],
      async (leer) => {
        hechos = await decidir(pedidos, leer, { exacto, deshacer });
        const pendiente = enCasa && apuntar(hechos, deshacer);
        const quita = pendiente && pendiente.cambios.filter((c) => quitadas(c) > 0).map((c) => c.id);
        if (quita?.length) {
          pendiente.vistos = [
            ...((await leer('ajustes', 'movidos'))?.valor ?? []).filter((x) => quita.includes(x.origen)).map((x) => x.marca),
            ...(await leer('pendientes')).map((x) => x.marca),
          ];
        }
        return pendiente ? [...hechos, { almacen: 'pendientes', valor: pendiente }] : hechos;
      });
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
  const cambio = { almacen: 'ajustes', id, actual: datos.ajustes.get(id), valor: { id, valor } };
  datos.ajustes.set(id, cambio.valor);
  // De los ajustes, la casa solo comparte el orden de los pasillos.
  const pendiente = casaActual() && id === 'pasillos' && apuntar([cambio]);
  await escribir(pendiente ? [cambio, { almacen: 'pendientes', valor: pendiente }] : [cambio]);
  if (pendiente) canal?.postMessage('cambio');
  if (refrescar) avisar();
}

// ---------- La casa compartida ----------

let alCambiarDeCasa = () => {};
/** fn se llama al entrar en una casa o volver a lo mío, antes de enseñar los otros datos. */
export const alCambiarCasa = (fn) => { alCambiarDeCasa = fn; };
let sinFotoGrande = () => {};
/** fn(nombre): una foto no se comparte porque pesa demasiado. */
export const alQuitarFoto = (fn) => { sinFotoGrande = fn; };

function quitarFotosGrandes(cambios) {
  for (const c of cambios) {
    if (c.almacen !== 'productos' || !c.valor || fotoCompartible(c.valor.image)) continue;
    c.valor = { ...c.valor, image: c.base?.image };
    if (!fotoCompartible(c.valor.image)) c.valor.image = undefined;
    sinFotoGrande(c.valor.name);
  }
}

async function recargar() {
  await cargar();
  alCambiarDeCasa();
  avisar();
}
alCambiarBase(() => recargar().catch(console.error));

/** Entra en una casa. Con conLoMio, la casa empieza con lo de este móvil, apuntado para enviarlo. Lo mío no se toca. */
export async function abrirCasa(id, { conLoMio = false } = {}) {
  const mio = await leerTodo();
  const { pasillos } = Object.fromEntries(mio.ajustes.map((a) => [a.id, a]));
  const deCadaUno = mio.ajustes.filter((a) => !['pasillos', 'antesDeImportar'].includes(a.id));
  let contenido = deCadaUno.map((valor) => ({ almacen: 'ajustes', valor }));
  if (conLoMio) {
    const productos = mio.productos.map((x) => ({ almacen: 'productos', valor: producto(x) }));
    quitarFotosGrandes(productos);
    const todo = { ...mio, productos: productos.map((c) => c.valor), pasillos };
    contenido = [
      ...contenido, ...productos,
      ...['compras', 'categorias', 'bajas'].flatMap((almacen) => mio[almacen].map((valor) => ({ almacen, valor }))),
      ...(pasillos ? [{ almacen: 'ajustes', valor: pasillos }] : []),
      ...apuntarTodo(todo).map((valor) => ({ almacen: 'pendientes', valor })),
    ];
  }
  await crearBaseCasa(id, contenido);
  await usarBase(id);
  await recargar();
}

/** Vuelve a lo mío, tal como estaba, y borra lo de la casa de este móvil. */
export async function dejarCasa() {
  await usarBase(null);
  await recargar();
  await borrarCasas();
}

const pendientes = () => {
  let todos;
  return cambiar(['pendientes'], async (leer) => { todos = await leer('pendientes'); return []; }).then(() => todos);
};
/** Los que faltan por enviar, en orden. */
export const porEnviar = async () => (casaActual() ? (await pendientes()).filter((p) => !p.enviado) : []);

/**
 * Deja lo guardado aquí como dice el servidor, más lo que falta por enviar. Todo en una sola operación.
 *  - remoto: { almacen: Map } con lo último que ha dicho el servidor. Lo que falte no se toca.
 *  - cuales: [[almacen, id], ...].
 *  - pendiente: { id, valor } cambia uno de los pendientes o, con null, lo quita.
 *  - fotos: Map de id de producto a { huella, image }, ya descargadas.
 * Devuelve { faltan: [[id, huella]], esperan }: fotos por descargar y si queda algo enviado que no se ha visto llegar.
 */
export async function ponerAlDia(remoto, cuales, { pendiente, fotos = new Map() } = {}) {
  const casa = casaActual();
  let faltan;
  let esperan;
  const cambios = await cambiar([...ALMACENES, 'pendientes'], async (leer) => {
    if (casa !== casaActual()) throw new Error('La casa ha cambiado');
    faltan = [];
    const antes = await leer('pendientes');
    const todos = antes.flatMap((p) => (p.id === pendiente?.id ? pendiente.valor ?? [] : [p]));
    const quedan = todos.filter((p) => !(p.enviado && haLlegado(p, todos, remoto)));
    esperan = quedan.some((p) => p.enviado);
    const tocados = antes.filter((p) => !quedan.includes(p));
    const ids = new Map([...cuales, ...tocados.flatMap((p) => p.cambios.map((c) => [c.almacen, c.id]))].map((x) => [x.join('|'), x]));
    const resultado = tocados.map((p) => ({ almacen: 'pendientes', id: p.id, valor: quedan.find((x) => x.id === p.id) ?? null }));
    for (const [almacen, id] of ids.values()) {
      if (!remoto[almacen]) continue;
      const aqui = (await leer(almacen, id)) ?? null;
      let valor = conPendientes(almacen, id, remoto[almacen].get(id), quedan);
      if (valor?.foto) {
        const { foto, ...resto } = valor;
        const bajada = fotos.get(id);
        const image = (aqui?.image && huella(aqui.image) === foto && aqui.image) ||
          quedan.find((p) => p.fotos[foto])?.fotos[foto] || (bajada?.huella === foto && bajada.image) || undefined;
        if (!image) faltan.push([id, foto]);
        valor = { ...resto, image };
      }
      if (valor && almacen === 'productos') valor = producto(valor);
      if (!igual(aqui, valor)) resultado.push({ almacen, id, valor });
    }
    if (remoto.productos) {
      // Los movimientos que este móvil ya conoce: lo que se gaste desde ahora los tiene en cuenta. No se comparte.
      const movidos = { id: 'movidos', valor: movimientos(remoto.productos).map(({ marca, origen }) => ({ marca, origen })) };
      if (!igual((await leer('ajustes', 'movidos')) ?? { ...movidos, valor: [] }, movidos)) resultado.push({ almacen: 'ajustes', id: 'movidos', valor: movidos });
    }
    return resultado;
  });
  const vistos = cambios.filter((c) => c.almacen !== 'pendientes');
  for (const { almacen, id, valor } of vistos) {
    if (valor === null) datos[almacen].delete(id);
    else datos[almacen].set(id, valor);
  }
  if (vistos.length) { canal?.postMessage('cambio'); avisar(); }
  return { faltan, esperan };
}

/** Todo lo que hay aquí de ese almacén y se comparte. */
export const compartidos = (almacen) => [...datos[almacen].keys()].filter((id) => almacen !== 'ajustes' || id === 'pasillos').map((id) => [almacen, id]);
export { borrarCasas, casaActual };
