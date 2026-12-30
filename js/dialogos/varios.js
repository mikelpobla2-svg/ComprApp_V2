// Añadir muchos productos de golpe a partir de una foto (especias, latas...).

import { h, boton, conAviso, pista, selector } from '../util/dom.js';
import { ventana, camposBien, hacer } from '../util/dialogo.js';
import { comparable, enteroDe, errorUnidades, nombreBonito, plural } from '../util/texto.js';
import * as m from '../datos/modelo.js';
import { articulos, categorias, guardarProducto } from '../datos/estado.js';
import { PEDIR_LISTA } from '../servicios/instrucciones-ia.js';
import { pasoIA } from './con-ia.js';

export function abrirVarios() {
  let sitio = 'despensa';
  const categoria = h('input', { placeholder: 'Ej.: Especias', autocomplete: 'off', list: 'cats-varios' });
  const v = ventana({
    titulo: 'Añadir varios', clase: 'alta', cerrarFuera: false,
    cuerpo: h('div', { class: 'pila' },
      h('div', { class: 'campo' }, h('span', {}, '¿Dónde van?'),
        selector(m.ORDEN_SITIOS.map((s) => [s, h('span', {}, m.SITIOS[s].icono), m.SITIOS[s].nombre]), sitio, (s) => { sitio = s; }, 'sitios')),
      h('label', {}, 'Categoría (opcional)', categoria),
      h('datalist', { id: 'cats-varios' }, [...new Set(categorias().map((c) => c.name))].map((c) => h('option', { value: c }))),
      pasoIA({
        instrucciones: PEDIR_LISTA, titulo: 'Productos de casa', archivo: 'productos.jpg', con: 'la foto de los productos', ejemplo: '2 | Pimentón dulce',
        alLeer: (lineas, { raras }) => { v.cerrar(); revisar(lineas.filter((l) => !l.discount).map((l) => ({ nombre: nombreBonito(l.name), n: l.qty })), sitio, categoria.value.trim(), raras); },
      })),
  });
}

function revisar(lineas, sitio, categoria, raras) {
  const existente = (l) => articulos().find((p) => p.location === sitio && !p.unplaced && comparable(p.name) === comparable(l.nombre));
  const filas = h('div', { class: 'pila' });
  const pintar = () => {
    filas.replaceChildren(...lineas.map((l) => {
      const nota = h('small', {}, existente(l) ? 'Ya lo tienes: se sumará' : '');
      return h('div', { class: 'linea-ticket' },
        h('div', { class: 'varios-fila' },
          h('input', { value: l.nombre, 'aria-label': 'Nombre', oninput: (e) => { l.nombre = e.target.value; nota.textContent = existente(l) ? 'Ya lo tienes: se sumará' : ''; } }),
          conAviso(h('input', { type: 'number', min: '1', inputMode: 'numeric', value: String(l.n), 'aria-label': 'Cantidad', oninput: (e) => { l.n = enteroDe(e.target.value); } }), (x) => errorUnidades(x)),
          h('button', { type: 'button', class: 'quitar', 'aria-label': `Quitar ${l.nombre}`, onclick: () => { lineas = lineas.filter((x) => x !== l); pintar(); } }, '✕')),
        nota);
    }));
    anadir.disabled = !lineas.length;
  };
  const anadir = boton('primario', async () => {
    if (!camposBien(v.el)) return;
    const cambiados = new Map();
    for (const l of lineas.filter((x) => x.nombre.trim())) {
      const base = [...cambiados.values()].find((p) => comparable(p.name) === comparable(l.nombre)) ?? existente(l);
      const p = base
        ? m.sumar(base, l.n)
        : m.sumar(m.producto({ id: m.nuevoId(), name: l.nombre.trim(), location: sitio, quantity: 0, min: l.n > 1 ? 1 : 0, category: categoria || undefined }), l.n);
      cambiados.set(p.id, p);
    }
    anadir.disabled = true; // dos toques seguidos sumarían dos veces
    if (await hacer([...cambiados.values()].map(guardarProducto), `${plural(cambiados.size, 'producto')} en ${m.SITIOS[sitio].nombre}`)) v.cerrar();
    else anadir.disabled = false;
  }, 'Añadir');
  pintar();
  const v = ventana({
    titulo: 'Revisar', clase: 'alta', cerrarFuera: false, protegida: true, tocada: true,
    cuerpo: h('div', { class: 'pila' },
      raras.length > 0 && h('p', { class: 'aviso-precio' }, `⚠️ No he entendido ${plural(raras.length, 'línea')}: ${raras.join(' / ')}`),
      pista(`Van a ${m.SITIOS[sitio].nombre}${categoria ? ` · ${categoria}` : ''}. Corrige lo que haga falta.`), filas),
    pie: [boton('', () => v.salir(), 'Cancelar'), anadir],
  });
}
