// Importar un ticket: cada línea se une a un producto (o crea uno nuevo).

import { h, boton, pista } from '../util/dom.js';
import { ventana, camposBien, confirmar, elegir, hacer } from '../util/dialogo.js';
import { hoy } from '../util/fechas.js';
import { comparable, euros, limpiarNombre, nombreBonito, parecidos, plural, porNombre } from '../util/texto.js';
import * as m from '../datos/modelo.js';
import { articulos, compras, productos, cambiarProducto, guardar, guardarProducto } from '../datos/estado.js';
import { apuntarCompra } from '../acciones.js';
import { ir } from '../navegacion.js';
import { unidadesDeTicket } from '../servicios/codigos.js';
import { PEDIR_TICKET } from '../servicios/instrucciones-ia.js';
import { pasoIA } from './con-ia.js';
import { camposReparto } from './reparto.js';
import { camposLinea, filaDescuento, lineaValida, nuevoDescuento } from './linea.js';

export function abrirTicket() {
  const v = ventana({
    titulo: 'Importar ticket', clase: 'alta', cerrarFuera: false,
    cuerpo: pasoIA({
      instrucciones: PEDIR_TICKET, titulo: 'Ticket de la compra', archivo: 'ticket.jpg', ejemplo: '2 | LECHE ENT 1L | 0,89\n1 | CERV PK9 | 6,00 | 9 | Cerveza',
      alLeer: (lineas) => { v.cerrar(); revisar(lineas.map(proponer)); },
    }),
  });
}

/** Si las unidades de ese producto cambian cada vez, no se propone ningún número: se pregunta. */
function segunDestino(l) {
  const p = articulos().find((x) => x.id === l.destino);
  if (!p) return l;
  l.granel = !!p.bulk;
  if (p.varies && !p.bulk) Object.assign(l, { varia: true, trae: undefined });
  else if (l.varia) Object.assign(l, { varia: false, trae: l.trae ?? 1 });
  return l;
}
const sinNumero = (l) => !l.discount && l.destino !== 'ignorar' && l.varia && !l.trae;

/** Busca a qué producto corresponde una línea del ticket. */
function proponer(linea) {
  if (linea.discount) return { ...linea, destino: 'descuento' };
  const todos = articulos();
  const clave = comparable(linea.name);
  const enCasa = nombreBonito(limpiarNombre(linea.clean ?? linea.name));
  const conocidos = todos.filter((p) => comparable(p.name) === clave || p.aliases.some((a) => comparable(a) === clave));
  const tocayos = conocidos.length ? [] : todos.filter((p) => comparable(p.name) === comparable(enCasa));
  // Si está en varios sitios, el que estaba en la lista; si no se sabe, se pregunta.
  const candidatos = conocidos.length ? conocidos : tocayos;
  const elegido = candidatos.length > 1 ? candidatos.find(m.enLista) : candidatos[0];
  const sugeridos = candidatos.length ? candidatos : [...new Set([...parecidos(enCasa, todos), ...parecidos(linea.name, todos)])].slice(0, 5);
  // Lo que se corrigió otra vez manda; si no, lo que diga la IA, el nombre o el código de barras.
  const recordado = conocidos.map((p) => p.packs?.[clave]).find(Boolean);
  const delCodigo = conocidos[0]?.codes.length === 1 ? conocidos[0].codes[0].qty : 1;
  return segunDestino({
    ...linea, enCasa, sitio: '', sugeridos, varia: false,
    trae: recordado ?? (linea.units > 1 ? linea.units : unidadesDeTicket(linea.name) ?? delCodigo),
    destino: elegido?.id ?? (sugeridos.length ? '' : 'nuevo'),
    nota: !elegido ? (candidatos.length ? 'está en varios sitios: elige' : '') : conocidos.length ? '✓ reconocido' : '¿es este? compruébalo',
  });
}

const opcion = (p) => h('option', { value: p.id }, `${p.name} (${m.SITIOS[p.location].nombre.toLowerCase()})`);

function revisar(lineas) {
  const filas = h('div', { class: 'pila' });
  const fecha = h('input', { type: 'date', value: hoy(), min: '2000-01-01', max: hoy() });
  const activas = () => lineas.filter((l) => l.destino !== 'ignorar' && (!l.discount || lineaValida(l)));
  const total = () => activas().reduce((t, l) => t + (l.price ?? 0) * l.qty, 0);
  const reparto = camposReparto(total, {}, () => activas().every((l) => l.price !== undefined));
  const estado = pista();
  const aceptar = boton('primario', () => aplicarTicket(), 'Confirmar');

  function resumen() {
    const faltan = lineas.filter((l) => !l.destino).length;
    const contar = lineas.filter(sinNumero);
    estado.textContent = !faltan && contar.length ? `¿Cuántas unidades son? Falta «Trae» en: ${contar.map((l) => l.name).join(', ')}` : faltan ? `Te ${faltan === 1 ? 'falta' : 'faltan'} ${plural(faltan, 'línea')} por asignar.` : total() < 0 ? 'Los descuentos suman más que la compra: revísalos.' : `${plural(activas().length, 'línea')} · ${euros(total())}`;
    aceptar.disabled = faltan > 0 || contar.length > 0 || !activas().length || total() < 0;
    reparto.pintar();
  }

  function fila(l) {
    if (l.discount) return filaDescuento(l, { alCambiar: resumen, alQuitar: () => { lineas = lineas.filter((x) => x !== l); resumen(); } });
    const caja = h('div', { class: 'linea-ticket' });
    const marcar = () => { caja.className = `linea-ticket ${!l.destino || sinNumero(l) ? 'falta' : l.destino === 'ignorar' ? 'ignorada' : ''}`; };
    const varia = () => h('label', { class: 'linea-interruptor' },
      h('span', {}, '🍎 Cambia cada vez', h('small', {}, 'Fruta o verdura a peso: te preguntaré cuántas son en cada ticket')),
      h('input', {
        type: 'checkbox', class: 'interruptor', checked: l.varia,
        onchange: (e) => {
          l.varia = e.target.checked;
          if (l.varia && l.trae === 1) l.trae = undefined;
          if (!l.varia) l.trae ??= 1;
          pintar();
          resumen();
        },
      }));
    const pintar = () => {
      const destino = h('select', { 'aria-label': `Producto para ${l.name}`, onchange: (e) => { l.destino = e.target.value; segunDestino(l); pintar(); resumen(); } },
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
      marcar();
      caja.replaceChildren(
        h('strong', {}, l.name, l.nota && h('small', {}, ` ${l.nota}`)),
        destino,
        ...(l.destino === 'nuevo' ? [
          h('label', {}, 'Nombre en casa', h('input', { value: l.enCasa, autocomplete: 'off', oninput: (e) => { l.enCasa = e.target.value; } })),
          sitio,
        ] : []),
        camposLinea(l, { alCambiar: () => { marcar(); resumen(); }, precioAnterior: () => articulos().find((p) => p.id === l.destino)?.price }),
        ...(l.granel || l.destino === 'ignorar' ? [] : [varia()]));
    };
    pintar();
    return caja;
  }
  filas.append(...lineas.map(fila));

  const v = ventana({
    titulo: 'Revisar ticket', clase: 'alta', cerrarFuera: false, protegida: true, tocada: true,
    cuerpo: h('div', { class: 'pila' },
      pista('¿Un pack, o varias piezas a peso (3 pimientos)? Deja la cantidad y el precio como en el ticket y pon en «Trae» cuántas unidades son: en casa entran sueltas y el precio no se multiplica.'),
      filas,
      boton('', () => { const l = proponer(nuevoDescuento()); lineas.push(l); filas.append(fila(l)); resumen(); }, '💸 Añadir descuento'),
      h('label', {}, 'Fecha de la compra', fecha),
      h('details', {}, h('summary', {}, '🏷️ Nombre y reparto (opcional)'), reparto.el)),
    pie: [h('div', { class: 'v-estado' }, estado), boton('', () => v.salir(), 'Cancelar'), aceptar],
  });
  resumen();

  async function aplicarTicket() {
    if (!camposBien(v.el)) return;
    const dia = fecha.value || hoy();
    // ¿Ya está apuntada? (el mismo ticket otra vez, o la lista guardada al terminar)
    let misma = m.compraParecida(compras(), dia, new Set(activas().map((l) => l.destino)));
    if (misma) {
      const que = await elegir('¿Es la misma compra?', [
        ['misma', 'Sí, es la misma', 'Se queda una sola, con lo que dice el ticket'],
        ['otra', 'No, es otra compra', 'Se suma aparte'],
      ], `Ese día ya hay una compra parecida${misma.name ? ` («${misma.name}»)` : ''} de ${euros(m.totalCompra(misma))}.`);
      if (!que) return;
      if (que === 'otra') misma = undefined;
    }
    const yaEnCasa = m.unidadesCompradas(misma); // de esa compra: no se suman otra vez
    // Copia de trabajo: dos líneas del ticket pueden ser del mismo producto.
    const cambiados = new Map();
    const compra = [];
    const creados = new Map(); // nombre -> id, por si un producto nuevo sale en dos líneas
    for (const l of activas()) {
      const nombre = l.name.trim();
      if (l.discount) {
        compra.push({ name: nombre, qty: 1, price: l.price, discount: true });
        continue;
      }
      const clave = comparable(nombre);
      const enCasa = l.enCasa.trim() || nombreBonito(nombre);
      const id = l.destino === 'nuevo' ? creados.get(comparable(enCasa)) : l.destino;
      const unidades = l.qty * l.trae;
      const precio = m.precioUnidad(l.price, l.trae);
      let p = cambiados.get(id) ?? articulos().find((x) => x.id === id);
      if (p) {
        const ya = Math.min(unidades, yaEnCasa.get(p.id) ?? 0);
        if (ya) yaEnCasa.set(p.id, yaEnCasa.get(p.id) - ya);
        p = m.comprar(p, unidades - ya, precio);
      } else {
        p = m.producto({
          id: m.nuevoId(), name: enCasa, location: l.sitio || 'despensa', unplaced: !l.sitio, pending: true,
          quantity: unidades, min: unidades > 1 ? 1 : 0, price: precio,
        });
        creados.set(comparable(enCasa), p.id);
      }
      if (![p.name, ...p.aliases].some((a) => comparable(a) === clave)) p = { ...p, aliases: [...p.aliases, nombre] };
      p = l.varia ? { ...p, varies: true } : { ...m.recordarPack(p, clave, l.trae), varies: l.granel ? p.varies : undefined };
      cambiados.set(p.id, p);
      compra.push({ name: nombre, qty: l.qty, price: l.price, ...(l.trae > 1 && { units: l.trae }), productId: p.id });
    }
    // Se apuntaron más de las que dice el ticket: sobran en casa.
    for (const [id, n] of yaEnCasa) if (n > 0 && cambiados.has(id)) cambiados.set(id, m.gastar(cambiados.get(id), n));
    v.cerrar();
    const cambios = [...cambiados.values()].map(guardarProducto);
    // Lo tachado que no venía en el ticket: seguramente no se compró al final.
    const sobran = productos().filter((p) => m.enLista(p) && p.ticked && !cambiados.has(p.id));
    if (sobran.length && await confirmar(
      `En el ticket no aparece: ${sobran.slice(0, 5).map((p) => p.name).join(', ')}${sobran.length > 5 ? '…' : ''}. ¿Lo quito de la lista? No se sumará a casa.`,
      { titulo: `${plural(sobran.length, 'tachado')} sin ticket`, aceptar: 'Quitarlo', cancelar: 'Dejarlo' },
    )) cambios.push(...sobran.map((p) => cambiarProducto(p.id, m.opQuitarDeLista(p))));
    cambios.push(misma
      ? guardar('compras', m.unirCompra(misma, { source: 'ticket', lines: compra, ...reparto.leer() }))
      : apuntarCompra('ticket', compra, { fecha: dia, ...reparto.leer() }));

    const nuevos = [...cambiados.values()].filter((p) => p.unplaced).length;
    await hacer(cambios, `Ticket guardado: ${plural(compra.length, 'línea')}`, {
      acciones: nuevos ? [[`🆕 Ubicar ${nuevos}`, () => ir('nevera')]] : [],
    });
  }
}
