import { errorUnidades, MAX_UNIDADES } from './texto.js';

/**
 * Crea un elemento: h('button', { class: 'x', onclick: fn }, 'Texto', otroElemento).
 * El texto siempre entra como texto, nunca como HTML: un nombre raro no puede romper nada.
 * Los hijos null, undefined o false se ignoran.
 */
export function h(etiqueta, atributos, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos ?? {})) {
    if (valor === undefined || valor === null) continue;
    if (clave === 'class') el.className = valor;
    else if (clave === 'style') el.style.cssText = valor;
    else if (clave in el && clave !== 'list' && clave !== 'form') el[clave] = valor;
    else if (valor !== false) el.setAttribute(clave, valor === true ? '' : valor);
  }
  el.append(...hijos.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

export const boton = (clase, onclick, ...hijos) => h('button', { type: 'button', class: clase, onclick }, ...hijos);

/** Convierte marcado propio (nunca datos del usuario) en elementos. */
export function deMarcado(html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  return t.content;
}

export const pista = (...hijos) => h('p', { class: 'pista' }, ...hijos);
export const etiqueta = (texto, tono = '') => h('span', { class: `etq ${tono}`.trim() }, texto);

/**
 * Señala la casilla mientras error(texto) devuelva un aviso, sin tocar lo escrito.
 * revisar() lo vuelve a mirar: hace falta si el valor se pone desde el código.
 */
export function conAviso(entrada, error) {
  entrada.revisar = () => entrada.setCustomValidity(error(entrada.value));
  entrada.addEventListener('input', entrada.revisar);
  entrada.revisar();
  return entrada;
}

/** Botones − n + . alCambiar recibe -1 o +1. */
export function contador(valor, alCambiar, nombre = '') {
  return h('div', { class: 'contador' },
    h('button', { type: 'button', 'aria-label': `Quitar uno ${nombre}`.trim(), onclick: () => alCambiar(-1) }, '−'),
    h('span', {}, String(valor)),
    h('button', { type: 'button', 'aria-label': `Añadir uno ${nombre}`.trim(), onclick: () => alCambiar(1) }, '+'));
}

/** Contador que guarda su propio número, con campo para escribirlo. */
export function campoNumero({ valor, min = 0, nombre, vacio, alCambiar = () => {} }) {
  const entrada = conAviso(h('input', {
    type: 'number', min: String(min), inputMode: 'numeric', value: valor ?? '',
    placeholder: vacio ?? '', 'aria-label': nombre, oninput: () => alCambiar(leer()),
  }), (x) => errorUnidades(x, valor));
  const leer = () => (entrada.value === '' ? undefined : Math.max(min, Math.floor(Number(entrada.value) || 0)));
  const paso = (d) => {
    const antes = leer() ?? (d > 0 ? min - 1 : min);
    if (d > 0 && antes >= MAX_UNIDADES) return;
    entrada.value = String(Math.max(min, antes + d));
    entrada.revisar();
    alCambiar(leer());
  };
  return {
    el: h('div', { class: 'numero' },
      boton('', () => paso(-1), '−'), entrada, boton('', () => paso(1), '+')),
    leer,
    poner: (n) => { entrada.value = n ?? ''; },
  };
}

/** Grupo de botones donde solo hay uno elegido. opciones: [[valor, texto], ...] */
export function selector(opciones, elegido, alElegir, clase = 'segmentos') {
  const botones = opciones.map(([valor, ...texto]) =>
    h('button', { type: 'button', 'aria-pressed': String(valor === elegido), onclick: () => { marcar(valor); alElegir(valor); } }, ...texto));
  const marcar = (valor) => botones.forEach((b, i) => {
    b.setAttribute('aria-pressed', String(opciones[i][0] === valor));
  });
  return h('div', { class: clase, role: 'group' }, botones);
}
