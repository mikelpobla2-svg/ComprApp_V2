// Compartir los datos de la casa: cuándo se entra y se sale, cuándo se envía lo pendiente y qué se hace con lo que llega.
// Con varias ventanas abiertas, solo una habla con la casa: la última que se ha mirado.

import { avisar, mensaje } from '../util/dialogo.js';
import { plural } from '../util/texto.js';
import { conMarca, ESPERA_ENVIADO, huella } from '../datos/casa.js';
import { igual } from '../datos/juntar.js';
import { abrirCasa, alCambiar, alQuitarFoto, borrarCasas, casaActual, compartidos, dejarCasa, ponerAlDia, porEnviar } from '../datos/estado.js';
import * as nube from './nube.js';

const ZONAS = ['productos', 'compras', 'bajas', 'ajustes'];
const MAX_ESPERA = 30 * 60000;
// Con cualquier otro fallo (sin red, límite gratuito...) el cambio sigue pendiente y se reintenta.
const MALOS = ['permission-denied', 'invalid-argument', 'out-of-range'];

let mando = false; // ¿es esta la ventana que habla con la casa?
let sesion = null; // { casa } mientras se escucha: al dejar de escuchar cambia, y lo que estuviera a medias se abandona
let remoto = {}; // lo último que ha dicho el servidor
let enLinea = null; // null: todavía no se sabe
let elegir = false; // quien administra tiene que decidir con qué empieza la casa
let saliendo = false; // me voy a propósito: no hay que avisar
let enviando = false;
let otraVez = false;
let cuantos = 0;
let fallos = 0;
let hasta = 0; // no se reintenta antes
let agotado = false;
let reloj;
let relojEnviados;
const fotosPorBajar = new Map();
let bajando = false;

const oyentes = new Set();
export const alCambiarSincro = (fn) => oyentes.add(fn);
const pintar = () => oyentes.forEach((fn) => fn());
const listo = () => ZONAS.every((z) => remoto[z]);

export const hayQueElegir = () => elegir && !casaActual();
export const cuantosQuedan = async () => (await porEnviar()).length;

/** Cómo va, para enseñarlo. '' si este móvil no está usando una casa. */
export function comoVa() {
  if (!casaActual()) return '';
  const cambios = `${plural(cuantos, 'cambio')} por enviar`;
  if (nube.estadoNube().fase === 'sin-cuenta') return cuantos ? `${cambios}. Entra en tu cuenta para enviarlos.` : 'Entra en tu cuenta para ver los cambios de los demás.';
  if (agotado && Date.now() < hasta) return `${cambios}. Se ha llegado al límite gratuito de hoy: se enviarán solos más tarde.`;
  if (!navigator.onLine || enLinea === false || Date.now() < hasta) return cuantos ? `Sin conexión: ${cambios}` : 'Sin conexión. No queda nada por enviar.';
  if (cuantos) return `Enviando… ${cuantos === 1 ? 'Queda 1 cambio' : `Quedan ${cuantos} cambios`}.`;
  return mando && !listo() ? 'Comprobando…' : 'Al día';
}

// ---------- Entrar y salir ----------

/** Firebase ha dejado de mirar cuál es mi casa y no vuelve a hacerlo solo. */
const seHaCortado = () => casaActual() && nube.estadoNube().fase === 'buscando' && nube.estadoNube().lento;

let cola = Promise.resolve();
const enCola = (fn) => { const r = cola.then(fn); cola = r.catch(() => {}); return r; };
const mirar = () => enCola(mirarYa).catch((e) => { console.warn('Casa:', e.code ?? e); esperar(e); });

async function mirarYa() {
  if (!mando) return;
  const { fase, casa, uid } = nube.estadoNube();
  if (casaActual() && (fase === 'sin-casa' || (fase === 'casa' && casa.id !== casaActual()))) await irse();
  if (fase === 'sin-casa') { saliendo = false; elegir = false; await borrarCasas(); }
  if (fase !== 'casa' || saliendo) {
    parar();
    if (seHaCortado() && Date.now() >= hasta) esperar();
    return;
  }
  if (!casaActual()) {
    if (elegir) return;
    if (casa.admin === uid && await nube.casaVacia(casa.id)) { elegir = true; pintar(); return; }
    await abrirCasa(casa.id);
    mensaje('Ahora ves los datos de la casa. Los tuyos siguen guardados aparte en este móvil.');
  }
  empezar(casa.id);
}

async function irse() {
  const perdidos = await cuantosQuedan();
  const aProposito = saliendo;
  parar();
  await dejarCasa();
  saliendo = false;
  if (!aProposito) avisar(`En este móvil vuelve a estar lo tuyo, tal como lo tenías.${perdidos ? ` Había ${plural(perdidos, 'cambio')} sin enviar a la casa y ya no se pueden enviar.` : ''}`, 'Ya no estás en esta casa');
}

/** Quien administra estrena la casa. */
export const estrenar = (conLoMio) => enCola(async () => {
  const { fase, casa } = nube.estadoNube();
  if (fase !== 'casa') throw new nube.Aviso('No se ha podido hacer. Comprueba internet y vuelve a intentarlo.');
  let vacia;
  try { vacia = await nube.casaVacia(casa.id); } catch { throw new nube.Aviso('No hay conexión. Comprueba internet y vuelve a intentarlo.'); }
  elegir = false;
  // Si otro ha empezado mientras tanto, lo mío no se mezcla con lo suyo.
  await abrirCasa(casa.id, { conLoMio: conLoMio && vacia });
  empezar(casa.id);
  if (!vacia) return 'La casa ya tenía datos: son los que ves ahora. Los tuyos siguen guardados aparte.';
  return conLoMio ? 'Listo. Se está enviando lo de este móvil.' : 'Listo. La casa empieza de cero.';
});

/** Deja de usar la casa en este móvil sin salir de ella. */
export const volverALoMio = () => enCola(async () => { parar(); if (casaActual()) await dejarCasa(); });

export async function cerrarSesion() {
  await nube.cerrarSesion();
  await volverALoMio();
}

async function yendome(fn) {
  saliendo = true;
  try { await fn(); } catch (e) { saliendo = false; mirar(); throw e; }
}
export const salir = () => yendome(nube.salir);
/** Antes se deja de enviar: si no, volverían a aparecer cosas mientras se borra. */
export const borrarCasa = () => yendome(async () => { parar(); await nube.borrarCasa(); });

// ---------- Recibir ----------

function empezar(casa) {
  const nueva = { casa };
  const escuchando = nube.escucharDatos(casa, (zona, docs) => {
    if (sesion !== nueva) return;
    enLinea = !!docs;
    if (docs) recibir(zona, docs);
    else pintar();
  }, () => { if (sesion === nueva) { parar(); esperar(); } });
  if (escuchando) { sesion = nueva; remoto = {}; }
}

function parar() {
  nube.dejarEscucha();
  sesion = null;
  remoto = {};
  enLinea = null;
  fotosPorBajar.clear();
  pintar();
}

function recibir(zona, docs) {
  const cuales = [];
  for (const [almacen, ahora] of Object.entries(nube.repartir(zona, docs))) {
    const antes = remoto[almacen];
    remoto[almacen] = ahora;
    // La primera vez se repasa también lo de aquí: lo que no esté en el servidor ni pendiente se quita.
    if (!antes) cuales.push(...compartidos(almacen));
    for (const id of new Set([...(antes?.keys() ?? []), ...ahora.keys()])) if (!igual(antes?.get(id), ahora.get(id))) cuales.push([almacen, id]);
  }
  return actualizar(cuales).then(empujar);
}

async function actualizar(cuales, mas) {
  const esta = sesion;
  try {
    const { faltan, esperan } = await ponerAlDia(remoto, cuales, mas);
    if (sesion !== esta) return;
    for (const [id, h] of faltan) fotosPorBajar.set(id, h);
    bajarFotos();
    clearTimeout(relojEnviados);
    if (esperan) relojEnviados = setTimeout(() => { if (sesion === esta) actualizar([]); }, ESPERA_ENVIADO + 1000);
  } catch (e) {
    console.error(e);
    if (sesion !== esta) return;
    // No se ha podido guardar: se empieza otra vez, para no dar por visto lo que no está.
    parar();
    esperar();
  }
}

async function bajarFotos() {
  if (bajando || !sesion) return;
  bajando = true;
  const esta = sesion;
  try {
    for (const [id, esperada] of fotosPorBajar) {
      const image = await nube.bajarFoto(esta.casa, id);
      if (sesion !== esta) break;
      fotosPorBajar.delete(id);
      // Si no es la esperada, el producto ha vuelto a cambiar y su aviso está al llegar.
      if (image && huella(image) === esperada) await actualizar([['productos', id]], { fotos: new Map([[id, { huella: esperada, image }]]) });
    }
  } catch (e) {
    console.warn('Fotos:', e.code ?? e); // se reintenta con lo siguiente que pase
  } finally {
    bajando = false;
    if (sesion !== esta) bajarFotos();
  }
}

// ---------- Enviar ----------

/** Deja pasar un rato, cada vez más, y vuelve a probar. */
function esperar(e) {
  agotado = e?.code === 'resource-exhausted';
  const ms = Math.min(MAX_ESPERA, 2000 * 2 ** fallos++);
  hasta = Date.now() + ms;
  clearTimeout(reloj);
  reloj = setTimeout(reintentar, ms + 50);
  pintar();
}

function reintentar() {
  hasta = 0;
  if (sesion) { empujar(); bajarFotos(); } else if (mando && navigator.onLine && seHaCortado()) nube.reiniciar();
  else mirar();
}

const avisarBorrados = (perdidos) => avisar(perdidos.map(({ almacen, name }) => (almacen === 'productos'
  ? `«${name}» se ha borrado en la casa. Tu cambio en ese producto no se ha guardado.`
  : `${name ? `La compra «${name}»` : 'Una compra'} se ha borrado en la casa. Tu cambio en esa compra no se ha guardado.`)).join('\n\n'), 'Ya no está');

function avisarRechazado(p) {
  const nombres = [...new Set(p.cambios.map((c) => (c.valor ?? c.base)?.name).filter(Boolean))].map((x) => `«${x}»`).join(', ');
  avisar(`La casa no ha aceptado un cambio${nombres ? ` en ${nombres}` : ''}. Ese cambio se ha quitado de este móvil; lo demás sigue igual.`, 'Cambio no guardado');
}

/** Envía uno. Devuelve false si hay que dejarlo para más tarde. */
async function enviarUno(p) {
  const esta = sesion;
  let r;
  try {
    r = await nube.enviar(esta.casa, p);
    if (sesion !== esta) return false; // sigue pendiente: al repetirlo, la marca dirá que ya está
    // Las categorías y los pasillos no llevan marca: se vuelven a leer para que aquí no reaparezca lo de antes.
    if (p.cambios.some((c) => !conMarca(c.almacen))) Object.assign(remoto, nube.repartir('ajustes', await nube.leerAjustes(esta.casa)));
  } catch (e) {
    if (sesion !== esta) return false;
    const malo = MALOS.includes(e.code) || !e.code;
    if (!malo) { esperar(e); return false; }
    try {
      if (e.code === 'permission-denied' && !(await nube.sigoDentro(esta.casa))) { esperar(); return false; } // la casa lo dirá
    } catch (otro) { esperar(otro); return false; }
    if (sesion !== esta) return false;
    console.error('Cambio rechazado:', e);
    await actualizar([], { pendiente: { id: p.id, valor: null } });
    avisarRechazado(p);
    return true;
  }
  if (sesion !== esta) return false;
  fallos = 0;
  agotado = false;
  const perdido = (c) => r.noSeDeshace || r.perdidos.some((x) => x.almacen === c.almacen && x.id === c.id);
  const cambios = p.cambios.filter((c) => !perdido(c));
  await actualizar(p.cambios.map((c) => [c.almacen, c.id]), { pendiente: { id: p.id, valor: cambios.length ? { ...p, cambios, fotos: p.fotos, enviado: Date.now() } : null } });
  if (r.perdidos.length) avisarBorrados(r.perdidos);
  if (r.noSeDeshace) avisar('No se ha podido deshacer en la casa: otra persona lo ha cambiado después.', 'No se puede deshacer');
  return true;
}

async function empujar() {
  if (enviando) { otraVez = true; return; }
  enviando = true;
  try {
    do {
      otraVez = false;
      const faltan = await porEnviar();
      cuantos = faltan.length;
      pintar();
      if (!cuantos || !sesion || !listo() || !navigator.onLine || Date.now() < hasta || !(await enviarUno(faltan[0]))) break;
      otraVez = true;
    } while (otraVez);
  } catch (e) {
    console.error(e);
  } finally {
    enviando = false;
  }
  if (otraVez) empujar();
}

// ---------- En marcha ----------

let pidiendo = false;
function tomarElMando(robar) {
  if (!robar && pidiendo) return;
  if (!robar) pidiendo = true;
  navigator.locks.request('comprapp-casa', { steal: robar }, () => new Promise(() => {
    if (!robar) pidiendo = false;
    mando = true;
    mirar();
  })).catch(() => { // otra ventana ha tomado el relevo: esta espera a que se cierre
    mando = false;
    parar();
    tomarElMando(false);
  });
}

function volver() {
  if (document.visibilityState === 'visible' && !mando) tomarElMando(true);
  if (!agotado) { fallos = 0; reintentar(); }
}

export function arrancarSincro() {
  nube.alCambiarNube(mirar);
  alCambiar(empujar);
  alQuitarFoto((nombre) => avisar(`La foto de «${nombre}» pesa demasiado para compartirla. El producto se guarda sin ella.`, 'Foto sin compartir'));
  addEventListener('online', volver);
  addEventListener('offline', pintar);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') volver(); });
  tomarElMando(document.visibilityState === 'visible');
  empujar();
}
