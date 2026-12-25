// Mover unidades cerradas de un sitio a otro.

import { h, boton, campoNumero, selector, pista } from '../util/dom.js';
import { ventana } from '../util/dialogo.js';
import * as m from '../datos/modelo.js';
import { moverUnidades } from '../acciones.js';

export function abrirMover(p) {
  const tengo = m.cerradas(p);
  const destinos = m.ORDEN_SITIOS.filter((s) => s !== p.location);
  let destino = null;
  const cantidad = campoNumero({ valor: tengo === 1 ? 1 : tengo, min: 1, nombre: 'Cuántas' });
  const mover = boton('primario', () => {
    v.cerrar();
    moverUnidades(p, destino, Math.min(tengo, cantidad.leer() || 1));
  }, 'Mover');
  mover.disabled = true;
  const v = ventana({
    titulo: `Mover «${p.name}»`, clase: 'pequena',
    cuerpo: h('div', { class: 'pila' },
      pista(`Tienes ${tengo} sin abrir en ${m.SITIOS[p.location].nombre}.`),
      selector(destinos.map((s) => [s, `${m.SITIOS[s].icono} ${m.SITIOS[s].nombre}`]), null, (s) => { destino = s; mover.disabled = false; }),
      tengo > 1 && h('div', { class: 'campo' }, h('span', {}, 'Cuántas'), cantidad.el)),
    pie: [boton('', () => v.cerrar(), 'Cancelar'), mover],
  });
}
