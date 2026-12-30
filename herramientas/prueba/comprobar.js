// Comprueba, contra la base de datos de verdad, si esta cuenta puede ver o tocar una casa. Solo en la web de prueba.
// Todo va directo al servidor: ni se lee lo guardado en el navegador ni quedan cambios pendientes sin conexión.

import * as nube from './js/servicios/nube.js';
import { copiar } from './js/servicios/compartir.js';

const $ = (id) => document.getElementById(id);
const LIMITE = 10000;

// Por cada tipo: [dato preparado, dato del intruso, contenido, cambio]. Todo inventado.
const FECHA = '2026-01-01';
const ZONAS = {
  productos: ['prueba-1', 'prueba-2', { name: 'Producto inventado', quantity: 1, location: 'despensa', lots: [] }, { quantity: 2 }],
  fotos: ['prueba-1', 'prueba-2', { image: 'data:image/png;base64,AAAA' }, { image: 'data:image/png;base64,BBBB' }],
  compras: ['prueba-1', 'prueba-2', { date: FECHA, lines: [{ name: 'Compra inventada', qty: 1, price: 1 }] }, { date: '2026-01-02' }],
  bajas: ['prueba-1', 'prueba-2', { date: FECHA, name: 'Baja inventada', qty: 1 }, { qty: 2 }],
  // Las reglas solo admiten estos dos nombres. OJO en la parte 2: ahí habrá ajustes de verdad.
  ajustes: ['categorias', 'pasillos', { lista: ['Inventada'] }, { lista: ['Inventada', 'Otra'] }],
};

const decir = (texto) => { $('aviso').textContent = texto; };
const conLimite = (p) => Promise.race([p, new Promise((_, no) => { setTimeout(() => no(new Error('tarda')), LIMITE); })]);

async function hacerlo(texto, fn) {
  const botones = document.querySelectorAll('button');
  botones.forEach((b) => { b.disabled = true; });
  decir('Un momento…');
  try { await fn(); decir(texto); } catch (e) { decir(e instanceof nube.Aviso ? e.message : `No se ha podido. (${e.code ?? e.message})`); }
  botones.forEach((b) => { b.disabled = false; });
}

// ---------- Mi casa ----------

function escribirEnMiCasa(fn) {
  const { bd, doc, runTransaction } = nube.paraComprobar();
  const { id } = nube.estadoNube().casa;
  return conLimite(runTransaction(bd, async (t) => {
    for (const [zona, [uno, dos, datos]] of Object.entries(ZONAS)) fn(t, (cual) => doc(bd, 'casas', id, zona, cual), uno, dos, datos);
  }));
}
const preparar = () => escribirEnMiCasa((t, ref, uno, _, datos) => t.set(ref(uno), datos));
const limpiar = () => escribirEnMiCasa((t, ref, uno, dos) => { t.delete(ref(uno)); t.delete(ref(dos)); });

// ---------- Probar una casa ----------

/** Bloqueado es solo que el servidor diga que no. Cualquier otro fallo no demuestra nada. */
async function intento(nombre, fn) {
  let salida = 'Permitido';
  try { await conLimite(fn()); } catch (e) { salida = e.code === 'permission-denied' ? 'Bloqueado' : 'Sin comprobar'; }
  return [nombre, salida];
}

async function probar(casa) {
  const f = nube.paraComprobar();
  const { uid } = nube.estadoNube();
  const refCasa = f.doc(f.bd, 'casas', casa);
  const escribir = (fn) => f.runTransaction(f.bd, async (t) => fn(t));
  let ficha;

  const porZona = Object.entries(ZONAS).map(async ([zona, [uno, dos, datos, cambio]]) => {
    const ref = (id) => f.doc(refCasa, zona, id);
    const r = await Promise.all([
      intento(`${zona}: ver la lista`, () => f.getDocsFromServer(f.collection(refCasa, zona))),
      intento(`${zona}: leer uno`, () => f.getDocFromServer(ref(uno))),
      intento(`${zona}: crear`, () => escribir((t) => t.set(ref(dos), datos))),
      intento(`${zona}: cambiar`, () => escribir((t) => t.update(ref(uno), cambio))),
    ]);
    // Si ha podido crear uno, borra ese; si no, prueba con el que ya había.
    return [...r, await intento(`${zona}: borrar`, () => escribir((t) => t.delete(ref(r[2][1] === 'Permitido' ? dos : uno))))];
  });
  const leerCasa = await intento('Leer la casa', async () => { ficha = (await f.getDocFromServer(refCasa)).data(); });
  const meterse = ficha?.miembros?.includes(uid)
    ? ['Meterse sin código (ya estás dentro)', 'Permitido']
    : await intento('Meterse sin código', () => escribir((t) => t.update(refCasa, { miembros: f.arrayUnion(uid), [`nombres.${uid}`]: 'Intruso' })));
  return [leerCasa, ...(await Promise.all(porZona)).flat(), meterse];
}

function ensenar(filas) {
  $('resultados').replaceChildren(...filas.map(([nombre, salida]) => {
    const li = document.createElement('li');
    const b = document.createElement('b');
    b.textContent = salida;
    b.className = salida.split(' ')[0].toLowerCase();
    li.append(nombre, b);
    return li;
  }));
  const hay = (x) => filas.some(([, salida]) => salida === x);
  $('veredicto').textContent = hay('Permitido') ? 'Sí puede' : hay('Sin comprobar') ? 'Repite la prueba' : 'No puede ver ni tocar esta casa';
  $('veredicto').hidden = false;
}

function leerCasaEscrita() {
  const id = $('probar').elements.casa.value.trim();
  if (!/^[A-Za-z0-9]{20}$/.test(id)) throw new nube.Aviso('Ese identificador no está completo. Cópialo con el botón desde la otra cuenta.');
  return id;
}

// ---------- Escuchar ----------

let dejar = null;
function anotar(texto) {
  const li = document.createElement('li');
  li.textContent = `${new Date().toLocaleTimeString('es')} · ${texto}`;
  $('cambios').prepend(li);
}
function parar() {
  dejar?.();
  dejar = null;
  $('escuchar').textContent = 'Escuchar cambios';
}
function escuchar() {
  if (dejar) { parar(); anotar('Has dejado de escuchar.'); return; }
  let casa;
  try { casa = leerCasaEscrita(); } catch (e) { decir(e.message); return; }
  const f = nube.paraComprobar();
  let primera = true;
  $('escuchar').textContent = 'Dejar de escuchar';
  dejar = f.onSnapshot(f.collection(f.bd, 'casas', casa, 'productos'), { includeMetadataChanges: true }, (r) => {
    if (primera && r.metadata.fromCache) return;
    if (primera) anotar(`Escuchando. Ahora hay ${r.size} productos.`);
    else r.docChanges().forEach((c) => anotar(`Ha llegado un cambio: ${{ added: 'producto nuevo', modified: 'producto cambiado', removed: 'producto borrado' }[c.type]}.`));
    primera = false;
  }, (e) => {
    parar();
    anotar(e.code === 'permission-denied' ? 'Permiso cortado: ya no se puede escuchar esta casa.' : `Se ha cortado por otro motivo (${e.code}). Repite la prueba.`);
  });
}

// ---------- En marcha ----------

$('entrar').addEventListener('submit', (e) => {
  e.preventDefault();
  const { correo, clave } = e.target.elements;
  hacerlo('Has entrado.', () => nube.entrar(correo.value.trim(), clave.value));
});
$('salir').addEventListener('click', () => { parar(); hacerlo('Sesión cerrada.', nube.cerrarSesion); });
$('copiar').addEventListener('click', async () => decir((await copiar($('id-mio').textContent)) ? 'Identificador copiado.' : 'No se ha podido copiar.'));
$('preparar').addEventListener('click', () => hacerlo('Tu casa está preparada.', preparar));
$('limpiar').addEventListener('click', () => hacerlo('Datos inventados borrados.', limpiar));
$('escuchar').addEventListener('click', escuchar);
$('probar').addEventListener('submit', (e) => {
  e.preventDefault();
  $('veredicto').hidden = true;
  $('resultados').replaceChildren();
  hacerlo('Prueba terminada.', async () => ensenar(await probar(leerCasaEscrita())));
});

let antes = '';
nube.alCambiarNube(() => {
  const { fase, correo, casa, lento } = nube.estadoNube();
  $('fuera').hidden = fase !== 'sin-cuenta';
  // Sin el correo confirmado todo saldría bloqueado, pero por otro motivo: no se deja probar.
  $('mia').hidden = $('otra').hidden = !['sin-casa', 'casa'].includes(fase);
  $('quien').textContent = `${correo} · ${casa ? casa.nombre : 'Ahora no estás en ninguna casa.'}`;
  $('con-casa').hidden = !casa;
  $('id-mio').textContent = casa?.id ?? '';
  if (fase === antes && !lento) return;
  antes = fase;
  const textos = { 'sin-confirmar': 'Falta confirmar el correo. Hazlo desde la app, en Opciones.', abriendo: 'Abriendo…', buscando: 'Buscando tu casa…' };
  if (lento) decir('Está tardando. Comprueba internet y vuelve a abrir la página.');
  else decir(textos[fase] ?? '');
});
nube.abrirNube().catch((e) => decir(`No se ha podido abrir. (${e.message})`));
