// Opciones: copia de seguridad, compartir la casa, aspecto, pasillos y ayuda.

import { h, boton, selector, pista } from '../util/dom.js';
import { ventana, avisar, confirmar, mensaje, ocultarMensaje } from '../util/dialogo.js';
import { corta, diasHasta, larga } from '../util/fechas.js';
import { plural } from '../util/texto.js';
import { PASILLOS } from '../datos/clasificar.js';
import { ajuste, ponerAjuste, articulos, casaActual, compras } from '../datos/estado.js';
import { leerNevera } from '../datos/bd.js';
import { descargarCopia, leerCopia, importarCopia, copiaAnterior, deshacerImportacion } from '../datos/copia.js';
import { firebaseConfig } from '../config.js';
import { fichas } from '../dialogos/novedades.js';
import { panelCasa } from './casa.js';
import { ordenPasillos } from './lista.js';
import { COPIAS_EN_CASA, GUIA, NOVEDADES, VERSION } from '../ayuda.js';

// ---------- Importar ----------

async function proponerImportar(copia, origen) {
  const hayDatos = articulos().length > 0 || compras().length > 0;
  const v = ventana({
    titulo: 'Importar datos', clase: 'pequena',
    cuerpo: h('div', { class: 'pila' },
      h('p', { class: 'texto' }, `${origen}${copia.fecha ? ` del ${larga(copia.fecha).toLowerCase()}` : ''}:`),
      h('ul', { class: 'recuento' },
        h('li', {}, h('b', {}, String(copia.productos.length)), ' productos'),
        h('li', {}, h('b', {}, String(copia.compras.length)), ' compras'),
        h('li', {}, h('b', {}, String(copia.categorias.length)), ' categorías')),
      copia.descartados > 0 && pista(`⚠️ ${plural(copia.descartados, 'registro')} del archivo no se entienden y no se importarán.`),
      hayDatos && pista('Combinar: conserva lo que ya hay y actualiza lo que coincida. Sustituir: deja la app igual que la copia.'),
      pista('Antes se guarda cómo está todo ahora, por si quieres volver atrás.'),
      boton('primario', () => v.cerrar('combinar'), hayDatos ? 'Combinar' : 'Importar'),
      hayDatos && boton('', () => v.cerrar('sustituir'), 'Sustituir todo')),
  });
  const modo = await v.cerrado;
  if (!modo) return;
  ocultarMensaje();
  try {
    const r = await importarCopia(copia, { sustituir: modo === 'sustituir' });
    const bien = Object.values(r).every((x) => x.copia === x.guardados);
    await avisar(
      `Productos: ${r.productos.guardados} de ${r.productos.copia}\nCompras: ${r.compras.guardados} de ${r.compras.copia}\nCategorías: ${r.categorias.guardados} de ${r.categorias.copia}\n\n${bien ? 'Está todo. Echa un vistazo antes de borrar la copia o la app antigua.' : 'Falta algo: no borres la copia ni la app antigua.'}`,
      bien ? '✅ Importación comprobada' : '⚠️ Importación incompleta');
  } catch (e) {
    console.error(e);
    await avisar('No se han podido guardar los datos. Puede que el móvil no tenga espacio. No se ha cambiado nada.');
  }
}

function importarArchivo() {
  const entrada = h('input', { type: 'file', accept: '.json,application/json' });
  entrada.addEventListener('change', async () => {
    const archivo = entrada.files?.[0];
    if (!archivo) return;
    let copia;
    try {
      copia = leerCopia(JSON.parse(await archivo.text()));
    } catch {
      await avisar('Ese archivo no es una copia de ComprApp ni de Nevera.');
      return;
    }
    await proponerImportar(copia, `Copia de ${copia.app}`);
  });
  entrada.click();
}

async function traerDeNevera() {
  let datos = null;
  try { datos = await leerNevera(); } catch (e) { console.error(e); }
  if (!datos || !datos.products.length) {
    await avisar('En este navegador no encuentro datos de Nevera. Abre Nevera → ⚙ → «Exportar copia» y luego usa aquí «Importar copia».', 'No hay datos de Nevera');
    return;
  }
  await proponerImportar(leerCopia(datos), 'Datos de Nevera en este móvil');
}

async function volverAtras() {
  if (!(await confirmar('Todo volverá a estar como justo antes de la última importación. Se pierde lo que hayas cambiado desde entonces.', { titulo: '¿Deshacer la importación?', aceptar: 'Deshacer', peligro: true }))) return;
  await deshacerImportacion();
  mensaje('Importación deshecha.');
}

// ---------- Aspecto ----------

export function aplicarTema(tema = ajuste('tema', 'auto')) {
  document.documentElement.style.colorScheme = tema === 'auto' ? 'light dark' : tema === 'claro' ? 'light' : 'dark';
}

function moverPasillo(id, salto) {
  const orden = ordenPasillos();
  const i = orden.indexOf(id);
  [orden[i], orden[i + salto]] = [orden[i + salto], orden[i]];
  return ponerAjuste('pasillos', orden, { refrescar: true });
}

let protegido = null;
navigator.storage?.persisted?.().then((si) => { protegido = si; });

export function opciones() {
  const ultima = ajuste('ultimaCopia');
  const dias = ultima ? -diasHasta(ultima) : null;
  const orden = ordenPasillos();
  const enCasa = casaActual();
  const cuanto = `${plural(articulos().length, 'producto')} y ${plural(compras().length, 'compra')}`;
  return {
    titulo: 'Opciones',
    subtitulo: `ComprApp ${VERSION}`,
    contenido: [
      h('section', { class: 'panel' },
        h('h3', {}, '💾 Copia de seguridad'),
        h('p', { class: 'texto' }, enCasa ? `Estás viendo los datos de la casa, que compartís entre todos: ${cuanto}.` : `Tus datos solo están en este dispositivo: ${cuanto}.`),
        pista(ultima ? `Última copia: ${dias === 0 ? 'hoy' : `hace ${plural(dias, 'día')} (${corta(ultima)})`}.` : 'Todavía no has hecho ninguna copia.',
          protegido ? ' El navegador se ha comprometido a no borrar los datos por falta de espacio.' : ''),
        boton('primario', async () => { await descargarCopia(); mensaje('Copia descargada. Guárdala fuera del móvil (Drive, correo…).'); }, 'Exportar copia'),
        enCasa ? pista('Dentro de una casa no se puede importar una copia ni traer los datos de Nevera: cambiaría los datos de todos. Podrás hacerlo si sales de la casa.') : [
          boton('', importarArchivo, 'Importar copia (ComprApp o Nevera)'),
          boton('', traerDeNevera, '🧊 Traer los datos de Nevera')],
        copiaAnterior() && boton('enlace', volverAtras, `Deshacer la última importación (${corta(copiaAnterior().cuando.slice(0, 10))})`)),
      firebaseConfig && panelCasa(),
      h('section', { class: 'panel' },
        h('h3', {}, '🌗 Aspecto'),
        selector([['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']], ajuste('tema', 'auto'), async (t) => { await ponerAjuste('tema', t); aplicarTema(); })),
      h('section', { class: 'panel' },
        h('h3', {}, '🛒 Orden de los pasillos'),
        pista('Ponlos en el orden en que recorres tu súper. La lista saldrá así.'),
        h('div', { class: 'pasillos' }, orden.map((id, i) => h('div', {},
          h('span', {}, `${PASILLOS[id].icono} ${PASILLOS[id].nombre}`),
          h('button', { type: 'button', 'aria-label': `Subir ${PASILLOS[id].nombre}`, disabled: i === 0, onclick: () => moverPasillo(id, -1) }, '▲'),
          h('button', { type: 'button', 'aria-label': `Bajar ${PASILLOS[id].nombre}`, disabled: i === orden.length - 1, onclick: () => moverPasillo(id, 1) }, '▼'))))),
      h('section', { class: 'panel' },
        h('h3', {}, '📖 Ayuda'),
        boton('', () => fichas('Guía de uso', enCasa ? GUIA.map((f) => (f.titulo === '💾 Copias' ? COPIAS_EN_CASA : f)) : GUIA), 'Guía de uso'),
        boton('', () => fichas('Novedades', NOVEDADES), 'Novedades')),
    ],
  };
}
