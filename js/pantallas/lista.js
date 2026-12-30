// Lista de la compra y modo compra.

import { h, boton, conAviso, etiqueta, contador, campoNumero } from '../util/dom.js';
import { mensaje, ventana, hacer, elegir, avisar, camposBien } from '../util/dialogo.js';
import { COMA, euros, leerApuntes, MAX_UNIDADES, plural, porNombre, simple, enCampo, errorPrecio, precioDeCampo } from '../util/texto.js';
import * as m from '../datos/modelo.js';
import { PASILLOS, ORDEN_PASILLOS, pasilloDe } from '../datos/clasificar.js';
import { productos, articulos, ajuste, buscarProducto, guardar as guardarEn } from '../datos/estado.js';
import * as acciones from '../acciones.js';
import { compartirTexto } from '../servicios/compartir.js';
import { ir } from '../navegacion.js';
import { abrirFormulario } from '../dialogos/producto.js';
import { abrirTicket } from '../dialogos/ticket.js';
import { pedirReparto } from '../dialogos/reparto.js';
import { miniatura, tarjeta, seccion, vacio } from './piezas.js';

const enLaLista = () => productos().filter(m.enLista).sort(porNombre);
const importe = (lista) => lista.reduce((t, p) => t + m.importeEstimado(p, m.cantidadLista(p)), 0);

/** El orden de los pasillos lo eliges en Opciones; los que falten van al final. */
export function ordenPasillos() {
  const elegido = (ajuste('pasillos') ?? []).filter((p) => PASILLOS[p]);
  return [...elegido, ...ORDEN_PASILLOS.filter((p) => !elegido.includes(p))];
}

const porPasillos = (lista) =>
  ordenPasillos()
    .map((id) => ({ ...PASILLOS[id], id, productos: lista.filter((p) => pasilloDe(p) === id) }))
    .filter((g) => g.productos.length);

const cabeceraPasillo = (g) => h('h3', { class: 'pasillo' }, `${g.icono} ${g.nombre}`);

// ---------- Apuntar rápido ----------
// El campo se conserva entre refrescos para no perder lo escrito ni el teclado.

const campo = h('input', {
  type: 'text', placeholder: 'Apuntar… (p. ej. 3 tomates, pan)', 'aria-label': 'Apuntar en la lista', autocomplete: 'off', enterKeyHint: 'done',
});
const sugerencias = h('div', { class: 'sugerencias' });
const apuntador = h('form', { class: 'apuntar', onsubmit: (e) => { e.preventDefault(); apuntar(); } },
  campo, h('button', { class: 'primario', 'aria-label': 'Apuntar' }, '＋'));

const leer = (texto) => leerApuntes(texto, (nombre) => productos().some((p) => simple(p.name) === simple(nombre)));

async function apuntar(apuntes = leer(campo.value)) {
  campo.focus();
  if (!apuntes.length) return;
  const mala = apuntes.find((a) => a.qty !== undefined && !(a.qty >= 1 && a.qty <= MAX_UNIDADES));
  if (mala) { mensaje(`«${mala.qty} ${mala.name}»: la cantidad va de 1 a ${MAX_UNIDADES}. Corrígela y vuelve a apuntar.`); return; }
  const escrito = campo.value;
  campo.value = '';
  sugerir();
  if (!(await acciones.apuntar(apuntes))) campo.value = escrito;
  campo.focus();
}

/** Sugiere para lo último que se está escribiendo: lo de antes de la coma se conserva. */
function sugerir() {
  const trozos = campo.value.split(COMA);
  const ultimo = leer(trozos.pop())[0];
  const buscado = simple(ultimo?.name);
  const lista = buscado.length < 2 ? [] : articulos().filter((p) => simple(p.name).includes(buscado)).sort(porNombre).slice(0, 6);
  sugerencias.replaceChildren(...lista.map((p) =>
    boton('', () => apuntar([...trozos.flatMap(leer), { ...ultimo, name: p.name }]), h('span', {}, p.name),
      h('small', {}, m.enLista(p) ? '✓ En lista' : `Tienes ${p.quantity}`))));
}
campo.addEventListener('input', sugerir);

// ---------- Lista ----------

function editar(p) {
  if (!p.freeText) return abrirFormulario(p);
  return cantidadYPrecio(p);
}

/** Ventanita para ajustar un artículo de la lista (nombre solo si es texto libre). */
function cantidadYPrecio(p) {
  const nombre = h('input', { value: p.name, 'aria-label': 'Nombre' });
  const cantidad = campoNumero({ valor: m.cantidadLista(p), min: 1, nombre: 'Cantidad' });
  const unidad = p.varies ? p.price : m.precioUd(p);
  const precio = conAviso(h('input', { inputMode: 'decimal', value: enCampo(unidad), placeholder: '0,00' }), (x) => errorPrecio(x, unidad));
  const guardar = async () => {
    if (!camposBien(v.el)) return;
    const n = cantidad.leer() || 1;
    // Si no la has tocado y ha cambiado en otra ventana, vale la de allí.
    const ajena = n === m.cantidadLista(p) && buscarProducto(p.id)?.listQty !== p.listQty;
    const nuevo = precioDeCampo(precio.value, unidad);
    if (await hacer([guardarEn('productos', {
      ...p,
      name: (p.freeText && nombre.value.trim()) || p.name,
      listQty: ajena ? p.listQty : n,
      ...(nuevo !== unidad && { price: nuevo, priceUnits: undefined }),
    }, p)])) v.cerrar();
  };
  const v = ventana({
    titulo: p.freeText ? 'Editar' : p.name, clase: 'pequena',
    cuerpo: h('form', { class: 'pila', onsubmit: (e) => { e.preventDefault(); guardar(); } },
      p.freeText && h('label', {}, 'Nombre', nombre),
      h('div', { class: 'dos' },
        h('div', { class: 'campo' }, h('span', {}, 'Cantidad'), cantidad.el),
        h('label', {}, p.varies ? 'Precio, a peso (€)' : 'Precio por unidad (€)', precio)),
      h('button', { hidden: true })),
    pie: [boton('', () => v.cerrar(), 'Cancelar'), boton('primario', guardar, 'Guardar')],
  });
}

function fila(p) {
  return h('article', { class: `tarjeta en-lista ${p.ticked ? 'tachado' : ''}` },
    h('input', { type: 'checkbox', checked: !!p.ticked, 'aria-label': `Tachar ${p.name}`, onchange: () => acciones.tachar(p) }),
    miniatura(p),
    h('button', { type: 'button', class: 'info', onclick: () => editar(p) },
      h('strong', {}, p.name),
      h('span', { class: 'etqs' },
        !p.freeText && etiqueta(`Tienes ${p.quantity}`, p.quantity ? '' : 'rojo'),
        p.price !== undefined && etiqueta(euros(m.importeEstimado(p, m.cantidadLista(p)))))),
    contador(m.cantidadLista(p), (d) => acciones.cambiarCantidadLista(p, d), `de ${p.name}`),
    boton('quitar', () => acciones.quitarDeLista(p), h('span', { 'aria-label': `Quitar ${p.name} de la lista` }, '✕')));
}

async function compartir(pendientes) {
  const grupos = porPasillos(pendientes).map((g) =>
    [`${g.icono} ${g.nombre}`, ...g.productos.map((p) => `☐ ${p.name}${m.cantidadLista(p) > 1 ? ` ×${m.cantidadLista(p)}` : ''}`)].join('\n'));
  const total = importe(pendientes);
  const texto = [`🛒 Lista de la compra (${pendientes.length})`, ...grupos, ...(total ? [`Total estimado: ${euros(total)}`] : [])].join('\n\n');
  const resultado = await compartirTexto('Lista de la compra', texto);
  if (resultado === 'copiado') mensaje('Lista copiada. Pégala donde quieras.');
  if (resultado === 'nada') avisar(texto, 'Copia la lista');
}

/** Al terminar: con ticket (precios reales) o tal cual está la lista. */
export async function terminarCompra() {
  const lista = acciones.tachados();
  if (!lista.length) return mensaje('Aún no has tachado nada.');
  const opcion = await elegir('Terminar la compra', [
    ['ticket', '🧾 Tengo el ticket', 'Lo más exacto: precios reales y nada duplicado'],
    ['lista', '🏠 Guardarlo todo en casa', `${plural(lista.length, 'producto')} · ${euros(importe(lista))}`],
    ['quitar', '🧹 Solo quitar lo tachado', 'No se suma a casa ni a Gastos'],
  ]);
  if (opcion === 'ticket') return abrirTicket();
  if (opcion === 'quitar') { await acciones.quitarTachados(); return ir('lista'); }
  if (opcion === 'lista') {
    const datos = await pedirReparto('Guardar la compra', importe(lista), {}, 'Guardar');
    if (!datos) return undefined;
    await acciones.guardarTachados(datos);
    ir('lista');
  }
  return undefined;
}

function barraTotal(lista) {
  const carro = lista.filter((p) => p.ticked);
  const sinPrecio = lista.filter((p) => p.price === undefined).length;
  return h('div', { class: 'barra total' },
    h('div', {},
      h('small', {}, `Total estimado${sinPrecio ? ` · ${sinPrecio} sin precio` : ''}`),
      h('strong', {}, euros(importe(lista)))),
    carro.length
      ? boton('', terminarCompra, `Terminar (${carro.length})`)
      : boton('', () => ir('compra'), '🛒 Ir a comprar'));
}

export function lista() {
  const todos = enLaLista();
  const pendientes = todos.filter((p) => !p.ticked);
  const hechos = todos.filter((p) => p.ticked);
  const faltan = articulos().filter((p) => p.quantity === 0 && !m.enLista(p)).sort(porNombre);
  return {
    titulo: 'Lista de la compra',
    subtitulo: `${pendientes.length} por comprar${hechos.length ? ` · ${hechos.length} en el carro` : ''}`,
    contenido: [
      apuntador, sugerencias,
      h('div', { class: 'herramientas llenas' },
        hechos.length > 0 && boton('', () => ir('compra'), '🛒 Modo compra'),
        boton('', abrirTicket, '🧾 Ticket'),
        boton('', () => (pendientes.length ? compartir(pendientes) : mensaje('No hay nada pendiente que compartir.')), '📤 Compartir')),
      !todos.length && vacio('La lista está vacía. Escribe arriba lo que necesites. Los productos esenciales entran solos cuando queda poco.'),
      porPasillos(pendientes).map((g) => [cabeceraPasillo(g), g.productos.map(fila)]),
      hechos.length > 0 && [h('h3', { class: 'pasillo' }, `✓ En el carro (${hechos.length})`), hechos.map(fila)],
      faltan.length > 0 && seccion({ id: 'falta', clase: 'falta', titulo: '📭 Se ha acabado', cuenta: faltan.length, plegadaAlPrincipio: true },
        porPasillos(faltan).map((g) => [cabeceraPasillo(g), g.productos.map((p) => tarjeta(p))])),
    ],
    barra: todos.length > 0 && barraTotal(todos),
  };
}

// ---------- Modo compra: letra grande y un solo toque ----------

function filaGrande(p) {
  const n = m.cantidadLista(p);
  return h('div', { class: `compra-fila ${p.ticked ? 'tachado' : ''}` },
    h('button', { type: 'button', class: 'compra-marca', 'aria-pressed': String(!!p.ticked), onclick: () => { navigator.vibrate?.(20); acciones.tachar(p); } },
      h('span', { class: 'casilla', 'aria-hidden': 'true' }, p.ticked ? '✓' : ''),
      h('span', { class: 'nombre' }, p.name),
      n > 1 && h('b', {}, `×${n}`)),
    h('button', { type: 'button', class: 'compra-precio', 'aria-label': `Cambiar cantidad y precio de ${p.name}`, onclick: () => cantidadYPrecio(p) },
      p.price === undefined ? '＋ €' : euros(m.importeEstimado(p, n))));
}

export function compra() {
  const todos = enLaLista();
  const pendientes = todos.filter((p) => !p.ticked);
  const hechos = todos.filter((p) => p.ticked);
  return {
    titulo: 'Modo compra',
    subtitulo: 'wakeLock' in navigator ? 'La pantalla no se apaga' : 'Toca para tachar',
    contenido: [
      !todos.length && vacio('No hay nada en la lista.'),
      todos.length > 0 && !pendientes.length && h('p', { class: 'compra-fin' }, '🎉 ¡Lo llevas todo!'),
      porPasillos(pendientes).map((g) => [cabeceraPasillo(g), g.productos.map(filaGrande)]),
      hechos.length > 0 && [h('h3', { class: 'pasillo' }, `✓ En el carro (${hechos.length})`), hechos.map(filaGrande)],
    ],
    barra: h('div', { class: 'barra total' },
      h('div', {},
        h('small', {}, pendientes.length ? `En el carro · te faltan ${pendientes.length}` : 'En el carro'),
        h('strong', {}, euros(importe(hechos)))),
      boton('', terminarCompra, 'Terminar')),
  };
}
