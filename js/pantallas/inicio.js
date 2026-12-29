// Pantalla de inicio: la cocina ilustrada con sus cuatro muebles giratorios.

import { h, boton, deMarcado } from '../util/dom.js';
import { euros, porNombre, simple } from '../util/texto.js';
import * as m from '../datos/modelo.js';
import { articulos, productos, ponerAjuste } from '../datos/estado.js';
import { sumarDias } from '../util/fechas.js';
import { tocaCopia, descargarCopia } from '../datos/copia.js';
import { comida, diasDe } from '../servicios/ia.js';
import { ir } from '../navegacion.js';
import { abrirEscanear } from '../dialogos/escanear.js';
import { DECORADO, ESCENA } from './cocina-dibujo.js';
import { gastoDelMes } from './gastos.js';
import { tarjeta, vacio } from './piezas.js';

const GIRO = 52; // grados entre mueble y mueble
const MUEBLES = [
  { pantalla: 'nevera', nombre: 'Nevera', sub: 'frescos y congelados', color: '#2dd4bf' },
  { pantalla: 'despensa', nombre: 'Despensa', sub: 'secos y conservas', color: '#fbbf24' },
  { pantalla: 'hogar', nombre: 'Hogar', sub: 'limpieza y baño', color: '#818cf8' },
  { pantalla: 'receta', nombre: 'Receta', sub: 'ideas con lo que caduca', color: '#fb923c' },
];

const buscador = h('input', { type: 'search', placeholder: 'Buscar…', 'aria-label': 'Buscar producto', autocomplete: 'off', oninput: () => pintarResultados() });
const resultados = h('div', { id: 'resultados', hidden: true });
const fecha = h('small');
const aviso = h('div', { class: 'aviso-copia', hidden: true });
const inicio = h('section', { id: 'home' },
  h('div', { class: 'htop' },
    h('div', { class: 'ttl' }, fecha, h('h1', {}, 'Tu casa')),
    h('label', { class: 'hsearch' }, h('span', { 'aria-hidden': 'true' }, '🔍'), buscador),
    h('button', { type: 'button', class: 'cuadrado', 'aria-label': 'Opciones', onclick: () => ir('opciones') }, '⚙')),
  aviso,
  deMarcado(ESCENA));
export const pantallaInicio = h('div', { id: 'inicio' },
  h('div', { id: 'decor', 'aria-hidden': 'true' }, deMarcado(DECORADO)), inicio, resultados);

const $ = (id) => inicio.querySelector(`#${id}`);
const poner = (id, texto) => { $(id).textContent = texto; };

// ---------- Resultados del buscador ----------

function pintarResultados() {
  const buscado = simple(buscador.value);
  resultados.hidden = !buscado;
  if (!buscado) return resultados.replaceChildren();
  const lista = articulos().filter((p) => simple(p.name).includes(buscado)).sort(porNombre).slice(0, 20);
  return resultados.replaceChildren(...(lista.length ? lista.map((p) => tarjeta(p, { conSitio: true })) : [vacio('Ningún producto coincide.', 'corto')]));
}
document.addEventListener('pointerdown', (e) => {
  if (resultados.hidden || e.target.closest('#resultados, .hsearch, dialog, #mensaje')) return;
  buscador.value = '';
  pintarResultados();
});

// ---------- Carrusel ----------

let angulo = 0;
let numeros = MUEBLES.map(() => []);
const delante = () => Math.max(0, Math.min(MUEBLES.length - 1, Math.round(-angulo / GIRO)));

function girar(animar) {
  const anillo = $('hRing');
  const i = delante();
  const mueble = MUEBLES[i];
  anillo.style.transition = animar ? 'transform .5s cubic-bezier(.2,.8,.2,1)' : 'none';
  anillo.style.setProperty('--a', `${angulo}deg`);
  inicio.querySelectorAll('.pod').forEach((p, j) => { p.style.opacity = j === i ? '1' : '.6'; });
  inicio.querySelectorAll('#hDots i').forEach((p, j) => p.classList.toggle('on', j === i));
  inicio.style.setProperty('--accent', mueble.color);
  poner('hName', mueble.nombre);
  poner('hSub', mueble.sub);
  poner('hGo', mueble.pantalla === 'receta' ? 'Cocinar con lo que caduca →' : `Abrir ${mueble.nombre} →`);
  $('hNums').replaceChildren(...numeros[i].map(([n, texto, malo]) => h('div', { class: malo && n > 0 ? 'bad' : '' }, h('b', {}, String(n)), texto)));
}

function irAMueble(i) {
  angulo = -i * GIRO;
  girar(true);
}

function prepararCarrusel() {
  const escena = $('hScene');
  let origen = null;
  let arrastrado = false;
  escena.addEventListener('pointerdown', (e) => { origen = { x: e.clientX, angulo }; arrastrado = false; });
  window.addEventListener('pointermove', (e) => {
    if (!origen) return;
    const d = e.clientX - origen.x;
    if (Math.abs(d) > 5) arrastrado = true;
    const tope = -(MUEBLES.length - 1) * GIRO;
    angulo = Math.max(tope - 12, Math.min(12, origen.angulo + d * 0.5));
    girar(false);
  });
  const soltar = () => {
    if (!origen) return;
    origen = null;
    irAMueble(delante());
  };
  window.addEventListener('pointerup', soltar);
  window.addEventListener('pointercancel', soltar);
  inicio.querySelectorAll('.pod').forEach((pod, i) => {
    pod.addEventListener('click', () => {
      if (arrastrado) return;
      if (delante() === i) ir(MUEBLES[i].pantalla);
      else irAMueble(i);
    });
  });
  inicio.querySelectorAll('#hDots i').forEach((punto, i) => punto.addEventListener('click', () => irAMueble(i)));
  $('hGo').addEventListener('click', () => ir(MUEBLES[delante()].pantalla));
  inicio.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => ir(b.dataset.go)));
  $('hScan').addEventListener('click', abrirEscanear);
}
prepararCarrusel();

// ---------- Datos ----------

export function pintarInicio() {
  const todos = articulos();
  const enCasa = todos.filter((p) => p.quantity > 0 && !p.unplaced);
  const nuevos = todos.filter((p) => p.unplaced).length;
  const lista = productos().filter(m.enLista);
  const pendientes = lista.filter((p) => !p.ticked);
  const caduca = m.caducanPronto(todos);
  const en = (...sitios) => enCasa.filter((p) => sitios.includes(p.location));
  const abiertos = (...sitios) => en(...sitios).reduce((t, p) => t + p.opened.length, 0);
  const poco = (sitio) => en(sitio).filter(m.pocoStock).length;
  const caducaEn = (...sitios) => caduca.abiertos.filter((x) => sitios.includes(x.p.location)).length + caduca.cerrados.filter((p) => sitios.includes(p.location)).length;
  const comible = comida(todos);

  const hoy = new Date();
  fecha.textContent = hoy.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '');
  poner('hTotal', enCasa.length);
  poner('hSoon', caduca.total);
  poner('hBuy', pendientes.length);
  poner('hNewN', nuevos);
  $('hNew').hidden = !nuevos;

  numeros = [
    [[en('nevera').length, 'en nevera'], [abiertos('nevera'), 'abiertos'], [en('congelador').length, 'congelados'], [caducaEn('nevera'), 'caducan', true]],
    [[en('despensa').length, 'productos'], [poco('despensa'), 'poco stock', true], [abiertos('despensa'), 'abiertos'], [caducaEn('despensa'), 'caducan', true]],
    [[en('hogar').length, 'productos'], [poco('hogar'), 'poco stock', true], [pendientes.filter((p) => !p.freeText && p.location === 'hogar').length, 'en lista']],
    [[caduca.total, 'caducan', true], [comible.filter((p) => diasDe(p) !== null).length, 'con fecha'], [comible.length, 'en total']],
  ];
  [caducaEn('nevera'), caducaEn('despensa') + poco('despensa'), poco('hogar'), caduca.total].forEach((n, i) => {
    $(`hB${i}`).hidden = !n;
    poner(`hB${i}`, n);
  });
  $('hShopN').hidden = !pendientes.length;
  poner('hShopN', pendientes.length);
  poner('hShopT', pendientes.length ? euros(pendientes.reduce((t, p) => t + m.importeEstimado(p, m.cantidadLista(p)), 0)) : '\u00a0');
  poner('hSpend', euros(gastoDelMes()));

  aviso.hidden = !tocaCopia();
  aviso.replaceChildren(
    h('span', {}, '💾 Conviene hacer una copia de tus datos.'),
    boton('', () => descargarCopia(), 'Hacerla'),
    h('button', { type: 'button', 'aria-label': 'Recordármelo en una semana', onclick: () => ponerAjuste('copiaPospuesta', sumarDias(7), { refrescar: true }) }, 'Luego'));
  girar(true);
  pintarResultados();
}
