// Gastos: por mes o por día, en qué se va el dinero, lo tirado y cómo cambian los precios.

import { h, boton, etiqueta, selector, pista } from '../util/dom.js';
import { hacer, confirmar } from '../util/dialogo.js';
import { hoy, larga, mesCorto, moverMes, nombreMes } from '../util/fechas.js';
import { euros, plural, comparable } from '../util/texto.js';
import * as m from '../datos/modelo.js';
import { articulos, bajas, compras, guardar, borrar } from '../datos/estado.js';
import { refrescar } from '../navegacion.js';
import { pedirReparto } from '../dialogos/reparto.js';
import { corregirCompra } from '../dialogos/compra.js';
import { vacio } from './piezas.js';

const MESES_VISIBLES = 6;
let mes = hoy().slice(0, 7);
let vista = 'meses';
let dia = null;

const suma = (lista, fn) => lista.reduce((t, x) => t + fn(x), 0);
const deMes = (lista, cual) => lista.filter((x) => x.date.startsWith(cual));
export const gastoDelMes = (cual = hoy().slice(0, 7)) => suma(deMes(compras(), cual), m.miParte);

// ---------- Gráfico ----------

/** Un tope redondo (1, 2 o 5 seguido de ceros) para que el eje se lea bien. */
function tope(maximo) {
  if (maximo <= 0) return 10;
  const base = 10 ** Math.floor(Math.log10(maximo));
  return [1, 2, 5, 10].find((n) => n * base >= maximo) * base;
}
const eje = (n) => (n >= 10 || n === 0 ? `${Math.round(n)} €` : `${n.toFixed(1).replace('.', ',')} €`);

/** barras: [{ texto, nombre, valor, elegida, alTocar }] */
function grafico(titulo, barras, clase = '') {
  const maximo = tope(Math.max(...barras.map((b) => b.valor)));
  return h('div', { class: `grafico ${clase}`, role: 'group', 'aria-label': titulo },
    h('div', { class: 'g-eje', 'aria-hidden': 'true' }, [maximo, maximo / 2, 0].map((n) => h('span', {}, eje(n)))),
    h('div', { class: 'g-barras' }, barras.map((b) =>
      h('button', {
        type: 'button', 'aria-pressed': String(b.elegida), 'aria-label': `${b.nombre}: ${euros(b.valor)}`, onclick: b.alTocar,
      },
        h('span', { class: 'g-zona' },
          b.elegida && h('span', { class: 'g-valor' }, euros(b.valor)),
          h('span', { class: 'g-barra', style: `height:${b.valor > 0 ? Math.max(2, (b.valor / maximo) * 82) : 0}%` })),
        h('span', { class: 'g-texto' }, b.texto)))));
}

const graficoMeses = () =>
  grafico('Gasto por mes', Array.from({ length: MESES_VISIBLES }, (_, i) => {
    const cual = moverMes(hoy().slice(0, 7), i - MESES_VISIBLES + 1);
    return { texto: mesCorto(cual), nombre: nombreMes(cual), valor: gastoDelMes(cual), elegida: cual === mes, alTocar: () => { mes = cual; refrescar(); } };
  }));

function graficoDias() {
  const [a, n] = mes.split('-').map(Number);
  const dias = new Date(a, n, 0).getDate();
  return grafico(`Gasto por día en ${nombreMes(mes)}`, Array.from({ length: dias }, (_, i) => {
    const fecha = `${mes}-${String(i + 1).padStart(2, '0')}`;
    return {
      texto: i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : '', nombre: larga(fecha),
      valor: suma(compras().filter((c) => c.date === fecha), m.miParte),
      elegida: dia === fecha, alTocar: () => { dia = dia === fecha ? null : fecha; refrescar(); },
    };
  }), 'dias');
}

// ---------- Resumen del mes ----------

function selectorMes() {
  const cambiar = (n) => { mes = moverMes(mes, n); dia = null; refrescar(); };
  return h('div', { class: 'mes' },
    h('button', { type: 'button', 'aria-label': 'Mes anterior', onclick: () => cambiar(-1) }, '‹'),
    h('strong', {}, nombreMes(mes)),
    h('button', { type: 'button', 'aria-label': 'Mes siguiente', disabled: mes >= hoy().slice(0, 7), onclick: () => cambiar(1) }, '›'));
}

function comparacion(total) {
  const anterior = gastoDelMes(moverMes(mes, -1));
  if (!anterior) return null;
  const pct = Math.round(((total - anterior) / anterior) * 100);
  const enCurso = mes === hoy().slice(0, 7) ? ' (mes sin terminar)' : '';
  return h('span', { class: `cambio ${pct > 0 ? 'sube' : pct < 0 ? 'baja' : ''}` },
    `${pct > 0 ? '▲' : pct < 0 ? '▼' : '='} ${Math.abs(pct)} % frente a ${mesCorto(moverMes(mes, -1))}${enCurso}`);
}

function dondeSeVa(delMes) {
  const totales = new Map();
  for (const c of delMes) {
    const total = m.totalCompra(c);
    const proporcion = total ? m.miParte(c) / total : 0;
    for (const l of c.lines) {
      const importe = m.importeLinea(l) * proporcion;
      if (importe <= 0) continue;
      const clave = comparable(l.name);
      totales.set(clave, { nombre: l.name, total: (totales.get(clave)?.total ?? 0) + importe });
    }
  }
  const primeros = [...totales.values()].sort((a, b) => b.total - a.total).slice(0, 5);
  if (!primeros.length) return null;
  return h('div', { class: 'ranking' }, h('h3', {}, 'Donde más gastas'), primeros.map((x) =>
    h('div', {},
      h('span', {}, h('span', { class: 'corta' }, x.nombre), h('b', {}, euros(x.total))),
      h('i', { style: `width:${Math.max(2, (x.total / primeros[0].total) * 100)}%` }))));
}

function panelTirado() {
  const lista = deMes(bajas(), mes);
  const valor = suma(lista, (b) => (b.price ?? 0) * b.qty);
  return h('section', { class: 'panel' },
    h('h3', {}, '🗑️ Lo que se ha tirado'),
    lista.length
      ? [
        h('p', { class: 'cifra' }, valor ? euros(valor) : plural(suma(lista, (b) => b.qty), 'unidad', 'unidades')),
        pista([...lista].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8).map((b) => `${b.qty} × ${b.name}`).join(' · ')),
      ]
      : pista('Nada este mes. 👏 Cuando algo se estropee, usa «Lo he tirado» en su menú ⋯ para llevar la cuenta.'));
}

/** Productos cuyo último precio es distinto del anterior. */
function panelPrecios() {
  const cambios = articulos()
    .filter((p) => !p.varies) // a peso, pagar más puede ser solo llevar más
    .map((p) => {
      const precios = m.historialPrecios(p, compras());
      const ultimo = precios.at(-1);
      const previo = precios.findLast((x) => x.price !== ultimo?.price);
      return ultimo && previo ? { p, ultimo, previo, pct: Math.round((ultimo.price / previo.price - 1) * 100) } : null;
    })
    .filter((c) => c && c.pct !== 0)
    .sort((a, b) => b.ultimo.date.localeCompare(a.ultimo.date))
    .slice(0, 6);
  if (!cambios.length) return null;
  return h('section', { class: 'panel' },
    h('h3', {}, '🏷️ Precios que han cambiado'),
    cambios.map(({ p, ultimo, previo, pct }) => h('div', { class: 'linea' },
      h('span', {}, p.name),
      h('span', {}, `${euros(previo.price)} → ${euros(ultimo.price)} `, h('b', { class: pct > 0 ? 'sube' : 'baja' }, `${pct > 0 ? '+' : '−'}${Math.abs(pct)} %`)))));
}

// ---------- Detalle ----------

async function cambiarReparto(c) {
  const datos = await pedirReparto('Nombre y reparto', m.totalCompra(c), c, 'Guardar', c.lines.every((l) => l.price !== undefined));
  if (!datos) return;
  const { name, split, mine, ...resto } = c;
  await hacer([guardar('compras', { ...resto, ...datos })], 'Compra actualizada');
}

async function eliminarCompra(c) {
  if (!(await confirmar('Se quitará de Gastos. Lo que tienes en casa no cambia.', { titulo: '¿Eliminar esta compra?', aceptar: 'Eliminar', peligro: true }))) return;
  await hacer([borrar('compras', c.id)], 'Compra eliminada');
}

function tarjetaCompra(c) {
  const total = m.totalCompra(c);
  const mia = m.miParte(c);
  const sinPrecio = c.lines.filter((l) => l.price === undefined).length;
  return h('details', { class: 'compra panel' },
    h('summary', {},
      h('span', {},
        h('strong', {}, c.name ?? (c.source === 'ticket' ? 'Ticket' : 'Compra')),
        h('span', { class: 'etqs' },
          etiqueta(larga(c.date)), etiqueta(plural(c.lines.length, 'línea')),
          mia !== total && etiqueta('Tu parte', 'verde'),
          sinPrecio > 0 && etiqueta(`${sinPrecio} sin precio`, 'ambar'))),
      h('b', {}, euros(mia))),
    mia !== total && pista(`Total ${euros(total)} · tu parte ${euros(mia)}`),
    c.lines.map((l) => h('div', { class: 'linea' },
      h('span', {}, l.discount ? `💸 ${l.name}` : `${l.qty} × ${l.name}${l.units > 1 ? ` (trae ${l.units})` : ''}`),
      h('span', {}, l.price === undefined ? 'sin precio' : euros(m.importeLinea(l))))),
    h('div', { class: 'herramientas llenas' },
      boton('', () => corregirCompra(c), '✏️ Corregir'),
      boton('', () => cambiarReparto(c), '🏷️ Reparto'),
      boton('', () => eliminarCompra(c), '🗑️ Eliminar')));
}

export function gastos() {
  if (vista === 'dias' && dia && !dia.startsWith(mes)) dia = null;
  const delMes = deMes(compras(), mes);
  const total = suma(delMes, m.miParte);
  const detalle = delMes
    .filter((c) => vista !== 'dias' || !dia || c.date === dia)
    .sort((a, b) => b.date.localeCompare(a.date));
  return {
    titulo: 'Gastos',
    subtitulo: `Este mes: ${euros(gastoDelMes())}`,
    contenido: [
      h('section', { class: 'panel' },
        selector([['meses', 'Meses'], ['dias', 'Días']], vista, (v) => { vista = v; dia = null; refrescar(); }),
        selectorMes(),
        vista === 'meses' ? graficoMeses() : graficoDias(),
        h('div', {}, h('p', { class: 'cifra' }, euros(total)), comparacion(total)),
        delMes.length > 0 && h('div', { class: 'etqs' },
          etiqueta(plural(delMes.length, 'compra')), etiqueta(`Media de ${euros(total / delMes.length)}`)),
        dondeSeVa(delMes)),
      panelTirado(),
      panelPrecios(),
      h('h3', { class: 'pasillo' }, vista === 'dias' && dia ? larga(dia) : 'Compras del mes'),
      detalle.map(tarjetaCompra),
      !detalle.length && vacio(compras().length ? 'No hay compras en estas fechas.' : 'Aún no hay compras. Se apuntan al terminar una compra o al importar un ticket.', 'corto'),
    ],
  };
}
