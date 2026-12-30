// Corregir una compra ya guardada en Gastos.

import { h, boton, pista } from '../util/dom.js';
import { ventana, hacer, camposBien } from '../util/dialogo.js';
import { hoy } from '../util/fechas.js';
import { comparable, euros } from '../util/texto.js';
import * as m from '../datos/modelo.js';
import { buscarProducto, guardar, guardarProducto } from '../datos/estado.js';
import { camposLinea, filaDescuento, lineaValida, nuevoDescuento } from './linea.js';

export function corregirCompra(c) {
  let lineas = c.lines.map((original) => ({ ...original, trae: original.units ?? 1, original }));
  const fecha = h('input', { type: 'date', value: c.date, min: '2000-01-01', max: hoy() });
  const filas = h('div', { class: 'pila' });
  const estado = pista();
  const aceptar = boton('primario', () => guardarCambios(), 'Guardar');

  function resumen() {
    const validas = lineas.filter(lineaValida);
    const total = m.totalCompra({ lines: validas });
    estado.textContent = !validas.length ? 'No queda ninguna línea. Si quieres quitar la compra, usa «Eliminar».'
      : total < 0 ? 'Los descuentos suman más que la compra: revísalos.'
        : `Total ${euros(total)}${c.mine > total ? `. Tu parte (${euros(c.mine)}) es mayor: cámbiala en «Reparto».` : ''}`;
    aceptar.disabled = !validas.length || total < 0;
  }
  const fila = (l) => {
    if (l.discount) return filaDescuento(l, { alCambiar: resumen, alQuitar: () => { lineas = lineas.filter((x) => x !== l); resumen(); } });
    const el = h('div', { class: 'linea-ticket' },
      h('div', { class: 'con-boton' },
        h('input', { value: l.name, placeholder: 'Nombre', 'aria-label': 'Nombre', oninput: (e) => { l.name = e.target.value; resumen(); } }),
        h('button', { type: 'button', class: 'quitar', 'aria-label': `Quitar ${l.name || 'esta línea'}`, onclick: () => { lineas = lineas.filter((x) => x !== l); el.remove(); resumen(); } }, '✕')),
      camposLinea(l, { alCambiar: resumen }));
    return el;
  };
  filas.append(...lineas.map(fila));

  const v = ventana({
    titulo: 'Corregir compra', clase: 'alta', cerrarFuera: false, protegida: true,
    cuerpo: h('div', { class: 'pila' },
      pista('Si era un pack: Cantidad 1, el precio del pack entero y en «Trae», cuántas unidades lleva. Lo que tienes en casa no cambia.'),
      h('label', {}, 'Fecha', fecha),
      filas,
      boton('', () => { const l = { name: '', qty: 1, price: undefined, trae: 1 }; lineas.push(l); filas.append(fila(l)); filas.lastChild.querySelector('input').focus(); resumen(); }, '＋ Añadir línea'),
      boton('', () => { const l = nuevoDescuento(); lineas.push(l); filas.append(fila(l)); resumen(); }, '💸 Añadir descuento')),
    pie: [h('div', { class: 'v-estado' }, estado), boton('', () => v.salir(), 'Cancelar'), aceptar],
  });
  resumen();

  async function guardarCambios() {
    if (!camposBien(v.el)) return;
    const productos = new Map();
    const lines = lineas.filter(lineaValida).map(({ trae, original, units, ...l }) => {
      const nueva = { ...l, name: l.name.trim(), ...(trae > 1 && { units: trae }) };
      const p = original && (productos.get(l.productId) ?? buscarProducto(l.productId));
      if (p) productos.set(p.id, m.corregirPrecio(p, original, nueva, comparable(original.name)));
      return nueva;
    });
    aceptar.disabled = true; // dos toques seguidos añadirían dos veces las líneas nuevas
    if (await hacer([
      guardar('compras', { ...c, date: fecha.value || c.date, lines }, c),
      ...[...productos.values()].map(guardarProducto),
    ], 'Compra corregida')) v.cerrar();
    else resumen();
  }
}
