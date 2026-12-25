// Importar un ticket: cada línea se une a un producto (o crea uno nuevo).

import { h, boton, pista } from '../util/dom.js';
import { ventana, confirmar, hacer } from '../util/dialogo.js';
import { hoy } from '../util/fechas.js';
import { aNumero, comparable, enCampo, euros, nombreBonito, parecidos, plural, porNombre } from '../util/texto.js';
import * as m from '../datos/modelo.js';
import { articulos, productos, cambiarProducto, guardarProducto } from '../datos/estado.js';
import { apuntarCompra } from '../acciones.js';
import { ir } from '../navegacion.js';
import { PEDIR_TICKET } from '../servicios/instrucciones-ia.js';
import { pasoIA } from './con-ia.js';
import { camposReparto } from './reparto.js';

export function abrirTicket() {
  const v = ventana({
    titulo: 'Importar ticket', clase: 'alta', cerrarFuera: false,
    cuerpo: pasoIA({
      instrucciones: PEDIR_TICKET, titulo: 'Ticket de la compra', archivo: 'ticket.jpg', ejemplo: '2 | LECHE ENT 1L | 0,89',
      alLeer: (lineas) => { v.cerrar(); revisar(lineas.map(proponer)); },
    }),
  });
}

/** Busca a qué producto corresponde una línea del ticket. */
function proponer(linea) {
  const todos = articulos();
  const clave = comparable(linea.name);
  const conocidos = todos.filter((p) => comparable(p.name) === clave || p.aliases.some((a) => comparable(a) === clave));
  // Si está en varios sitios, primero el que estaba en la lista.
  const conocido = conocidos.find(m.enLista) ?? conocidos[0];
  const sugeridos = conocidos.length ? conocidos : parecidos(linea.name, todos).slice(0, 5);
  return { ...linea, destino: conocido?.id ?? (sugeridos.length ? '' : 'nuevo'), sitio: '', conocido: !!conocido, sugeridos };
}

const opcion = (p) => h('option', { value: p.id }, `${p.name} (${m.SITIOS[p.location].nombre.toLowerCase()})`);

function revisar(lineas) {
  const filas = h('div', { class: 'pila' });
  const fecha = h('input', { type: 'date', value: hoy(), max: hoy() });
  const activas = () => lineas.filter((l) => l.destino !== 'ignorar');
  const total = () => activas().reduce((t, l) => t + (l.price ?? 0) * l.qty, 0);
  const reparto = camposReparto(total);
  const estado = pista();
  const aceptar = boton('primario', () => aplicarTicket(), 'Confirmar');

  function resumen() {
    const faltan = lineas.filter((l) => !l.destino).length;
    estado.textContent = faltan ? `Te ${faltan === 1 ? 'falta' : 'faltan'} ${plural(faltan, 'línea')} por asignar.` : `${plural(activas().length, 'línea')} · ${euros(total())}`;
    aceptar.disabled = faltan > 0 || !activas().length;
    reparto.pintar();
  }

  function fila(l) {
    const caja = h('div', { class: 'linea-ticket' });
    const pintar = () => {
      const destino = h('select', { 'aria-label': `Producto para ${l.name}`, onchange: (e) => { l.destino = e.target.value; pintar(); resumen(); } },
        h('option', { value: '' }, 'Elegir producto…'),
        h('option', { value: 'nuevo' }, '➕ Producto nuevo'),
        h('option', { value: 'ignorar' }, '✕ Ignorar esta línea'),
        l.sugeridos.length > 0 && h('optgroup', { label: 'Parecidos' }, l.sugeridos.map(opcion)),
        h('optgroup', { label: 'Todos' }, articulos().filter((p) => !l.sugeridos.includes(p)).sort(porNombre).map(opcion)));
      destino.value = l.destino;
      const sitio = h('select', { 'aria-label': 'Dónde guardarlo', onchange: (e) => { l.sitio = e.target.value; } },
        h('option', { value: '' }, '🆕 Decidir después'),
        m.ORDEN_SITIOS.map((s) => h('option', { value: s }, `${m.SITIOS[s].icono} ${m.SITIOS[s].nombre}`)));
      sitio.value = l.sitio;
      caja.className = `linea-ticket ${!l.destino ? 'falta' : l.destino === 'ignorar' ? 'ignorada' : ''}`;
      caja.replaceChildren(
        h('strong', {}, l.name, l.conocido && h('small', {}, ' ✓ reconocido')),
        destino,
        ...(l.destino === 'nuevo' ? [sitio] : []),
        h('div', { class: 'dos' },
          h('label', {}, 'Cantidad', h('input', { type: 'number', min: '1', inputMode: 'numeric', value: String(l.qty), oninput: (e) => { l.qty = Math.max(1, Math.floor(Number(e.target.value) || 1)); resumen(); } })),
          h('label', {}, 'Precio por unidad', h('input', { inputMode: 'decimal', placeholder: '0,00', value: enCampo(l.price), oninput: (e) => { l.price = aNumero(e.target.value); resumen(); } }))));
    };
    pintar();
    return caja;
  }
  filas.append(...lineas.map(fila));

  const v = ventana({
    titulo: 'Revisar ticket', clase: 'alta', cerrarFuera: false,
    cuerpo: h('div', { class: 'pila' }, filas,
      h('label', {}, 'Fecha de la compra', fecha),
      h('details', {}, h('summary', {}, '🏷️ Nombre y reparto (opcional)'), reparto.el)),
    pie: [h('div', { class: 'v-estado' }, estado), boton('', () => v.cerrar(), 'Cancelar'), aceptar],
  });
  resumen();

  async function aplicarTicket() {
    // Copia de trabajo: dos líneas del ticket pueden ser del mismo producto.
    const cambiados = new Map();
    const compra = [];
    const creados = new Map(); // nombre -> id, por si un producto nuevo sale en dos líneas
    for (const l of activas()) {
      const nombre = l.name.trim();
      const clave = comparable(nombre);
      const id = l.destino === 'nuevo' ? creados.get(clave) : l.destino;
      let p = cambiados.get(id) ?? articulos().find((x) => x.id === id);
      if (p) p = m.comprar(p, l.qty, l.price);
      else {
        p = m.producto({
          id: m.nuevoId(), name: nombreBonito(nombre), location: l.sitio || 'despensa', unplaced: !l.sitio, pending: true,
          quantity: l.qty, min: l.qty > 1 ? 1 : 0, price: l.price,
        });
        creados.set(clave, p.id);
      }
      if (![p.name, ...p.aliases].some((a) => comparable(a) === clave)) p = { ...p, aliases: [...p.aliases, nombre] };
      cambiados.set(p.id, p);
      compra.push({ name: nombre, qty: l.qty, price: l.price, productId: p.id });
    }
    v.cerrar();
    const cambios = [...cambiados.values()].map(guardarProducto);
    // Lo tachado que no venía en el ticket: seguramente no se compró al final.
    const sobran = productos().filter((p) => m.enLista(p) && p.ticked && !cambiados.has(p.id));
    if (sobran.length && await confirmar(
      `En el ticket no aparece: ${sobran.slice(0, 5).map((p) => p.name).join(', ')}${sobran.length > 5 ? '…' : ''}. ¿Lo quito de la lista? No se sumará a casa.`,
      { titulo: `${plural(sobran.length, 'tachado')} sin ticket`, aceptar: 'Quitarlo', cancelar: 'Dejarlo' },
    )) cambios.push(...sobran.map((p) => cambiarProducto(p.id, m.opQuitarDeLista(p))));
    cambios.push(apuntarCompra('ticket', compra, { fecha: fecha.value || hoy(), ...reparto.leer() }));

    const nuevos = [...cambiados.values()].filter((p) => p.unplaced).length;
    await hacer(cambios, `Ticket guardado: ${plural(compra.length, 'línea')}`, {
      acciones: nuevos ? [[`🆕 Ubicar ${nuevos}`, () => ir('nevera')]] : [],
    });
  }
}
