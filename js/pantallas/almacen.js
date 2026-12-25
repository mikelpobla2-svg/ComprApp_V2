// Nevera (con el congelador), Despensa, Hogar y Caducan.

import { h, boton, etiqueta } from '../util/dom.js';
import { hacer, preguntar } from '../util/dialogo.js';
import { euros, plural, porNombre, simple } from '../util/texto.js';
import * as m from '../datos/modelo.js';
import { articulos, categorias, guardar, borrar, guardarProducto } from '../datos/estado.js';
import { refrescar } from '../navegacion.js';
import { abrirFormulario } from '../dialogos/producto.js';
import { ubicar } from '../acciones.js';
import { tarjeta, tarjetaAbierto, seccion, botonSeccion, miniatura, vacio } from './piezas.js';

let ordenando = false;
export const dejarDeOrdenar = () => { ordenando = false; };

// ---------- Categorías ----------

const SIN_ORDEN = Number.MAX_SAFE_INTEGER;
const categoriasDe = (sitio) =>
  categorias()
    .filter((c) => c.location === sitio)
    .sort((a, b) => (a.order ?? SIN_ORDEN) - (b.order ?? SIN_ORDEN) || a.name.localeCompare(b.name, 'es'));

function moverCategoria(sitio, categoria, salto) {
  const lista = categoriasDe(sitio);
  const i = lista.findIndex((c) => c.id === categoria.id);
  [lista[i], lista[i + salto]] = [lista[i + salto], lista[i]];
  return hacer(lista.map((c, order) => guardar('categorias', { ...c, order })));
}

async function renombrarCategoria(sitio, categoria) {
  const nombre = await preguntar(`Categoría «${categoria.name}»`, {
    valor: categoria.name,
    ayuda: 'Déjalo vacío para quitar la categoría. Los productos no se borran.',
  });
  if (nombre === null || nombre === categoria.name) return;
  const clave = m.claveCategoria(categoria.name);
  const afectados = articulos().filter((p) => p.location === sitio && m.claveCategoria(p.category) === clave);
  const id = m.idCategoria(sitio, nombre);
  await hacer([
    borrar('categorias', categoria.id),
    ...(nombre ? [guardar('categorias', { ...categoria, id, name: nombre })] : []),
    ...afectados.map((p) => guardarProducto({ ...p, category: nombre || undefined })),
  ], nombre ? `«${categoria.name}» → «${nombre}»` : `Categoría «${categoria.name}» quitada`);
}

// ---------- Secciones ----------

function seccionSitio(sitio, productos, buscando) {
  const cats = categoriasDe(sitio);
  const deCategoria = (c) => productos.filter((p) => m.claveCategoria(p.category) === m.claveCategoria(c.name));
  const conCategoria = new Set(cats.flatMap(deCategoria));
  const sueltos = productos.filter((p) => !conCategoria.has(p));
  const visibles = buscando ? cats.filter((c) => deCategoria(c).length) : cats;
  const { nombre, icono } = m.SITIOS[sitio];
  return seccion({
    id: sitio, clase: `sitio ${sitio}`, titulo: `${icono} ${nombre}`, cuenta: productos.length,
    abierta: buscando ? productos.length > 0 : undefined,
    botones: botonSeccion('＋', `Añadir a ${nombre}`, () => abrirFormulario(null, { location: sitio })),
  },
    sueltos.map((p) => tarjeta(p)),
    visibles.map((c, i) => seccion({
      id: `cat:${c.id}`, clase: 'categoria', titulo: c.name, cuenta: deCategoria(c).length,
      abierta: buscando || undefined,
      botones: ordenando
        ? [
          botonSeccion('▲', `Subir ${c.name}`, () => moverCategoria(sitio, c, -1), i === 0),
          botonSeccion('▼', `Bajar ${c.name}`, () => moverCategoria(sitio, c, 1), i === visibles.length - 1),
          botonSeccion('✎', `Cambiar el nombre de ${c.name}`, () => renombrarCategoria(sitio, c)),
        ]
        : botonSeccion('＋', `Añadir a ${c.name}`, () => abrirFormulario(null, { location: sitio, category: c.name })),
    }, deCategoria(c).map((p) => tarjeta(p)), !deCategoria(c).length && vacio('Vacía', 'corto'))),
    !productos.length && !visibles.length && vacio('Aún no hay nada aquí', 'corto'));
}

function seccionNuevos(nuevos) {
  return seccion({ id: 'nuevos', clase: 'nuevos', titulo: '🆕 Nuevos por ubicar', cuenta: nuevos.length },
    nuevos.map((p) => h('article', { class: 'tarjeta nuevo' },
      miniatura(p),
      h('button', { type: 'button', class: 'info', onclick: () => abrirFormulario(p) },
        h('strong', {}, p.name),
        h('span', { class: 'etqs' }, etiqueta(`×${p.quantity}`), p.price !== undefined && etiqueta(euros(p.price)))),
      h('div', { class: 'destinos' }, m.ORDEN_SITIOS.map((s) =>
        boton('', () => ubicar(p, s), `${m.SITIOS[s].icono} ${m.SITIOS[s].nombre}`))))));
}

function seccionAbiertos(lista, abierta) {
  return seccion({ id: 'abiertos', clase: 'abiertos', titulo: '📂 Abiertos', cuenta: lista.length, abierta },
    lista.map(({ p, u }) => tarjetaAbierto(p, u)));
}

/** Botones para plegar todo y para ordenar las categorías. */
function herramientas(contenido, sitios) {
  const secciones = () => [...document.querySelectorAll('main details.seccion')];
  const hayCategorias = sitios.some((s) => categoriasDe(s).length);
  if (contenido.length < 2 && !hayCategorias) return null;
  return h('div', { class: 'herramientas' },
    hayCategorias && boton(ordenando ? 'activo' : '', () => { ordenando = !ordenando; refrescar(); }, ordenando ? '✓ Listo' : '↕ Categorías'),
    boton('', () => {
      const abrir = secciones().every((s) => !s.open);
      secciones().forEach((s) => { s.open = abrir; });
    }, '⇕ Plegar / desplegar'));
}

export function almacen(pantalla) {
  return ({ busqueda }) => {
    const buscado = simple(busqueda);
    const coincide = (p) => !buscado || simple(p.name).includes(buscado) || simple(p.category).includes(buscado);
    const sitios = pantalla === 'nevera' ? ['nevera', 'congelador'] : [pantalla];
    const todos = articulos().filter(coincide).sort(porNombre);
    const nuevos = todos.filter((p) => p.unplaced);
    const aqui = todos.filter((p) => sitios.includes(p.location) && !p.unplaced);
    const cerrados = aqui.filter((p) => m.cerradas(p) > 0);
    const abiertos = aqui
      .flatMap((p) => p.opened.map((u) => ({ p, u })))
      .sort((a, b) => a.u.expiry.localeCompare(b.u.expiry));

    const contenido = [
      nuevos.length > 0 && seccionNuevos(nuevos),
      abiertos.length > 0 && seccionAbiertos(abiertos, buscado ? true : undefined),
      ...sitios.map((s) => {
        const suyos = cerrados.filter((p) => p.location === s);
        return (!buscado || suyos.length > 0) && seccionSitio(s, suyos, !!buscado);
      }),
    ].filter(Boolean);
    if (!contenido.length) contenido.push(vacio(`Aquí no hay nada con «${busqueda.trim()}».`));
    const enCasa = aqui.filter((p) => p.quantity > 0).length;
    return {
      titulo: m.SITIOS[pantalla].nombre,
      subtitulo: plural(enCasa, 'producto'),
      buscador: true,
      contenido: [!buscado && herramientas(contenido, sitios), contenido],
    };
  };
}

export function caducan() {
  const { abiertos, cerrados, total } = m.caducanPronto(articulos());
  const pronto = new Set(cerrados.map((p) => p.id));
  const semana = m.caducanPronto(articulos(), m.DIAS_SEMANA).cerrados.filter((p) => !pronto.has(p.id));
  return {
    titulo: 'Caducan pronto',
    subtitulo: total ? `${plural(total, 'cosa')} en ${m.DIAS_PRONTO} días o menos` : 'Nada urgente',
    contenido: [
      !total && vacio('Nada caduca en los próximos 3 días. 🎉'),
      abiertos.length > 0 && seccion({ id: 'cad-abiertos', clase: 'abiertos', titulo: '📂 Abiertos', cuenta: abiertos.length },
        abiertos.map(({ p, u }) => tarjetaAbierto(p, u, { conSitio: true }))),
      cerrados.length > 0 && seccion({ id: 'cad-cerrados', clase: 'urgente', titulo: '⏰ Sin abrir', cuenta: cerrados.length },
        cerrados.map((p) => tarjeta(p, { conSitio: true }))),
      semana.length > 0 && seccion({ id: 'cad-semana', titulo: '📅 Esta semana', cuenta: semana.length },
        semana.map((p) => tarjeta(p, { conSitio: true }))),
    ],
  };
}
