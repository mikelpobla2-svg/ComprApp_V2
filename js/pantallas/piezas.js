// Piezas que se repiten en varias pantallas: tarjetas, secciones y menús.

import { h, boton, etiqueta, contador } from '../util/dom.js';
import { ventana, elegir } from '../util/dialogo.js';
import { corta, diasHasta, textoCaducidad, textoQuedan } from '../util/fechas.js';
import { euros } from '../util/texto.js';
import { emojiDe } from '../datos/clasificar.js';
import * as m from '../datos/modelo.js';
import * as acciones from '../acciones.js';
import { estaPlegado, plegar } from '../navegacion.js';
import { abrirFormulario } from '../dialogos/producto.js';
import { abrirMover } from '../dialogos/mover.js';

export const vacio = (texto, clase = '') => h('p', { class: `vacio ${clase}`.trim() }, texto);

/** Foto del producto o, si no tiene, su emoji. */
export function miniatura(p) {
  if (!p.image) return h('span', { class: 'mini', 'aria-hidden': 'true' }, emojiDe(p.name) ?? (p.freeText ? '📝' : m.SITIOS[p.location].icono));
  return h('button', { type: 'button', class: 'mini', 'aria-label': `Ver la foto de ${p.name}`, onclick: (e) => { e.stopPropagation(); verFoto(p); } },
    h('img', { src: p.image, alt: '', loading: 'lazy' }));
}

function verFoto(p) {
  ventana({ titulo: p.name, clase: 'foto', cuerpo: h('img', { src: p.image, alt: `Foto de ${p.name}` }) });
}

const claseUrgencia = (fecha) => m.urgencia(fecha);

/** Menú de acciones desde abajo. opciones: [[icono, texto, función], ...] */
export function menu(titulo, opciones) {
  const v = ventana({
    titulo, clase: 'hoja',
    cuerpo: h('div', { class: 'pila' }, opciones.filter(Boolean).map(([icono, texto, fn]) =>
      boton('fila-menu', () => { v.cerrar(); fn(); }, h('span', { 'aria-hidden': 'true' }, icono), texto))),
  });
}

async function pedirNivel(p, unidad) {
  const granel = !!p.bulk && !unidad;
  const nivel = await elegir(`¿Cuánto queda de ${p.name}?`, [
    ...m.NIVELES.map((n) => [n, m.textoNivel(n, granel)]),
    ['fin', '✓ Gastado'],
  ]);
  if (nivel === 'fin') await (unidad ? acciones.terminarAbierto(p, unidad) : acciones.gastarUnidades(p));
  else if (nivel) await acciones.cambiarNivel(p, nivel, unidad);
}

function botonNivel(p, unidad) {
  const nivel = (unidad ?? p).level ?? 'lleno';
  return h('button', {
    type: 'button', class: `nivel ${nivel}`, 'aria-label': `Nivel: ${m.textoNivel(nivel, !!p.bulk && !unidad)}. Cambiar`,
    onclick: (e) => { e.stopPropagation(); pedirNivel(p, unidad); },
  }, m.textoNivel(nivel, !!p.bulk && !unidad), ' ▾');
}

/** La parte de la tarjeta que se toca para editar. */
const info = (p, etiquetas) =>
  h('button', { type: 'button', class: 'info', onclick: () => abrirFormulario(p) },
    h('strong', {}, p.name), h('span', { class: 'etqs' }, etiquetas));

const puntos = (p, abrir) => h('button', { type: 'button', class: 'puntos', 'aria-label': `Más opciones de ${p.name}`, onclick: abrir }, '⋯');

const opcionLista = (p) => [m.enLista(p) ? '✕' : '🛒', m.enLista(p) ? 'Quitar de la lista' : 'Añadir a la lista', () => acciones.alternarLista(p)];

/** Tarjeta normal de un producto. conSitio: indica dónde está guardado. */
export function tarjeta(p, { conSitio = false } = {}) {
  const lotes = [...p.lots].sort((a, b) => a.expiry.localeCompare(b.expiry));
  const lote = lotes[0];
  const siguiente = lotes.find((l) => l.expiry !== lote.expiry);
  const agotado = p.quantity === 0;
  const etiquetas = [
    conSitio && etiqueta(`${m.SITIOS[p.location].icono} ${m.SITIOS[p.location].nombre}`),
    lote && etiqueta(textoCaducidad(lote.expiry, lote.approx), claseUrgencia(lote.expiry)),
    siguiente && etiqueta(`+${lotes.filter((l) => l !== lote).reduce((t, l) => t + l.qty, 0)} el ${corta(siguiente.expiry)}`),
    p.opened.length > 0 && etiqueta(`📂 ${p.opened.length} abierto${p.opened.length === 1 ? '' : 's'}`),
    p.price !== undefined && etiqueta(euros(p.price)),
    p.essential && etiqueta('⭐', 'acento'),
    m.pocoStock(p) && etiqueta('Poco stock', 'ambar'),
    m.enLista(p) && etiqueta('🛒 En lista', 'verde'),
    p.pending && etiqueta('📝 Sin completar', 'ambar'),
  ];
  return h('article', { class: `tarjeta ${lote ? claseUrgencia(lote.expiry) : ''}` },
    miniatura(p),
    info(p, etiquetas),
    !agotado && m.llevaNivel(p) && botonNivel(p),
    agotado
      ? boton(`pildora ${m.enLista(p) ? 'si' : ''}`, () => acciones.alternarLista(p), m.enLista(p) ? '✓ En lista' : '🛒 A la lista')
      : contador(m.cerradas(p), (d) => (d > 0 ? acciones.sumarUnidades(p) : m.cerradas(p) && acciones.gastarUnidades(p)), `de ${p.name}`),
    puntos(p, () => menu(p.name, [
      ['✏️', 'Editar', () => abrirFormulario(p)],
      !agotado && opcionLista(p),
      m.cerradas(p) > 0 && !m.sinCaducidad(p.location) && ['📂', 'Abrir una unidad', () => acciones.abrirUnidad(p)],
      m.cerradas(p) > 0 && ['🔀', 'Mover a otro sitio', () => abrirMover(p)],
      m.cerradas(p) > 0 && ['🗑️', 'Lo he tirado', () => acciones.tirar(p)],
      agotado && ['➕', 'He comprado uno', () => acciones.sumarUnidades(p)],
    ])));
}

/** Tarjeta de una unidad abierta. */
export function tarjetaAbierto(p, unidad, { conSitio = false } = {}) {
  return h('article', { class: `tarjeta ${claseUrgencia(unidad.expiry)}` },
    miniatura(p),
    info(p, [
      conSitio && etiqueta(`${m.SITIOS[p.location].icono} ${m.SITIOS[p.location].nombre}`),
      etiqueta(textoQuedan(unidad.expiry), claseUrgencia(unidad.expiry)),
      etiqueta(`Abierto el ${corta(unidad.openedAt)}`),
    ]),
    botonNivel(p, unidad),
    puntos(p, () => menu(p.name, [
      ['✓', 'Gastado', () => acciones.terminarAbierto(p, unidad)],
      ['🗑️', 'Lo he tirado', () => acciones.tirar(p, unidad)],
      opcionLista(p),
      p.location === 'despensa' && ['🧊', 'Pasarlo a la nevera', () => acciones.abiertoALaNevera(p, unidad)],
      ['✏️', 'Editar', () => abrirFormulario(p)],
    ])));
}

/**
 * Sección que se pliega. id sirve para recordar si estaba plegada;
 * botones son los de la cabecera; abierta fuerza que se vea desplegada.
 */
export function seccion({ id, titulo, clase = '', cuenta, botones = [], abierta, plegadaAlPrincipio = false }, ...contenido) {
  const clave = plegadaAlPrincipio ? `ver:${id}` : id;
  const el = h('details', { class: `seccion ${clase}`.trim(), open: abierta ?? (estaPlegado(clave) === plegadaAlPrincipio) },
    h('summary', {},
      h('span', { class: 's-titulo' }, titulo),
      cuenta !== undefined && h('span', { class: 's-cuenta' }, String(cuenta)),
      h('span', { class: 's-botones' }, botones),
      h('span', { class: 's-flecha', 'aria-hidden': 'true' }, '▾')),
    h('div', { class: 's-cuerpo' }, contenido));
  if (abierta === undefined) {
    el.addEventListener('toggle', () => plegar(clave, el.open === plegadaAlPrincipio));
  }
  return el;
}

/** Botón redondo en la cabecera de una sección (sin plegarla al tocarlo). */
export const botonSeccion = (texto, nombre, fn, desactivado = false) =>
  h('button', {
    type: 'button', class: 's-boton', 'aria-label': nombre, disabled: desactivado,
    onclick: (e) => { e.preventDefault(); e.stopPropagation(); fn(); },
  }, texto);

export const diasPara = diasHasta;
