// Arranque: carga los datos, dibuja la pantalla que toca y la mantiene al día.

import { h, boton } from './util/dom.js';
import { mensajeFijo, ocultarMensaje, ventanaSinGuardar } from './util/dialogo.js';
import { firebaseConfig } from './config.js';
import { abrirNube } from './servicios/nube.js';
import { arrancarSincro } from './servicios/sincro.js';
import { articulos, alCambiar, alCambiarCasa, cargar } from './datos/estado.js';
import { caducanPronto, SITIOS } from './datos/modelo.js';
import { protegerDatos } from './datos/copia.js';
import { alRefrescar, ir, pantallaActual, PESTANAS, volver } from './navegacion.js';
import { abrirEscanear } from './dialogos/escanear.js';
import { abrirFormulario } from './dialogos/producto.js';
import { avisarNovedades } from './dialogos/novedades.js';
import { pantallaInicio, pintarInicio } from './pantallas/inicio.js';
import { almacen, caducan, dejarDeOrdenar } from './pantallas/almacen.js';
import { compra, lista } from './pantallas/lista.js';
import { gastos } from './pantallas/gastos.js';
import { receta } from './pantallas/receta.js';
import { aplicarTema, opciones } from './pantallas/opciones.js';

// Cada pantalla es una función que devuelve { titulo, subtitulo, contenido, barra?, buscador? }.
const PANTALLAS = {
  nevera: almacen('nevera'), despensa: almacen('despensa'), hogar: almacen('hogar'),
  caducan, lista, compra, gastos, receta, opciones,
};

const raiz = document.querySelector('#app');
const titulo = h('h1');
const subtitulo = h('p');
const escanear = boton('cuadrado', abrirEscanear, '📷');
const anadir = boton('cuadrado mas', () => abrirFormulario(null), '＋');
escanear.setAttribute('aria-label', 'Escanear');
anadir.setAttribute('aria-label', 'Añadir producto');
const pestanas = h('nav', { class: 'pestanas', 'aria-label': 'Secciones' });
const buscador = h('input', { type: 'search', placeholder: 'Buscar producto…', 'aria-label': 'Buscar producto', oninput: () => pintar() });
const zonaBuscador = h('div', { class: 'buscador' }, buscador);
const principal = h('main');
const pie = h('div', { class: 'pie' });
const DESTINOS = [['inicio', '🏠', 'Inicio'], ['lista', '🛒', 'Lista'], ['escanear', '📷', 'Escanear'], ['gastos', '📊', 'Gastos'], ['receta', '🍳', 'Recetas']];
const navegacion = h('nav', { class: 'inferior', 'aria-label': 'Principal' }, DESTINOS.map(([id, icono, nombre]) =>
  h('button', { type: 'button', 'data-destino': id, onclick: () => (id === 'escanear' ? abrirEscanear() : ir(id)) }, h('span', { 'aria-hidden': 'true' }, icono), nombre)));
const pantallaNormal = h('div', { id: 'normal' },
  h('header', {},
    h('button', { type: 'button', class: 'cuadrado', 'aria-label': 'Volver', onclick: volver }, '←'),
    h('div', { class: 'cabecera' }, titulo, subtitulo), escanear, anadir),
  pestanas, zonaBuscador, principal, h('div', { class: 'fijo' }, pie, navegacion));
raiz.append(pantallaInicio, pantallaNormal);

function pintarPestanas(actual) {
  pestanas.hidden = !PESTANAS.includes(actual);
  if (pestanas.hidden) return;
  const enCasa = articulos().filter((p) => p.quantity > 0 && !p.unplaced);
  const cuenta = {
    nevera: enCasa.filter((p) => p.location === 'nevera' || p.location === 'congelador').length,
    despensa: enCasa.filter((p) => p.location === 'despensa').length,
    hogar: enCasa.filter((p) => p.location === 'hogar').length,
    caducan: caducanPronto(enCasa).total,
  };
  pestanas.replaceChildren(...PESTANAS.map((id) =>
    h('button', { type: 'button', 'aria-current': id === actual ? 'page' : undefined, onclick: () => ir(id) },
      id === 'caducan' ? 'Caducan' : SITIOS[id].nombre, h('small', {}, String(cuenta[id])))));
}

function pintar() {
  const actual = pantallaActual();
  const enInicio = actual === 'inicio';
  raiz.dataset.pantalla = actual;
  pantallaInicio.hidden = !enInicio;
  pantallaNormal.hidden = enInicio;
  if (enInicio) {
    document.title = 'ComprApp';
    return pintarInicio();
  }

  const foco = document.activeElement;
  const { titulo: t, subtitulo: s, contenido, barra, buscador: conBuscador } = PANTALLAS[actual]({ busqueda: buscador.value });
  document.title = `${t} · ComprApp`;
  titulo.textContent = t;
  subtitulo.textContent = s;
  escanear.hidden = anadir.hidden = !['nevera', 'despensa', 'hogar'].includes(actual);
  zonaBuscador.hidden = !conBuscador;
  pintarPestanas(actual);
  principal.replaceChildren(...[contenido].flat(Infinity).filter(Boolean));
  pie.replaceChildren(...(barra ? [barra] : []));
  raiz.classList.toggle('con-barra', !!barra);
  navegacion.hidden = actual === 'compra';
  navegacion.querySelectorAll('button').forEach((b) => {
    if (b.dataset.destino === actual) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  // Los campos que siguen en pantalla no pierden el cursor al refrescar.
  if (foco?.isConnected && foco !== document.activeElement && foco.matches('input')) foco.focus({ preventScroll: true });
  return undefined;
}

// ---------- Cambio de pantalla ----------

let pantallaEncendida = null;
async function mantenerEncendida() {
  const haceFalta = pantallaActual() === 'compra' && document.visibilityState === 'visible';
  if (!haceFalta) {
    pantallaEncendida?.release().catch(() => {});
    pantallaEncendida = null;
  } else if (!pantallaEncendida || pantallaEncendida.released) {
    pantallaEncendida = await navigator.wakeLock?.request('screen').catch(() => null);
  }
}
document.addEventListener('visibilitychange', mantenerEncendida);

let anterior = pantallaActual();
window.addEventListener('hashchange', () => {
  const pendiente = ventanaSinGuardar();
  if (pendiente) {
    // «Atrás» con algo a medias: se vuelve a la pantalla y se pregunta antes de salir.
    if (pantallaActual() !== anterior) {
      history.forward();
      pendiente.salir().then((si) => { if (si) history.back(); });
    }
    return;
  }
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  dejarDeOrdenar();
  buscador.value = '';
  const actual = pantallaActual();
  const [antes, ahora] = [PESTANAS.indexOf(anterior), PESTANAS.indexOf(actual)];
  anterior = actual;
  pintar();
  window.scrollTo(0, 0);
  if (antes >= 0 && ahora >= 0) {
    principal.classList.remove('desde-derecha', 'desde-izquierda');
    void principal.offsetWidth; // reinicia la animación
    principal.classList.add(ahora > antes ? 'desde-derecha' : 'desde-izquierda');
  }
  mantenerEncendida();
});

// Deslizar a los lados para cambiar de sección.
{
  let origen = null;
  raiz.addEventListener('touchstart', (e) => {
    const { clientX: x, clientY: y } = e.touches[0];
    const vale = e.touches.length === 1 && PESTANAS.includes(pantallaActual()) && x > 24 && x < innerWidth - 24 && !e.target.closest('input, .pestanas');
    origen = vale ? { x, y } : null;
  }, { passive: true });
  raiz.addEventListener('touchend', (e) => {
    if (!origen) return;
    const dx = e.changedTouches[0].clientX - origen.x;
    const dy = e.changedTouches[0].clientY - origen.y;
    origen = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const destino = PESTANAS[PESTANAS.indexOf(pantallaActual()) + (dx < 0 ? 1 : -1)];
    if (destino) ir(destino);
  }, { passive: true });
}

// Deslizar el mensaje de abajo a los lados para quitarlo. El de versión nueva vuelve: espera a sus botones.
{
  const caja = document.querySelector('#mensaje');
  let origen = null;
  const soltar = () => { origen = null; caja.style.transform = caja.style.opacity = ''; };
  caja.addEventListener('pointerdown', (e) => { if (e.isPrimary) origen = e.clientX; });
  caja.addEventListener('pointermove', (e) => {
    if (origen === null || !e.isPrimary) return;
    if (!e.buttons) return soltar();
    const dx = e.clientX - origen;
    // Capturar solo al arrastrar: si no, los botones no recibirían el toque.
    if (!caja.hasPointerCapture(e.pointerId)) {
      if (Math.abs(dx) < 10) return;
      caja.setPointerCapture(e.pointerId);
    }
    caja.style.transform = `translateX(${dx}px)`;
    caja.style.opacity = Math.max(0.2, 1 - Math.abs(dx) / 250);
  });
  caja.addEventListener('pointerup', (e) => {
    if (!e.isPrimary) return;
    const quitar = origen !== null && Math.abs(e.clientX - origen) >= 60;
    soltar();
    if (quitar) ocultarMensaje();
  });
  caja.addEventListener('pointercancel', soltar);
  // Al capturar, el texto o botón tocado pierde su propia captura y ese evento también llega aquí.
  caja.addEventListener('lostpointercapture', (e) => { if (e.target === caja) soltar(); });
}

// Si se deja abierta de un día para otro, las caducidades se recalculan al volver.
let ultimoDia = new Date().toDateString();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ultimoDia !== new Date().toDateString()) {
    ultimoDia = new Date().toDateString();
    pintar();
  }
});

// ---------- Funcionar sin conexión y actualizarse ----------

async function activarSinConexion() {
  if (!('serviceWorker' in navigator)) return;
  const registro = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  const ofrecer = (nuevo) => {
    // Sin controlador es la primera visita: no hay nada que actualizar.
    if (!nuevo || !navigator.serviceWorker.controller) return;
    const actualizar = () => {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
      (registro.waiting ?? nuevo).postMessage('activar');
    };
    mensajeFijo('Hay una versión nueva de ComprApp.', [['Actualizar', actualizar], ['Luego', () => {}]]);
  };
  ofrecer(registro.waiting);
  registro.addEventListener('updatefound', () => {
    const nuevo = registro.installing;
    nuevo.addEventListener('statechange', () => { if (nuevo.state === 'installed') ofrecer(nuevo); });
  });
  // El móvil deja la app dormida y la enseña tal cual: al volver también se comprueba.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    ofrecer(registro.waiting);
    registro.update().catch(() => {}); // sin conexión no pasa nada
  });
}

// ---------- En marcha ----------

alCambiar(pintar);
alRefrescar(pintar);
// Los datos son otros: una ventana abierta o un «Deshacer» de antes los mezclarían.
alCambiarCasa(() => {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  ocultarMensaje();
  aplicarTema();
});
try {
  await cargar();
  aplicarTema();
  pintar();
  mantenerEncendida();
  protegerDatos();
  avisarNovedades().catch(console.error);
  if (firebaseConfig) arrancarSincro();
} catch (e) {
  console.error(e);
  raiz.replaceChildren(h('p', { class: 'vacio' }, 'No se han podido abrir los datos. Cierra otras ventanas de ComprApp y vuelve a entrar. Si navegas en modo privado, usa una ventana normal.'));
}
abrirNube().catch((e) => console.warn('Sin compartir:', e));
activarSinConexion().catch((e) => console.warn('Sin modo sin conexión:', e));
