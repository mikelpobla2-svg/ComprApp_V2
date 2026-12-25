// Guía, novedades y el aviso que sale una vez al estrenar versión.

import { h, boton } from '../util/dom.js';
import { ventana } from '../util/dialogo.js';
import { NOVEDADES, VERSION } from '../ayuda.js';
import { ajuste, ponerAjuste, compras, productos } from '../datos/estado.js';

export const fichas = (titulo, lista, opciones = {}) => ventana({
  titulo, clase: 'alta', ...opciones,
  cuerpo: h('div', { class: 'pila' }, lista.map((f) => h('section', { class: 'ficha' },
    h('h3', {}, f.titulo), f.texto && h('p', {}, f.texto), f.puntos && h('ul', {}, f.puntos.map((x) => h('li', {}, x)))))),
});

/** ¿La versión a es posterior a la b? ('1.10' es posterior a '1.9') */
export function esPosterior(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  }
  return false;
}

/** Enseña lo nuevo desde la última vez. Solo se da por leído con «Entendido». */
export async function avisarNovedades() {
  let vista = ajuste('novedadesVistas');
  if (!vista) {
    // Quien estrena la app no necesita saber qué ha cambiado. La 1.0 no lo apuntaba.
    if (!productos().length && !compras().length) return ponerAjuste('novedadesVistas', VERSION);
    vista = '1.0';
  }
  const nuevas = NOVEDADES.filter((n) => esPosterior(n.version, vista));
  if (!nuevas.length) return undefined;
  const v = fichas('🎉 Novedades', nuevas, {
    cerrarFuera: false,
    pie: boton('primario', () => v.cerrar(true), 'Entendido'),
  });
  if (await v.cerrado) await ponerAjuste('novedadesVistas', VERSION);
  return undefined;
}
