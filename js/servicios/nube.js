// Compartir la casa: lo único de la app que habla con Firebase. Sin configuración no hace nada.
// Aquí solo viajan la cuenta, la casa, quién está en ella y las invitaciones: nunca productos, compras ni fotos.

import { firebaseConfig } from '../config.js';

const LIMITE = 15000;
const HORAS = 23; // las reglas admiten 24 como mucho
const ZONAS = ['productos', 'fotos', 'compras', 'bajas', 'ajustes'];
export const MAX_PERSONAS = 10; // el mismo que en las reglas

/** Fallo ya explicado para enseñarlo tal cual. */
export class Aviso extends Error {}

const TARDA = 'Está tardando demasiado. Comprueba internet y vuelve a intentarlo.';
const SIN_RED = 'No hay conexión. Comprueba internet y vuelve a intentarlo.';
const NO_COINCIDE = 'El correo o la contraseña no son correctos.';
export const CODIGO_MALO = 'Ese código no vale. Pide otro.';
const ERRORES = {
  'auth/weak-password': 'La contraseña es demasiado corta. Pon al menos 6 letras o números.',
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
let reloj;
let salgoDe = null; // la casa que dejo yo a propósito
let oyente = () => {};

/** fase: abriendo, sin-cuenta, sin-confirmar, buscando, sin-casa o casa. lento: ofrecer «Reintentar». */
let estado = { fase: 'abriendo', lento: false, uid: '', correo: '', casa: null, invitaciones: [] };
export const estadoNube = () => estado;
/** fn(meHanQuitado) cada vez que cambia algo. */
export const alCambiarNube = (fn) => { oyente = fn; };

function poner(cambios, meHanQuitado = false) {
  estado = { ...estado, lento: false, ...cambios };
  clearTimeout(reloj);
  if (['abriendo', 'buscando'].includes(estado.fase) && !estado.lento) reloj = setTimeout(() => poner({ lento: true }), LIMITE);
  oyente(meHanQuitado);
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
  bd = fb.getFirestore(); // sin más, solo guarda en memoria
  fb.onAuthStateChanged(auth, (u) => seguir(u));
}

/** Tira la conexión con lo que tuviera a medias, para que no se aplique más tarde, y vuelve a mirar. */
export function reiniciar(lento = false) {
  if (estado.fase === 'abriendo') return location.reload();
  dejarDeEscuchar();
  fb.terminate(bd).catch(() => {}); // sin esperar: con mala conexión no termina nunca
  bd = fb.getFirestore();
  return seguir(auth.currentUser, lento);
}

function dejarDeEscuchar() {
  dejarCasa();
  dejarInvitaciones();
  dejarCasa = dejarInvitaciones = () => {};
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
    const meHanQuitado = !!antes && antes.id !== casa?.id && salgoDe !== antes.id;
    if (antes?.id !== casa?.id) salgoDe = null;
    if (casa?.id !== antes?.id || casa?.admin !== antes?.admin || casa?.admin !== uid) {
      dejarInvitaciones();
      dejarInvitaciones = () => {};
      estado.invitaciones = [];
    }
    poner({ fase: casa ? 'casa' : 'sin-casa', casa }, meHanQuitado);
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

/** Mientras dura, que la casa desaparezca es cosa mía y no hay que avisar. */
async function dejandoLaCasa(fn) {
  salgoDe = estado.casa.id;
  try { await fn(); } catch (e) { salgoDe = null; throw e; }
}
export const salir = () => dejandoLaCasa(() => quitar(estado.uid));

async function vaciar(consulta) {
  // De pocos en pocos: cada foto puede pesar 700 KB. Los 15 segundos son para cada tanda.
  while (await intentar(async () => {
    const { docs } = await fb.getDocsFromServer(fb.query(consulta, fb.limit(20)));
    await fb.runTransaction(bd, async (t) => { docs.forEach((d) => t.delete(d.ref)); });
    return docs.length;
  }));
}

/** La casa va al final: si se corta antes, sigue ahí y se puede repetir. */
export const borrarCasa = () => dejandoLaCasa(async () => {
  const { id } = estado.casa;
  for (const zona of ZONAS) await vaciar(fb.collection(bd, 'casas', id, zona));
  await vaciar(lasInvitaciones(id));
  await transaccion((t) => t.delete(refCasa(id)));
});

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

/** Solo para comprobar.html, que prueba el aislamiento a mano. */
export const paraComprobar = () => ({ ...fb, bd });
