// Nombre de una compra y qué parte cuenta en tus gastos.

import { h, boton, campoNumero, selector, pista } from '../util/dom.js';
import { ventana } from '../util/dialogo.js';
import { aNumero, enCampo, euros } from '../util/texto.js';
import { compras } from '../datos/estado.js';

/** Campos de nombre y reparto. total es una función porque puede ir cambiando. */
export function camposReparto(total, datos = {}) {
  let modo = datos.mine !== undefined ? 'importe' : datos.split > 1 ? 'dividir' : 'todo';
  const nombres = [...new Set(compras().map((c) => c.name).filter(Boolean))].slice(-8);
  const nombre = h('input', { value: datos.name ?? '', placeholder: 'Nombre (p. ej. Cena con amigos)', 'aria-label': 'Nombre de la compra', autocomplete: 'off', list: 'nombres-compra' });
  const personas = campoNumero({ valor: datos.split ?? 2, min: 2, nombre: 'Entre cuántas personas', alCambiar: () => pintar() });
  const importe = h('input', { inputMode: 'decimal', placeholder: '0,00', value: enCampo(datos.mine), oninput: () => pintar() });
  const zonaPersonas = h('div', { class: 'campo' }, h('span', {}, 'Entre cuántas personas'), personas.el);
  const zonaImporte = h('label', {}, 'Lo que he pagado yo (€)', importe);
  const resumen = pista();
  const miParte = () => (modo === 'dividir' ? total() / (personas.leer() ?? 2) : modo === 'importe' ? aNumero(importe.value) : total());
  function pintar() {
    zonaPersonas.hidden = modo !== 'dividir';
    zonaImporte.hidden = modo !== 'importe';
    const parte = miParte();
    resumen.textContent = modo === 'todo' ? `Total ${euros(total())}: cuenta entero en tus gastos.` : `Total ${euros(total())}${parte === undefined ? '' : ` → tu parte ${euros(parte)}`}`;
  }
  pintar();
  return {
    el: h('div', { class: 'pila' },
      nombre, h('datalist', { id: 'nombres-compra' }, nombres.map((n) => h('option', { value: n }))),
      selector([['todo', 'Todo mío'], ['dividir', 'Dividir'], ['importe', 'Pagué yo…']], modo, (x) => { modo = x; pintar(); }),
      zonaPersonas, zonaImporte, resumen),
    pintar,
    leer: () => ({
      ...(nombre.value.trim() && { name: nombre.value.trim() }),
      ...(modo === 'dividir' && { split: personas.leer() ?? 2 }),
      ...(modo === 'importe' && aNumero(importe.value) !== undefined && { mine: aNumero(importe.value) }),
    }),
  };
}

export async function pedirReparto(titulo, total, datos, aceptar) {
  const campos = camposReparto(() => total, datos);
  const v = ventana({
    titulo, clase: 'pequena', cuerpo: campos.el,
    pie: [boton('', () => v.cerrar(), 'Cancelar'), boton('primario', () => v.cerrar(campos.leer()), aceptar)],
  });
  return (await v.cerrado) ?? null;
}
