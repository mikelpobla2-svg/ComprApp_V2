// Cocinar con lo que tengo: prepara el texto para pedir recetas a una IA.

import { h, boton, etiqueta, contador } from '../util/dom.js';
import { mensaje, avisar } from '../util/dialogo.js';
import { textoQuedan } from '../util/fechas.js';
import { simple } from '../util/texto.js';
import { textoLote } from '../datos/caducidades.js';
import * as m from '../datos/modelo.js';
import { articulos, ajuste, ponerAjuste } from '../datos/estado.js';
import { comida, diasDe, porUrgencia, textoRecetas } from '../servicios/ia.js';
import { compartirTexto, copiar } from '../servicios/compartir.js';
import { refrescar } from '../navegacion.js';
import { miniatura, seccion, vacio } from './piezas.js';

const marcas = new Map(); // lo que marcas a mano, mientras la app está abierta

const dias = () => ajuste('recetaDias', m.DIAS_PRONTO);
const marcado = (p) => marcas.get(p.id) ?? (diasDe(p) !== null && diasDe(p) <= dias());
const texto = () => textoRecetas(articulos(), new Set(comida(articulos()).filter(marcado).map((p) => p.id)));

async function enviar(forma) {
  const t = texto();
  if (!t) return mensaje('Todavía no hay comida apuntada en casa.');
  const resultado = forma === 'copiar' ? ((await copiar(t)) ? 'copiado' : 'nada') : await compartirTexto('Receta con lo que tengo', t);
  if (resultado === 'copiado') mensaje('Copiado. Pégalo en Gemini, ChatGPT o la IA que uses.');
  if (resultado === 'nada') avisar('No he podido copiarlo. Despliega «Ver el texto» y cópialo a mano.');
  return undefined;
}

function fila(p) {
  const primera = m.primeraCaducidad(p);
  return h('label', { class: `tarjeta receta-fila ${marcado(p) ? 'marcada' : ''}` },
    h('input', { type: 'checkbox', checked: marcado(p), onchange: (e) => { marcas.set(p.id, e.target.checked); refrescar(); } }),
    miniatura(p),
    h('span', { class: 'info' }, h('strong', {}, p.name),
      h('span', { class: 'etqs' }, etiqueta(`${p.quantity} ud.`),
        primera && etiqueta(primera.opened ? `📂 ${textoQuedan(primera.expiry)}` : textoLote(p, primera, m.DIAS_PRONTO), m.urgencia(primera.expiry)))));
}

export function receta({ busqueda }) {
  const todo = comida(articulos()).sort(porUrgencia);
  const buscado = simple(busqueda);
  const elegidos = todo.filter(marcado).length;
  const cambiarDias = async (d) => {
    await ponerAjuste('recetaDias', Math.min(60, Math.max(0, dias() + d)));
    refrescar();
  };
  return {
    titulo: 'Cocinar con lo que tengo',
    subtitulo: `${elegidos} para gastar primero · ${todo.length} en total`,
    buscador: true,
    contenido: [
      h('section', { class: 'panel fila' },
        h('span', {}, h('strong', {}, 'Gastar primero lo que caduca en…'), h('small', {}, 'Días. También puedes marcar a mano.')),
        contador(dias(), cambiarDias, 'día')),
      !todo.length && vacio('Aún no hay comida en casa. Añade productos y vuelve para pedir recetas.'),
      ['nevera', 'congelador', 'despensa'].map((s) => {
        const lista = todo.filter((p) => p.location === s && (!buscado || simple(p.name).includes(buscado)));
        return lista.length > 0 && seccion({
          id: `receta:${s}`, clase: `sitio ${s}`, titulo: `${m.SITIOS[s].icono} ${m.SITIOS[s].nombre}`, cuenta: lista.length, abierta: buscado ? true : undefined,
        }, lista.map(fila));
      }),
      marcas.size > 0 && boton('enlace', () => { marcas.clear(); refrescar(); }, 'Quitar mis marcas y volver a los días'),
      todo.length > 0 && h('details', { class: 'ver-texto' }, h('summary', {}, 'Ver el texto que se enviará'),
        h('textarea', { readOnly: true, rows: 10, value: texto() })),
    ],
    barra: todo.length > 0 && h('div', { class: 'barra' },
      boton('primario', () => enviar('compartir'), '📤 Pedir recetas'),
      boton('', () => enviar('copiar'), '📋 Copiar')),
  };
}
