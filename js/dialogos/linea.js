// Los campos de una línea de compra: cuántos, a qué precio y cuántas unidades trae cada uno.
// Los usan el ticket y la corrección de compras.

import { h, boton, conAviso, pista } from '../util/dom.js';
import { aNumero, enCampo, enteroDe, errorPrecio, errorUnidades, euros, MAX_PRECIO, plural } from '../util/texto.js';
import { precioUnidad, precioRaro } from '../datos/modelo.js';

export const nuevoDescuento = () => ({ name: 'Descuento', qty: 1, price: undefined, discount: true });

/** ¿Se puede guardar? Un descuento sin importe no resta nada. */
export const lineaValida = (l) => l.name.trim() !== '' && (!l.discount || l.price < 0);

/** Fila de un descuento: se escribe en positivo y se guarda en negativo. */
export function filaDescuento(l, { alCambiar, alQuitar }) {
  const el = h('div', { class: 'linea-ticket' },
    h('div', { class: 'con-boton' },
      h('input', { value: l.name, placeholder: 'Descuento', 'aria-label': 'Nombre del descuento', oninput: (e) => { l.name = e.target.value; alCambiar(); } }),
      boton('quitar', () => { el.remove(); alQuitar(); }, '✕')),
    h('label', {}, '💸 Se resta (€)', conAviso(h('input', {
      inputMode: 'decimal', placeholder: '0,00', value: l.price === undefined ? '' : enCampo(-l.price),
      oninput: (e) => { const n = aNumero(e.target.value); l.price = n ? -n : undefined; alCambiar(); },
    }), (x) => errorPrecio(x, -(l.original?.price ?? 0)))));
  el.querySelector('.quitar').setAttribute('aria-label', 'Quitar este descuento');
  return el;
}

/**
 * l es la línea { qty, price, trae } y se cambia directamente.
 * Si l.varia, trae puede estar sin poner (undefined): falta decir cuántas son.
 * l.original: la línea ya guardada que se corrige; si se pasaba de los límites, se respeta.
 * precioAnterior(): lo que costó la unidad la última vez, para avisar si se aleja mucho.
 */
export function camposLinea(l, { alCambiar, precioAnterior = () => undefined }) {
  const resultado = pista();
  const aviso = h('p', { class: 'aviso-precio', hidden: true });
  function pintar() {
    const unidad = l.trae && precioUnidad(l.price, l.trae);
    resultado.hidden = !(l.trae > 1);
    resultado.textContent = `= ${plural(l.qty * l.trae, 'unidad', 'unidades')}${unidad === undefined ? '' : ` a ${euros(unidad)}`}`;
    const antes = precioAnterior();
    aviso.hidden = !precioRaro(antes, unidad);
    if (!aviso.hidden) aviso.textContent = `⚠️ Sale a ${euros(unidad)} la unidad y la última vez fue ${euros(antes)}. ¿Es un pack? Revisa «Trae» y el precio.`;
  }
  const { qty = 0, units = 1, price = 0 } = l.original ?? {};
  const campo = (texto, valor, atributos, leer, error) => h('label', {}, texto,
    conAviso(h('input', { ...atributos, value: valor, oninput: (e) => { leer(e.target.value); pintar(); alCambiar(); } }), error));
  const muchas = () => errorUnidades(l.qty * (l.trae ?? 1), qty * units);
  const caro = (x) => errorPrecio(x, price) || (l.price * l.qty > Math.max(MAX_PRECIO, price * qty) ? `Entre todas pasan de ${MAX_PRECIO} €, que es lo máximo por producto.` : '');
  const numero = { type: 'number', min: '1', inputMode: 'numeric' };
  pintar();
  return h('div', { class: 'pila' },
    h('div', { class: 'tres' },
      campo('Cantidad', String(l.qty), numero, (x) => { l.qty = enteroDe(x); }, muchas),
      campo('Precio (€)', enCampo(l.price), { inputMode: 'decimal', placeholder: '0,00' }, (x) => { l.price = aNumero(x); }, caro),
      campo('Trae (uds.)', String(l.trae ?? ''), { ...numero, placeholder: '¿?' }, (x) => { l.trae = l.varia && !(Number(x) >= 1) ? undefined : enteroDe(x); }, muchas)),
    resultado, aviso);
}
