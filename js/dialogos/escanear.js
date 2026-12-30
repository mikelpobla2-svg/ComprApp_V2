// Botón Escanear: gastar o añadir con el código, o añadir sin él.

import { h, boton } from '../util/dom.js';
import { ventana, avisar, confirmar, elegir, mensaje, hacer } from '../util/dialogo.js';
import { comparable, limpiarNombre, parecidos } from '../util/texto.js';
import * as m from '../datos/modelo.js';
import { articulos, guardarProducto } from '../datos/estado.js';
import { gastarUnidades, sumarUnidades, vigente } from '../acciones.js';
import { escanearSeguido } from '../servicios/escaner.js';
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
      opcion('gastar', '➖', 'Gastar', 'Escanea lo que has usado, uno tras otro', () => escanearSeguido(gastarCodigo)),
      opcion('anadir', '➕', 'Añadir', 'Escanea lo que has comprado, uno tras otro', () => escanearSeguido(anadirCodigo)),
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
  const elegido = lista.find((p) => p.id === id);
  return elegido && vigente(elegido);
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
  const elegido = pendientes.find((x) => x.id === id);
  if (!elegido) return id === 'no' ? null : 'cancelado';
  // ¿Entró como «1 pack»? Si el código trae varias, se pueden contar sueltas.
  const enPacks = (x) => Math.max(1, ...Object.values(x.packs ?? {}));
  const sueltas = enPacks(elegido) === 1 && ficha?.units > 1 && await confirmar(
    `Según el catálogo, este código trae ${ficha.units} unidades y en casa constan ${elegido.quantity}. ¿Las cuento sueltas? Quedarán ${m.cerradas(elegido) * ficha.units + elegido.opened.length}.`,
    { titulo: '¿Es un pack?', aceptar: 'Contar sueltas', cancelar: 'Dejarlo así' },
  );
  const foto = ficha?.image && !elegido.image && ((await traerFoto(ficha.image)) ?? ficha.image);
  // Ya no hay más esperas: se parte de cómo está ahora.
  let p = vigente(elegido);
  if (!p) return 'cancelado';
  if (sueltas && enPacks(p) === 1) p = m.desempaquetar(p, ficha.units);
  const trae = sueltas ? ficha.units : enPacks(p);
  if (leido.expiry) p = m.confirmarFecha(p, Math.min(trae, m.cerradas(p)), leido.expiry);
  // Si conserva el nombre abreviado del ticket, el del catálogo es mejor.
  const abreviado = ficha && p.aliases.some((a) => comparable(limpiarNombre(a)) === comparable(p.name));
  return {
    ...p, pending: false, codes: [...p.codes.filter((c) => c.code !== leido.code), { code: leido.code, qty: trae }],
    ...(abreviado && { name: ficha.name, aliases: [...new Set([...p.aliases, p.name])] }),
    ...(foto && !p.image && { image: foto }),
  };
}

/** Gasta uno a partir de un código ya leído. */
export async function gastarCodigo(leido) {
  const todos = conCodigo(leido.code);
  if (todos.length) {
    const conStock = todos.filter((p) => p.quantity > 0);
    if (!conStock.length) return mensaje(`«${todos[0].name}» ya estaba a cero.`);
    const p = await elegirSitio('¿De dónde lo has gastado?', conStock);
    return p && gastarUnidades(p, 1, { abiertasPrimero: true });
  }
  mensaje('Buscando el código…');
  const p = await enlazarPendiente(leido, await buscarEnCatalogo(leido.code), 'Ninguno de estos');
  if (p === 'cancelado') return undefined;
  if (p) return hacer([guardarProducto(m.gastar(p, 1, { abiertasPrimero: true }))], p.quantity ? `−1 ${p.name}` : `Código unido a «${p.name}» · ya estaba a cero`);
  return mensaje('No tengo ese código en casa.', { acciones: [['➕ Añadirlo', () => anadirCodigo(leido)]] });
}

/** Añade a partir de un código ya leído. */
export async function anadirCodigo(leido) {
  if (leido.aviso) await avisar(leido.aviso);
  const todos = conCodigo(leido.code);
  if (todos.length) {
    const p = await elegirSitio('¿Dónde lo guardas?', todos);
    if (!p) return;
    const n = p.codes.find((c) => c.code === leido.code)?.qty ?? 1;
    await sumarUnidades(p, n, { caducidad: leido.expiry, precio: leido.price });
    return;
  }
  mensaje('Producto nuevo: buscando su nombre…');
  const ficha = await buscarEnCatalogo(leido.code);
  const unido = await enlazarPendiente(leido, ficha, 'Es un producto nuevo');
  if (unido === 'cancelado') return;
  if (unido) {
    await hacer([guardarProducto(unido)], `Código unido a «${unido.name}» · ahora ${unido.quantity}`);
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
