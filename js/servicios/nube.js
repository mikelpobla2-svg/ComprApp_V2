// Compartir la casa: lo único de la app que habla con Firebase. Sin configuración no hace nada.
// La cuenta, la casa, quién está en ella, las invitaciones y los datos que se comparten. Cuándo se envían y se reciben lo decide sincro.js.

import { firebaseConfig } from '../config.js';
import { conMarca, resolver } from '../datos/casa.js';

const LIMITE = 15000;
const HORAS = 23; // las reglas admiten 24 como mucho
const ZONAS = ['productos', 'fotos', 'compras', 'bajas', 'ajustes'];
export const MAX_PERSONAS = 10; // el mismo que en las reglas

/** Fallo ya explicado para enseñarlo tal cual. */
export class Aviso extends Error {}

const TARDA = 'Está tardando demasiado. Comprueba internet y vuelve a intentarlo.';
const SIN_RED = 'No hay conexión. Comprueba internet y vuelve a intentarlo.';
const NO_COINCIDE = 'El correo o la contraseña no son correctos.';
export const MIN_CLAVE = 10; // Firebase, si no se le dice otra cosa, admite 6
const CORTA = `La contraseña es demasiado corta. Pon al menos ${MIN_CLAVE} letras o números.`;
export const CODIGO_MALO = 'Ese código no vale. Pide otro.';
const ERRORES = {
  'auth/weak-password': CORTA,
  'auth/password-does-not-meet-requirements': 'Esa contraseña no vale. Prueba con una más larga, con letras y números.',
  'auth/missing-password': 'Escribe la contraseña.',
  'auth/missing-email': 'Escribe tu correo.',
  'auth/invalid-email': 'Ese correo no está bien escrito.',
  'auth/invalid-credential': NO_COINCIDE,
  'auth/wrong-password': NO_COINCIDE,
  'auth/user-not-found': NO_COINCIDE,
  'auth/email-already-in-use': 'Ya hay una cuenta con ese correo. Toca «Ya tengo cuenta».',
  'auth/network-request-failed': SIN_RED,
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos y vuelve a probar.',
  'auth/requires-recent-login': 'Por seguridad, para borrar la cuenta hay que haber entrado hace poco. Toca «Cerrar sesión», entra otra vez y bórrala.',
  'auth/user-token-expired': 'Hay que entrar otra vez: ha cambiado la contraseña o la cuenta ya no existe.',
  'auth/user-disabled': 'Esta cuenta está desactivada.',
  'auth/operation-not-allowed': 'Falta activar «Correo y contraseña» en Firebase.',
  unavailable: SIN_RED,
};

let fb; // las funciones de Firebase, cuando se han cargado
let auth;
let bd;
let dejarCasa = () => {};
let dejarInvitaciones = () => {};
let dejarDatos = null; // solo mientras se escuchan
let reloj;
const oyentes = new Set();

/** fase: abriendo, sin-cuenta, sin-confirmar, buscando, sin-casa o casa. lento: ofrecer «Reintentar». */
let estado = { fase: 'abriendo', lento: false, uid: '', correo: '', casa: null, invitaciones: [] };
export const estadoNube = () => estado;
/** fn() cada vez que cambia algo. */
export const alCambiarNube = (fn) => oyentes.add(fn);

function poner(cambios) {
  estado = { ...estado, lento: false, ...cambios };
  clearTimeout(reloj);
  if (['abriendo', 'buscando'].includes(estado.fase) && !estado.lento) reloj = setTimeout(() => poner({ lento: true }), LIMITE);
  oyentes.forEach((fn) => fn());
}

/** Hace algo con Firebase con un máximo de 15 segundos y explica lo que falle. */
async function intentar(fn, siNoDeja) {
  let limite;
  try {
    return await Promise.race([fn(), new Promise((_, no) => { limite = setTimeout(() => no(new Aviso(TARDA)), LIMITE); })]);
  } catch (e) {
    // También tras un corte: si no, Firebase puede pasarse un minuto sin volver a probar.
    if (e.message === TARDA || e.code === 'unavailable') reiniciar(true);
    if (e instanceof Aviso) throw e;
    if (e.code === 'permission-denied') throw new Aviso(siNoDeja ?? 'No se ha podido hacer. Puede que la casa haya cambiado.');
    throw new Aviso(ERRORES[e.code] ?? `Algo ha fallado. Vuelve a intentarlo. (${e.code ?? e.name})`);
  } finally {
    clearTimeout(limite);
  }
}

// ---------- Arrancar ----------

export async function abrirNube() {
  if (!firebaseConfig) return;
  poner({});
  const partes = await Promise.all(['app', 'auth', 'firestore'].map((x) => import(`../../vendor/firebase/firebase-${x}.js`)));
  fb = Object.assign({}, ...partes);
  auth = fb.initializeAuth(fb.initializeApp(firebaseConfig), { persistence: fb.indexedDBLocalPersistence });
  auth.languageCode = 'es';
  bd = conectar();
  fb.onAuthStateChanged(auth, (u) => seguir(u));
}

// Sin más, solo guarda en memoria: la copia del móvil es la nuestra.
const conectar = () => fb.initializeFirestore(auth.app, { ignoreUndefinedProperties: true });

/** Tira la conexión con lo que tuviera a medias, para que no se aplique más tarde, y vuelve a mirar. */
export function reiniciar(lento = false) {
  if (estado.fase === 'abriendo') return location.reload();
  dejarDeEscuchar();
  fb.terminate(bd).catch(() => {}); // sin esperar: con mala conexión no termina nunca
  bd = conectar();
  return seguir(auth.currentUser, lento);
}

function dejarDeEscuchar() {
  dejarCasa();
  dejarInvitaciones();
  dejarCasa = dejarInvitaciones = () => {};
  dejarEscucha();
}

async function seguir(u, lento = false) {
  dejarDeEscuchar();
  if (!u) return poner({ fase: 'sin-cuenta', uid: '', correo: '', casa: null, invitaciones: [] });
  const casa = u.uid === estado.uid ? estado.casa : null;
  const yo = { uid: u.uid, correo: u.email, casa, invitaciones: [] };
  if (!u.emailVerified) return poner({ ...yo, fase: 'sin-confirmar' });
  poner({ ...yo, fase: 'buscando', lento });
  const conBd = bd;
  try {
    // La credencial puede ser de antes de confirmar el correo, y las reglas miran la credencial.
    if (!(await u.getIdTokenResult()).claims.email_verified) await u.getIdToken(true);
  } catch { /* sin conexión: si hacía falta, lo dirá la consulta */ }
  if (auth.currentUser === u && bd === conBd && estado.fase === 'buscando') escucharCasa(u.uid);
  return undefined;
}

function escucharCasa(uid) {
  dejarDeEscuchar();
  const mia = fb.query(fb.collection(bd, 'casas'), fb.where('miembros', 'array-contains', uid));
  dejarCasa = fb.onSnapshot(mia, { includeMetadataChanges: true }, (r) => {
    // Sin conexión llega vacío: solo cuenta lo que dice el servidor.
    if (r.metadata.fromCache) return;
    const antes = estado.casa;
    const casa = r.empty ? null : { id: r.docs[0].id, ...r.docs[0].data() };
    if (casa?.id !== antes?.id || casa?.admin !== antes?.admin || casa?.admin !== uid) {
      dejarInvitaciones();
      dejarInvitaciones = () => {};
      estado.invitaciones = [];
    }
    poner({ fase: casa ? 'casa' : 'sin-casa', casa });
    if (casa?.admin === uid && dejarInvitaciones.casa !== casa.id) escucharInvitaciones(casa.id);
  }, (e) => { console.warn('Casa:', e.code); poner({ fase: 'buscando', lento: true }); });
}

const lasInvitaciones = (casa) => fb.query(fb.collection(bd, 'invitaciones'), fb.where('casa', '==', casa));

function escucharInvitaciones(casa) {
  dejarInvitaciones = fb.onSnapshot(lasInvitaciones(casa), (r) => {
    poner({ invitaciones: r.docs.map((d) => ({ codigo: d.id, caduca: d.data().caduca.toMillis() })) });
  }, (e) => { console.warn('Invitaciones:', e.code); poner({ invitaciones: null }); });
  dejarInvitaciones.casa = casa;
}

// ---------- Cuenta ----------

export const entrar = (correo, clave) => intentar(() => fb.signInWithEmailAndPassword(auth, correo, clave));

/** Devuelve lo que hay que decir. */
export const crearCuenta = (correo, clave) => intentar(async () => {
  if (clave && clave.length < MIN_CLAVE) throw new Aviso(CORTA);
  const { user } = await fb.createUserWithEmailAndPassword(auth, correo, clave);
  try {
    await fb.sendEmailVerification(user);
    return 'Cuenta creada. Te hemos enviado un correo para confirmarla.';
  } catch {
    return 'La cuenta está creada, pero el correo no ha salido. Toca «Reenviar el correo».';
  }
});

export const olvido = (correo) => intentar(async () => {
  try {
    await fb.sendPasswordResetEmail(auth, correo);
  } catch (e) {
    // Estos dos errores delatarían si el correo tiene cuenta.
    if (!['auth/user-not-found', 'auth/too-many-requests'].includes(e.code)) throw e;
  }
});

export const reenviar = () => intentar(() => fb.sendEmailVerification(auth.currentUser));

export const yaConfirmado = () => intentar(async () => {
  const u = auth.currentUser;
  await fb.reload(u);
  if (!u.emailVerified) throw new Aviso('Todavía no consta como confirmado. Abre el enlace del correo y vuelve a tocar el botón.');
  await u.getIdToken(true); // sin esto, las reglas seguirían diciendo que no
  seguir(u);
});

export const cerrarSesion = () => intentar(() => { dejarDeEscuchar(); return fb.signOut(auth); });

export const borrarCuenta = () => intentar(async () => {
  const u = auth.currentUser;
  if (u.emailVerified) {
    const mias = await fb.getDocsFromServer(fb.query(fb.collection(bd, 'casas'), fb.where('miembros', 'array-contains', u.uid)));
    if (!mias.empty) throw new Aviso('Todavía estás en una casa. Sal de ella antes de borrar la cuenta.');
  }
  await fb.deleteUser(u);
});

// ---------- Casa ----------

const refCasa = (id = estado.casa.id) => fb.doc(bd, 'casas', id);

// Con transacción, y no guardando sin más: no enseña el cambio hasta que el servidor lo acepta ni lo deja pendiente sin conexión.
const transaccion = (fn, siNoDeja) => intentar(() => fb.runTransaction(bd, async (t) => fn(t)), siNoDeja);
const cambiarCasa = (cambios) => transaccion((t) => t.update(refCasa(), cambios));

export const crearCasa = (nombre, miNombre) => transaccion(
  (t) => t.set(fb.doc(fb.collection(bd, 'casas')), { nombre, admin: estado.uid, miembros: [estado.uid], nombres: { [estado.uid]: miNombre } }),
  'Tu correo no está autorizado para crear una casa. Puedes entrar en otra con un código.');

export const cambiarNombreCasa = (nombre) => cambiarCasa({ nombre });
export const cambiarMiNombre = (nombre) => cambiarCasa({ [`nombres.${estado.uid}`]: nombre });
export const pasarCargo = (uid) => cambiarCasa({ admin: uid });
export const quitar = (uid) => cambiarCasa({ miembros: fb.arrayRemove(uid), [`nombres.${uid}`]: fb.deleteField() });

export const salir = () => quitar(estado.uid);

async function vaciar(consulta) {
  // De pocos en pocos: cada foto puede pesar 700 KB. Los 15 segundos son para cada tanda.
  while (await intentar(async () => {
    const { docs } = await fb.getDocsFromServer(fb.query(consulta, fb.limit(20)));
    await fb.runTransaction(bd, async (t) => { docs.forEach((d) => t.delete(d.ref)); });
    return docs.length;
  }));
}

/** La casa va al final: si se corta antes, sigue ahí y se puede repetir. */
export async function borrarCasa() {
  const { id } = estado.casa;
  for (const zona of ZONAS) await vaciar(fb.collection(bd, 'casas', id, zona));
  await vaciar(lasInvitaciones(id));
  await transaccion((t) => t.delete(refCasa(id)));
}

// ---------- Invitaciones ----------

const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin 0, O, 1, I ni L

function codigoNuevo() {
  let codigo = '';
  while (codigo.length < 10) {
    const [n] = crypto.getRandomValues(new Uint8Array(1));
    if (n < 248) codigo += LETRAS[n % 31]; // 248 = 31 × 8: así todas salen igual de a menudo
  }
  return codigo;
}

export const invitar = () => transaccion((t) => {
  for (const i of estado.invitaciones ?? []) if (i.caduca <= Date.now()) t.delete(fb.doc(bd, 'invitaciones', i.codigo));
  t.set(fb.doc(bd, 'invitaciones', codigoNuevo()), { casa: estado.casa.id, caduca: fb.Timestamp.fromMillis(Date.now() + HORAS * 3600000) });
}, 'No se ha podido invitar. Comprueba que la fecha y la hora del móvil están bien.');

export const anular = (codigo) => transaccion((t) => t.delete(fb.doc(bd, 'invitaciones', codigo)));

export const entrarConCodigo = (escrito, miNombre) => intentar(async () => {
  const codigo = escrito.toUpperCase().replace(/[\s-]/g, '');
  if (codigo.length !== 10 || [...codigo].some((x) => !LETRAS.includes(x))) throw new Aviso(CODIGO_MALO);
  const invitacion = fb.doc(bd, 'invitaciones', codigo);
  const leida = await fb.getDocFromServer(invitacion);
  if (!leida.exists()) throw new Aviso(CODIGO_MALO);
  const lote = fb.writeBatch(bd);
  lote.update(refCasa(leida.data().casa), { miembros: fb.arrayUnion(estado.uid), [`nombres.${estado.uid}`]: miNombre, codigo });
  lote.delete(invitacion);
  await lote.commit().catch((e) => { throw e.code === 'not-found' ? new Aviso(CODIGO_MALO) : e; });
}, CODIGO_MALO);

// ---------- Los datos de la casa ----------

const DATOS = ZONAS.filter((z) => z !== 'fotos');
const zonaDe = (casa, zona) => fb.collection(bd, 'casas', casa, zona);
const refDato = (casa, zona, id) => fb.doc(bd, 'casas', casa, zona, id);

/** Como intentar(), pero sin tirar la conexión ni explicar nada: si no sale, el cambio sigue pendiente. */
async function conLimite(promesa) {
  let limite;
  try {
    return await Promise.race([promesa, new Promise((_, no) => { limite = setTimeout(() => no(Object.assign(new Error(TARDA), { code: 'tarda' })), LIMITE); })]);
  } finally {
    clearTimeout(limite);
  }
}

export const casaVacia = async (casa) => (await conLimite(Promise.all(DATOS.map((z) =>
  fb.getDocsFromServer(fb.query(zonaDe(casa, z), fb.limit(1))))))).every((r) => r.empty);

/** ¿Me deja el servidor ver la casa? */
export const sigoDentro = (casa) => conLimite(fb.getDocFromServer(refCasa(casa))).then((d) => d.exists(), (e) => {
  if (e.code === 'permission-denied') return false;
  throw e;
});

/** alLlegar(zona, Map) con todo lo que hay en esa zona, cada vez que cambia, o alLlegar(zona, null) si se ha perdido la conexión. Devuelve false si ya se estaba escuchando. */
export function escucharDatos(casa, alLlegar, alCortarse) {
  if (dejarDatos) return false;
  const bajas = DATOS.map((zona) => fb.onSnapshot(zonaDe(casa, zona), { includeMetadataChanges: true }, (r) => {
    // Sin conexión llega vacío, y borraría todo: solo cuenta lo que dice el servidor.
    alLlegar(zona, r.metadata.fromCache ? null : new Map(r.docs.map((d) => [d.id, d.data()])));
  }, (e) => { console.warn('Datos:', e.code); dejarEscucha(); alCortarse(); }));
  dejarDatos = () => bajas.forEach((fn) => fn());
  return true;
}
/** ¿Contesta el servidor? No pide ningún dato: no gasta lecturas. */
export const hayInternet = () => fetch('https://firestore.googleapis.com/', { method: 'HEAD', mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(8000) }).then(() => true, () => false);
/** Cambia la conexión por otra nueva. Sigue escuchando lo mismo, sin volver a leerlo entero. */
export const reconectar = () => fb.disableNetwork(bd).then(() => fb.enableNetwork(bd)).catch((e) => console.warn('Reconectar:', e.code ?? e));
export function dejarEscucha() {
  dejarDatos?.();
  dejarDatos = null;
}

const porId = (lista = []) => new Map(lista.filter((c) => c?.id).map((c) => [c.id, c]));
/** Las categorías y los pasillos llegan en listas; en la app, cada categoría y cada ajuste es un dato. */
export const repartir = (zona, docs) => (zona === 'ajustes'
  ? { categorias: porId(docs.get('categorias')?.lista), ajustes: new Map(docs.has('pasillos') ? [['pasillos', { id: 'pasillos', valor: docs.get('pasillos').lista }]] : []) }
  : { [zona]: new Map([...docs].map(([id, d]) => [id, { ...d, id }])) });

export const leerAjustes = async (casa) => new Map((await conLimite(Promise.all(['categorias', 'pasillos'].map((id) =>
  fb.getDocFromServer(refDato(casa, 'ajustes', id)))))).filter((d) => d.exists()).map((d) => [d.id, d.data()]));

/** Solo se repite al momento si otro ha escrito a la vez. Los demás fallos se dicen enseguida: cuándo reintentar lo decide sincro.js. */
async function deUnaVez(fn, veces = 5) {
  try {
    return await fb.runTransaction(bd, fn, { maxAttempts: 1 });
  } catch (e) {
    if (veces === 1 || !['aborted', 'failed-precondition', 'already-exists'].includes(e.code)) throw e;
    await new Promise((ok) => { setTimeout(ok, Math.random() * 400); });
    return deUnaVez(fn, veces - 1);
  }
}

/** Aplica un pendiente en el servidor, todo o nada. Puede repetirse entera: no hace nada fuera. Devuelve lo de resolver(). */
export const enviar = (casa, p) => conLimite(deUnaVez(async (t) => {
  const leer = async (zona, id) => { const d = await t.get(refDato(casa, zona, id)); return d.exists() ? { ...d.data(), id } : null; };
  const leidos = new Map(await Promise.all(p.cambios.filter((c) => conMarca(c.almacen)).map(async (c) => [`${c.almacen}|${c.id}`, await leer(c.almacen, c.id)])));
  const categorias = p.cambios.some((c) => c.almacen === 'categorias') ? porId((await leer('ajustes', 'categorias'))?.lista) : new Map();
  const r = resolver(p, (almacen, id) => (almacen === 'categorias' ? categorias.get(id) : leidos.get(`${almacen}|${id}`)));
  for (const { almacen, id, valor, antes } of r.escribir) {
    if (almacen === 'ajustes') t.set(refDato(casa, 'ajustes', id), { lista: valor.valor });
    else if (almacen === 'categorias') {
      if (valor) categorias.set(id, valor);
      else categorias.delete(id);
    } else if (valor) t.set(refDato(casa, almacen, id), valor);
    else t.delete(refDato(casa, almacen, id));
    if (almacen === 'productos' && valor?.foto !== antes?.foto) {
      if (valor?.foto) t.set(refDato(casa, 'fotos', id), { image: p.fotos[valor.foto] });
      else t.delete(refDato(casa, 'fotos', id));
    }
  }
  if (r.escribir.some((c) => c.almacen === 'categorias')) t.set(refDato(casa, 'ajustes', 'categorias'), { lista: [...categorias.values()] });
  return r;
}));

export const bajarFoto = async (casa, id) => (await conLimite(fb.getDocFromServer(refDato(casa, 'fotos', id)))).data()?.image;

/** Solo para comprobar.html, que prueba el aislamiento a mano. */
export const paraComprobar = () => ({ ...fb, bd });
