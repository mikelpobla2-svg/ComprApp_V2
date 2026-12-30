// Ventanas, preguntas y avisos con el estilo de la app.

import { h, boton, conAviso } from './dom.js';
import { aplicar, buscarProducto } from '../datos/estado.js';
import { exceso } from '../datos/modelo.js';

/**
 * Abre una ventana. Devuelve { el, cerrar(valor), cerrado } donde "cerrado" es
 * una promesa con el valor de cierre (undefined si se cierra sin elegir).
 * Con protegida, si se ha tocado algo, salir() pregunta antes de perderlo.
 */
export function ventana({ titulo, cuerpo, pie, clase = '', cerrarFuera = true, protegida = false, tocada = false }) {
  let resolver;
  const cerrado = new Promise((ok) => { resolver = ok; });
  // Resuelve al momento: el evento 'close' del navegador puede llegar con retraso.
  const cerrar = (valor) => { resolver(valor); el.close(); };
  let preguntando = false;
  const salir = async () => {
    if (preguntando) return false;
    if (protegida && tocada) {
      preguntando = true;
      const si = await confirmar('Se perderá lo que has puesto aquí.', { titulo: '¿Salir sin guardar?', aceptar: 'Salir', cancelar: 'Seguir aquí', peligro: true });
      preguntando = false;
      if (!si) return false;
    }
    cerrar();
    return true;
  };
  const el = h('dialog', {
    class: clase, 'aria-label': titulo,
    onclose: () => { el.remove(); resolver(); },
    // Escape y el botón «Atrás» de Android.
    oncancel: (e) => { if (protegida && e.target === el) { e.preventDefault(); salir(); } },
    oninput: () => { tocada = true; },
    onclick: (e) => {
      if (cerrarFuera && e.target === el) cerrar();
      if (e.target.closest('.v-cuerpo button')) tocada = true;
    },
  },
    h('div', { class: 'v-caja' },
      h('div', { class: 'v-cabeza' }, h('h2', {}, titulo),
        h('button', { type: 'button', class: 'v-cerrar', 'aria-label': 'Cerrar', onclick: () => salir() }, '✕')),
      h('div', { class: 'v-cuerpo' }, cuerpo),
      pie && h('div', { class: 'v-pie' }, pie)));
  el.sinGuardar = () => protegida && tocada;
  el.salir = salir;
  document.body.append(el);
  el.showModal();
  return { el, cerrar, salir, cerrado };
}

/** La ventana abierta que tiene algo a medias, si la hay. */
export const ventanaSinGuardar = () => [...document.querySelectorAll('dialog[open]')].find((d) => d.sinGuardar?.());

/** ¿Está bien todo lo escrito? Si no, señala la primera casilla mala. */
export const camposBien = (el) => [...el.querySelectorAll('input')]
  .filter((i) => !i.closest('[hidden], .ignorada'))
  .every((i) => {
    i.revisar?.();
    if (!i.checkValidity()) i.closest('details')?.setAttribute('open', '');
    return i.reportValidity();
  });

/** Pregunta de sí o no. */
export async function confirmar(texto, { titulo = '¿Seguro?', aceptar = 'Aceptar', cancelar = 'Cancelar', peligro = false } = {}) {
  const v = ventana({
    titulo,
    clase: 'pequena',
    cuerpo: h('p', { class: 'texto' }, texto),
    pie: [
      boton('', () => v.cerrar(false), cancelar),
      boton(peligro ? 'peligro' : 'primario', () => v.cerrar(true), aceptar),
    ],
  });
  return (await v.cerrado) === true;
}

export async function avisar(texto, titulo = 'Aviso') {
  const v = ventana({
    titulo, clase: 'pequena',
    cuerpo: h('p', { class: 'texto' }, texto),
    pie: boton('primario', () => v.cerrar(), 'Entendido'),
  });
  await v.cerrado;
}

/** Pide un texto. error(texto): aviso si no vale; entonces la ventana sigue abierta. Devuelve null si se cancela. */
export async function preguntar(titulo, { valor = '', ayuda, modo = 'text', tipo = 'text', aceptar = 'Guardar', error = () => '' } = {}) {
  const entrada = conAviso(h('input', { type: tipo, value: valor, inputMode: modo, 'aria-label': titulo, autocomplete: 'off' }), (x) => error(x.trim()));
  const listo = () => { if (camposBien(v.el)) v.cerrar(entrada.value.trim()); };
  const v = ventana({
    titulo, clase: 'pequena',
    cuerpo: h('form', { class: 'pila', noValidate: true, onsubmit: (e) => { e.preventDefault(); listo(); } },
      entrada, ayuda && h('p', { class: 'pista' }, ayuda), h('button', { hidden: true })),
    pie: [
      boton('', () => v.cerrar(), 'Cancelar'),
      boton('primario', listo, aceptar),
    ],
  });
  entrada.focus();
  return (await v.cerrado) ?? null;
}

/** Elegir una opción de una lista: [[valor, texto, detalle?], ...]. Devuelve null si se cancela. */
export async function elegir(titulo, opciones, texto) {
  const v = ventana({
    titulo, clase: 'pequena',
    cuerpo: h('div', { class: 'pila' },
      texto && h('p', { class: 'pista' }, texto),
      opciones.map(([valor, nombre, detalle]) =>
        boton('fila-elegir', () => v.cerrar(valor), h('span', {}, nombre), detalle && h('small', {}, detalle)))),
  });
  return (await v.cerrado) ?? null;
}

// ---------- Avisos cortos abajo ----------

let reloj;

/** Mensaje que vuelve a salir tras los demás hasta que se toca uno de sus botones. */
let fijo = null;

export function ocultarMensaje() {
  clearTimeout(reloj);
  document.querySelector('#mensaje').hidden = true;
  if (fijo) mostrarFijo();
}

export function mensajeFijo(texto, acciones) {
  fijo = { texto, acciones: acciones.map(([nombre, fn]) => [nombre, () => fn(), true]) };
  if (document.querySelector('#mensaje').hidden) mostrarFijo();
}

function mostrarFijo() {
  mensaje(fijo.texto, { acciones: fijo.acciones });
  clearTimeout(reloj);
}

/** El mensaje vuelve a su sitio antes de cerrar la ventana en la que estaba. */
export function recogerMensaje(ventanaQueCierra) {
  const caja = document.querySelector('#mensaje');
  if (ventanaQueCierra.contains(caja)) document.body.append(caja);
}

/** Mensaje breve. deshacer: cambios que devolvió aplicar(). acciones: [[texto, función], ...]. */
export function mensaje(texto, { deshacer, acciones = [] } = {}) {
  const caja = document.querySelector('#mensaje');
  const opcion = (nombre, fn, quitaElFijo) => boton('', async () => { if (quitaElFijo) fijo = null; ocultarMensaje(); await fn(); }, nombre);
  caja.replaceChildren(
    h('span', {}, texto),
    ...acciones.map((a) => opcion(...a)),
    ...(deshacer?.length ? [opcion('Deshacer', () => aplicar(deshacer))] : []),
  );
  // Con la cámara abierta, el mensaje va dentro: si no, quedaría tapado.
  (document.querySelector('dialog.escaner[open]') ?? document.body).append(caja);
  caja.hidden = false;
  clearTimeout(reloj);
  reloj = setTimeout(ocultarMensaje, deshacer || acciones.length ? 7000 : 3500);
}

/** Aplica cambios y muestra el mensaje con su "Deshacer". Devuelve null si no se ha guardado. */
export async function hacer(cambios, texto, opciones = {}) {
  const deProducto = cambios.filter((c) => c.almacen === 'productos');
  const pega = exceso(deProducto.map((c) => buscarProducto(c.id)).filter(Boolean), deProducto.map((c) => c.valor).filter(Boolean));
  if (pega) {
    await avisar(`${pega} No he guardado nada: corrígelo y vuelve a intentarlo.`, 'Demasiado');
    return null;
  }
  try {
    const deshacer = await aplicar(cambios);
    if (texto) mensaje(texto, { ...opciones, deshacer });
    else ocultarMensaje(); // un "Deshacer" anterior ya no sería fiable
    return deshacer;
  } catch (e) {
    console.error(e);
    await avisar('No se ha podido guardar el cambio. Puede que el móvil no tenga espacio libre.', 'No guardado');
    return null;
  }
}
