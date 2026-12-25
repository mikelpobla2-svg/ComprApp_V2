// Botón Escanear: gastar o añadir con el código, o añadir sin él.

import { h, boton } from '../util/dom.js';
import { ventana, elegir, mensaje, hacer } from '../util/dialogo.js';
import { parecidos } from '../util/texto.js';
import * as m from '../datos/modelo.js';
import { articulos, guardarProducto } from '../datos/estado.js';
import { gastarUnidades, sumarUnidades } from '../acciones.js';
import { escanear } from '../servicios/escaner.js';
import { buscarEnCatalogo } from '../servicios/catalogo.js';
import { traerFoto } from '../servicios/fotos.js';
import { abrirFormulario } from './producto.js';
import { abrirVarios } from './varios.js';

export function abrirEscanear() {
  const opcion = (clase, icono, titulo, detalle, fn) =>
    boton(`opcion ${clase}`, () => { v.cerrar(); fn(); },
      h('span', { class: 'o-icono', 'aria-hidden': 'true' }, icono),
      h('span', {}, h('b', {}, titulo), h('small', {}, detalle)));
  const v = ventana({
    titulo: '¿Qué quieres hacer?', clase: 'hoja',
    cuerpo: h('div', { class: 'pila' },
      opcion('gastar', '➖', 'Gastar', 'He usado uno: escanéalo y se descuenta', escanearGasto),
      opcion('anadir', '➕', 'Añadir', 'He comprado uno: escanéalo y se suma', escanearCompra),
      opcion('', '✍️', 'A mano', 'Sin código: fruta, carne del mostrador…', () => abrirFormulario(null)),
      opcion('', '📋', 'Varios de golpe', 'Especias, latas… a partir de una foto', abrirVarios)),
  });
}

const sitio = (p) => `${m.SITIOS[p.location].icono} ${m.SITIOS[p.location].nombre}`;
const conCodigo = (codigo) => articulos()
  .filter((p) => m.tieneCodigo(p, codigo))
  .sort((a, b) => m.ORDEN_SITIOS.indexOf(a.location) - m.ORDEN_SITIOS.indexOf(b.location));

async function elegirSitio(titulo, lista) {
  if (lista.length < 2) return lista[0];
  const id = await elegir(titulo, lista.map((p) => [p.id, `${sitio(p)}`, `${p.name} · hay ${p.quantity}`]));
  return lista.find((p) => p.id === id);
}

/** ¿El código es de algo que entró por un ticket y aún no tenía código? Lo une. */
async function enlazarPendiente(leido, ficha, ninguno) {
  const pendientes = articulos().filter((p) => p.pending && !p.codes.length);
  if (!pendientes.length) return null;
  const antes = ficha ? parecidos(ficha.name, pendientes) : [];
  const id = await elegir('¿Es alguno de estos?', [
    ...[...antes, ...pendientes.filter((p) => !antes.includes(p))].slice(0, 12).map((p) => [p.id, p.name, `${p.quantity} ud.`]),
    ['no', ninguno],
  ], `${ficha ? `Has escaneado: ${ficha.name}. ` : ''}Estos entraron con una compra y no tienen código. Si eliges uno, la próxima vez lo reconoceré.`);
  const p = pendientes.find((x) => x.id === id);
  if (!p) return id === 'no' ? null : 'cancelado';
  return {
    ...p, pending: false, codes: [{ code: leido.code, qty: ficha?.units ?? 1 }],
    ...(ficha && { name: ficha.name, aliases: [...new Set([...p.aliases, p.name])], image: p.image ?? (ficha.image && ((await traerFoto(ficha.image)) ?? ficha.image)) }),
  };
}

async function escanearGasto() {
  const leido = await escanear();
  if (!leido) return;
  const otro = [['📷 Otro', escanearGasto]];
  const todos = conCodigo(leido.code);
  if (todos.length) {
    const conStock = todos.filter((p) => p.quantity > 0);
    if (!conStock.length) return mensaje(`«${todos[0].name}» ya estaba a cero.`, { acciones: otro });
    const p = await elegirSitio('¿De dónde lo has gastado?', conStock);
    return p && gastarUnidades(p, 1, { abiertasPrimero: true, extra: otro });
  }
  mensaje('Buscando el código…');
  const p = await enlazarPendiente(leido, await buscarEnCatalogo(leido.code), 'Ninguno de estos');
  if (p === 'cancelado') return undefined;
  if (p) return hacer([guardarProducto(m.gastar(p, 1, { abiertasPrimero: true }))], `−1 ${p.name}`, { acciones: otro });
  return mensaje('No tengo ese código en casa.', { acciones: [['➕ Añadirlo', () => anadirCodigo(leido)], ...otro] });
}

async function escanearCompra() {
  const leido = await escanear();
  if (leido) await anadirCodigo(leido);
}

/** Añade a partir de un código ya leído. Se exporta para poder probarlo sin cámara. */
export async function anadirCodigo(leido) {
  const todos = conCodigo(leido.code);
  if (todos.length) {
    const p = await elegirSitio('¿Dónde lo guardas?', todos);
    if (!p) return;
    const n = p.codes.find((c) => c.code === leido.code).qty;
    await sumarUnidades(p, n, { caducidad: leido.expiry, precio: leido.price, extra: [['📷 Otro', escanearCompra]] });
    return;
  }
  mensaje('Producto nuevo: buscando su nombre…');
  const ficha = await buscarEnCatalogo(leido.code);
  const unido = await enlazarPendiente(leido, ficha, 'Es un producto nuevo');
  if (unido === 'cancelado') return;
  if (unido) {
    await hacer([guardarProducto(unido)], `Código unido a «${unido.name}». La cantidad no cambia.`);
    return;
  }
  const foto = ficha?.image && ((await traerFoto(ficha.image)) ?? ficha.image);
  if (!ficha) mensaje(navigator.onLine ? 'No está en el catálogo: ponle nombre y lo recordaré.' : 'Sin conexión: ponle nombre y lo recordaré.');
  abrirFormulario(null, {
    name: ficha?.name ?? '', image: foto || undefined,
    quantity: ficha?.units ?? 1,
    codes: [{ code: leido.code, qty: ficha?.units ?? 1 }],
    price: leido.price, expiry: leido.expiry,
  });
}
