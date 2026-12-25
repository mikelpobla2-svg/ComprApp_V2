// Los campos de una línea de compra: cuántos, a qué precio y cuántas unidades trae cada uno.
// Los usan el ticket y la corrección de compras.

import { h, pista } from '../util/dom.js';
import { aNumero, enCampo, euros, plural } from '../util/texto.js';
import { precioUnidad, precioRaro } from '../datos/modelo.js';

const enteroDe = (texto) => Math.max(1, Math.floor(Number(texto) || 1));

/**
 * l es la línea { qty, price, trae } y se cambia directamente.
 * precioAnterior(): lo que costó la unidad la última vez, para avisar si se aleja mucho.
 */
export function camposLinea(l, { alCambiar, precioAnterior = () => undefined }) {
  const resultado = pista();
  const aviso = h('p', { class: 'aviso-precio', hidden: true });
  function pintar() {
    const unidad = precioUnidad(l.price, l.trae);
    resultado.hidden = l.trae < 2;
    resultado.textContent = `= ${plural(l.qty * l.trae, 'unidad', 'unidades')}${unidad === undefined ? '' : ` a ${euros(unidad)}`}`;
    const antes = precioAnterior();
    aviso.hidden = !precioRaro(antes, unidad);
    if (!aviso.hidden) aviso.textContent = `⚠️ Sale a ${euros(unidad)} la unidad y la última vez fue ${euros(antes)}. ¿Es un pack? Revisa «Trae» y el precio.`;
  }
  const campo = (texto, valor, atributos, leer) => h('label', {}, texto,
    h('input', { ...atributos, value: valor, oninput: (e) => { leer(e.target.value); pintar(); alCambiar(); } }));
  const numero = { type: 'number', min: '1', inputMode: 'numeric' };
  pintar();
  return h('div', { class: 'pila' },
    h('div', { class: 'tres' },
      campo('Cantidad', String(l.qty), numero, (x) => { l.qty = enteroDe(x); }),
      campo('Precio (€)', enCampo(l.price), { inputMode: 'decimal', placeholder: '0,00' }, (x) => { l.price = aNumero(x); }),
      campo('Trae (uds.)', String(l.trae), numero, (x) => { l.trae = enteroDe(x); })),
    resultado, aviso);
}
