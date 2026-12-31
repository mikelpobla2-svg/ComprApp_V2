// «Compartir mi casa», dentro de Opciones. Solo existe si hay configuración de Firebase.

import { h, boton, pista } from '../util/dom.js';
import { confirmar, elegir, mensaje, preguntar } from '../util/dialogo.js';
import { casaActual } from '../datos/estado.js';
import { copiar, compartirTexto } from '../servicios/compartir.js';
import * as nube from '../servicios/nube.js';
import * as sincro from '../servicios/sincro.js';
import { plural } from '../util/texto.js';

let paso = ''; // qué formulario se ve: '', crear, entrar, olvido, crear-casa o codigo
let ocupado = false;
let pintado = '';

const nota = h('p', { class: 'nota', role: 'status' });
const cuerpo = h('div', { class: 'pila' });
// La zona es siempre la misma: al repintarse la pantalla no se pierde lo que se está escribiendo.
const marcha = h('p', { class: 'nota', role: 'status' });
const sinRed = h('p', { class: 'texto sin-red' }, 'Para cambiar algo aquí hace falta internet. Tu sesión sigue abierta y el resto de ComprApp funciona igual.');
const zona = h('section', { class: 'panel casa' }, h('h3', {}, '🏡 Compartir mi casa'), marcha, sinRed, nota, cuerpo);

nota.hidden = marcha.hidden = true;

function decir(texto = '', error = false) {
  nota.textContent = texto;
  nota.hidden = !texto;
  nota.classList.toggle('error', error);
}

/** Hace algo con la zona bloqueada, para que no se toque dos veces, y dice cómo ha ido. */
async function hacerlo(fn, bien = '') {
  if (ocupado) return false;
  ocupado = true;
  zona.inert = true;
  decir('Un momento…');
  try {
    const r = await fn();
    decir(typeof r === 'string' ? r : bien);
    return true;
  } catch (e) {
    decir(e.message, true);
    return false;
  } finally {
    ocupado = false;
    zona.inert = false;
    nota.scrollIntoView({ block: 'nearest' });
  }
}

const irA = (cual) => () => { paso = cual; decir(); pintar(); };

// ---------- Formularios ----------

/** campos: [[texto, atributos], ...]. alEnviar recibe lo escrito, en el mismo orden. */
function formulario(campos, aceptar, alEnviar, bien) {
  const entradas = campos.map(([, atributos]) => h('input', { type: 'text', ...atributos }));
  return h('form', {
    class: 'pila', noValidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      hacerlo(() => alEnviar(...entradas.map((i) => (i.type === 'password' ? i.value : i.value.trim()))), bien);
    },
  }, campos.map(([texto], i) => h('label', { class: 'pila' }, texto, entradas[i])), h('button', { type: 'submit', class: 'primario' }, aceptar));
}

const CORREO = ['Correo', { type: 'email', autocomplete: 'username', autocapitalize: 'none', spellcheck: false }];
const clave = (texto, autocomplete) => [texto, { type: 'password', autocomplete }];
const MI_NOMBRE = ['Tu nombre', { maxLength: 40, autocomplete: 'given-name' }];

const conNombre = (texto, cual = 'Escribe tu nombre.') => { if (!texto) throw new nube.Aviso(cual); return texto; };

const sinCuenta = {
  '': () => [
    h('p', { class: 'texto' }, 'Sirve para que varias personas veáis y cambiéis los mismos productos, lista, compras y gastos. Es opcional: sin cuenta, ComprApp sigue funcionando igual y todo se queda en este móvil.'),
    pista('Al compartir, los datos de la casa se guardan en Firebase, un servicio de Google, en Madrid. Los ve toda la casa, también los gastos. Tu correo y tu contraseña los guarda Google aparte, en Estados Unidos. Quien administra el proyecto de Firebase de esta app puede ver los datos de la casa y tu correo, pero no tu contraseña.'),
    boton('primario', irA('crear'), 'Crear una cuenta'),
    boton('', irA('entrar'), 'Ya tengo cuenta'),
    casaActual() && boton('enlace', dejarDeVerla, 'Dejar de usar la casa en este móvil'),
  ],
  crear: () => [
    formulario([CORREO, clave('Contraseña nueva', 'new-password')], 'Crear cuenta', nube.crearCuenta),
    pista(`La contraseña, de al menos ${nube.MIN_CLAVE} letras o números.`),
    boton('', irA('entrar'), 'Ya tengo cuenta'),
    boton('enlace', irA(''), 'Volver'),
  ],
  entrar: () => [
    formulario([CORREO, clave('Contraseña', 'current-password')], 'Entrar', nube.entrar),
    boton('', irA('olvido'), 'He olvidado la contraseña'),
    boton('enlace', irA(''), 'Volver'),
  ],
  olvido: () => [
    formulario([CORREO], 'Enviarme un correo', nube.olvido,
      'Si hay una cuenta con ese correo, te llegará un mensaje para cambiar la contraseña. Mira también en spam. Si no llega, espera unos minutos antes de pedir otro.'),
    boton('enlace', irA('entrar'), 'Volver'),
  ],
};

const sinConfirmar = () => [
  h('p', { class: 'texto' }, `Te hemos enviado un correo a ${nube.estadoNube().correo}. Ábrelo, toca el enlace y vuelve aquí. Mira también en spam.`),
  boton('primario', () => hacerlo(nube.yaConfirmado, 'Correo confirmado.'), 'Ya lo he confirmado'),
  boton('', () => hacerlo(nube.reenviar, 'Correo enviado otra vez. Mira también en spam.'), 'Reenviar el correo'),
];

const sinCasa = {
  '': () => [
    h('p', { class: 'texto' }, 'Todavía no estás en ninguna casa.'),
    boton('primario', irA('crear-casa'), 'Crear una casa'),
    boton('', irA('codigo'), 'Tengo un código'),
  ],
  'crear-casa': () => [
    formulario([['Nombre de la casa', { maxLength: 60, autocomplete: 'off' }], MI_NOMBRE], 'Crear la casa',
      (casa, yo) => nube.crearCasa(conNombre(casa, 'Escribe el nombre de la casa.'), conNombre(yo)), 'Casa creada.'),
    boton('enlace', irA(''), 'Volver'),
  ],
  codigo: () => [
    h('p', { class: 'texto' }, 'Verás los datos de esa casa: productos, lista, compras y gastos. Los tuyos se guardan aparte en este móvil, sin mezclarse, y vuelven si sales.'),
    formulario([['Código', { autocomplete: 'off', autocapitalize: 'characters', spellcheck: false }], MI_NOMBRE], 'Entrar en la casa',
      (codigo, yo) => nube.entrarConCodigo(conNombre(codigo, 'Escribe el código.'), conNombre(yo)), 'Ya estás dentro.'),
    boton('enlace', irA(''), 'Volver'),
  ],
};

// ---------- Dentro de una casa ----------

const bonito = (codigo) => `${codigo.slice(0, 5)}-${codigo.slice(5)}`;
const cuando = new Intl.DateTimeFormat('es', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
const vigentes = () => nube.estadoNube().invitaciones?.filter((i) => i.caduca > Date.now()) ?? [];

async function compartirCodigo(codigo) {
  const r = await compartirTexto('ComprApp', `Entra en mi casa de ComprApp: ${location.origin}${location.pathname}\nEn Opciones → «Compartir mi casa» → «Tengo un código», escribe: ${bonito(codigo)}\nVale una vez y dura 23 horas.`);
  if (r === 'copiado') mensaje('Mensaje copiado. Pégalo donde quieras.');
  if (r === 'nada') mensaje('No se ha podido compartir. Apunta el código.');
}

const copiarCodigo = async (codigo) => mensaje((await copiar(bonito(codigo))) ? 'Código copiado.' : 'No se ha podido copiar. Apunta el código.');

async function cambiarNombre(titulo, valor, maximo, guardar) {
  const nuevo = await preguntar(titulo, { valor, error: (x) => (!x ? 'Escribe un nombre.' : x.length > maximo ? `Como mucho, ${maximo} letras.` : '') });
  if (nuevo && nuevo !== valor) await hacerlo(() => guardar(nuevo), 'Nombre cambiado.');
}

async function quitar(uid, nombre) {
  if (await confirmar(`${nombre} dejará de estar en la casa. Para volver necesitará otro código.`, { titulo: `¿Quitar a ${nombre}?`, aceptar: 'Quitar', peligro: true })) {
    await hacerlo(() => nube.quitar(uid), `${nombre} ya no está en la casa.`);
  }
}

async function pasarCargo(otros) {
  const uid = await elegir('¿Quién administrará la casa?', otros, 'Tú seguirás en la casa, pero ya no podrás invitar ni quitar a nadie.');
  if (uid) await hacerlo(() => nube.pasarCargo(uid), 'Cargo pasado.');
}

/** Aviso de lo que se perdería al dejar la casa en este móvil. */
async function sinEnviar() {
  const n = await sincro.cuantosQuedan();
  return n ? `⚠️ Hay ${plural(n, 'cambio')} sin enviar a la casa: si sigues, se perderá lo que falte.\n\n` : '';
}

async function salir(nombre) {
  if (await confirmar(`${await sinEnviar()}Para volver necesitarás otro código. Los datos de la casa se quedan en ella, y en este móvil vuelve lo tuyo, tal como lo tenías.`, { titulo: `¿Salir de ${nombre}?`, aceptar: 'Salir', peligro: true })) {
    await hacerlo(sincro.salir, 'Has salido de la casa.');
  }
}

async function borrarCasa(nombre) {
  const igual = (x) => x.toLowerCase() === nombre.toLowerCase();
  const escrito = await preguntar('Borrar la casa', {
    ayuda: `Se borra para todos y no se puede deshacer. Se borran también sus productos, compras y fotos. En cada móvil vuelve lo que tenía cada uno antes de entrar. Para confirmarlo, escribe: ${nombre}`,
    aceptar: 'Borrar', error: (x) => (igual(x) ? '' : `Escribe: ${nombre}`),
  });
  if (escrito !== null && igual(escrito)) await hacerlo(sincro.borrarCasa, 'Casa borrada.');
}

async function estrenar(conLoMio) {
  const r = await hacerlo(() => sincro.estrenar(conLoMio));
  if (r) pintar();
}

const porEstrenar = (casa) => [
  h('p', { class: 'nombre-casa' }, casa.nombre),
  h('p', { class: 'texto' }, 'La casa está vacía. ¿Con qué empieza? Lo de este móvil se guarda aparte, tal como está, y vuelve si dejas la casa.'),
  boton('primario', () => estrenar(true), 'Empezar con lo que hay en este móvil'),
  boton('', () => estrenar(false), 'Empezar de cero'),
  boton('peligro', () => borrarCasa(casa.nombre), 'Borrar la casa'),
];

function conCasa() {
  const { casa, uid, invitaciones } = nube.estadoNube();
  if (sincro.hayQueElegir()) return porEstrenar(casa);
  const nombre = (id) => casa.nombres[id] ?? 'Sin nombre';
  const administro = casa.admin === uid;
  const otros = casa.miembros.filter((id) => id !== uid);
  return [
    h('p', { class: 'nombre-casa' }, casa.nombre),
    h('ul', { class: 'gente' }, casa.miembros.map((id) => h('li', {},
      h('span', {}, h('b', {}, nombre(id)), id === uid && ' (tú)', id === casa.admin && h('small', {}, 'Administra la casa')),
      administro && id !== uid && h('button', { type: 'button', class: 'peligro', 'aria-label': `Quitar a ${nombre(id)}`, onclick: () => quitar(id, nombre(id)) }, 'Quitar')))),
    pista('Compartís los productos, la lista, las compras, los gastos y las fotos: todos lo veis y lo podéis cambiar. El aspecto y las copias son de cada móvil.'),
    administro && [
      casa.miembros.length < nube.MAX_PERSONAS
        ? boton('primario', () => hacerlo(nube.invitar, 'Invitación lista. Envía el código a esa persona.'), 'Invitar a alguien')
        : pista(`La casa está completa: caben ${nube.MAX_PERSONAS} personas.`),
      !invitaciones && pista('No se han podido ver las invitaciones pendientes.'),
      vigentes().map(({ codigo, caduca }) => h('div', { class: 'invitacion' },
        h('b', {}, bonito(codigo)),
        h('small', {}, `Vale una vez, hasta el ${cuando.format(caduca)}`),
        h('div', { class: 'dos' },
          boton('', () => compartirCodigo(codigo), 'Compartir'),
          boton('', () => copiarCodigo(codigo), 'Copiar')),
        boton('enlace', () => hacerlo(() => nube.anular(codigo), 'Invitación anulada.'), 'Anular'))),
    ],
    boton('', () => cambiarNombre('Tu nombre', casa.nombres[uid] ?? '', 40, nube.cambiarMiNombre), 'Cambiar mi nombre'),
    administro && boton('', () => cambiarNombre('Nombre de la casa', casa.nombre, 60, nube.cambiarNombreCasa), 'Cambiar el nombre de la casa'),
    administro && otros.length > 0 && [
      boton('', () => pasarCargo(otros.map((id) => [id, nombre(id)])), 'Pasar el cargo a otra persona'),
      pista('Para salir de la casa, antes pasa el cargo.'),
    ],
    administro
      ? boton('peligro', () => borrarCasa(casa.nombre), 'Borrar la casa')
      : boton('peligro', () => salir(casa.nombre), 'Salir de la casa'),
  ];
}

// ---------- La zona entera ----------

async function borrarCuenta() {
  if (await confirmar('Se borra para siempre y no se puede deshacer. Lo que tienes en este móvil no se toca.', { titulo: '¿Borrar tu cuenta?', aceptar: 'Borrar la cuenta', peligro: true })) {
    await hacerlo(nube.borrarCuenta, 'Cuenta borrada.');
  }
}

async function cerrarSesion() {
  const aviso = casaActual() && `${await sinEnviar()}En este móvil vuelve lo tuyo, tal como lo tenías. Sigues en la casa: al entrar en tu cuenta verás otra vez sus datos.`;
  if (!aviso || await confirmar(aviso, { titulo: '¿Cerrar sesión?', aceptar: 'Cerrar sesión' })) await hacerlo(sincro.cerrarSesion, 'Sesión cerrada.');
}

/** Si la sesión se ha cerrado sola, los datos de la casa siguen aquí por si había algo sin enviar. */
async function dejarDeVerla() {
  if (await confirmar(`${await sinEnviar()}En este móvil vuelve lo tuyo, tal como lo tenías.`, { titulo: '¿Dejar de usar la casa en este móvil?', aceptar: 'Dejar de usarla', peligro: true })) await hacerlo(sincro.volverALoMio, 'Vuelves a ver lo tuyo.');
}

const sesion = (fase) => [
  pista(`Has entrado con ${nube.estadoNube().correo}.`),
  boton('enlace', () => cerrarSesion(), 'Cerrar sesión'),
  fase !== 'casa' && boton('enlace', borrarCuenta, 'Borrar mi cuenta'),
];

const esperando = (lento) => () => [
  h('p', { class: 'texto' }, lento ? 'Todavía no se ha podido mirar tu casa. Comprueba internet.' : 'Un momento…'),
  lento && boton('primario', () => { decir(); nube.reiniciar(); }, 'Reintentar'),
];

function pintar() {
  // Sin conexión se esconde, sin perder lo escrito.
  cuerpo.hidden = !navigator.onLine;
  sinRed.hidden = navigator.onLine;
  marcha.textContent = sincro.comoVa();
  marcha.hidden = !marcha.textContent;
  const { fase, lento } = nube.estadoNube();
  const huella = JSON.stringify([nube.estadoNube(), vigentes().length, paso, sincro.hayQueElegir(), casaActual()]);
  if (huella === pintado) return;
  pintado = huella;
  const partes = {
    abriendo: esperando(lento), buscando: esperando(lento), 'sin-confirmar': sinConfirmar, casa: conCasa,
    'sin-cuenta': sinCuenta[paso] ?? sinCuenta[''], 'sin-casa': sinCasa[paso] ?? sinCasa[''],
  };
  const conSesion = ['sin-confirmar', 'sin-casa', 'casa'].includes(fase) && !paso;
  cuerpo.replaceChildren(...[partes[fase](), conSesion && sesion(fase)].flat(Infinity).filter(Boolean));
}

let faseAnterior = '';
nube.alCambiarNube(() => {
  const { fase } = nube.estadoNube();
  if (fase !== faseAnterior) paso = '';
  faseAnterior = fase;
  pintar();
});
sincro.alCambiarSincro(pintar);
addEventListener('online', pintar);
addEventListener('offline', pintar);

export function panelCasa() {
  pintar();
  return zona;
}
