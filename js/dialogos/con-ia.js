// Primer paso común de "importar un ticket" e "importar una lista":
// foto -> compartir con la IA -> pegar su respuesta.

import { h, boton, pista } from '../util/dom.js';
import { avisar, mensaje } from '../util/dialogo.js';
import { elegirFoto, fotoParaIA } from '../servicios/fotos.js';
import { compartirFoto, puedeCompartirFoto, copiar, leerPortapapeles } from '../servicios/compartir.js';
import { leerRespuesta } from '../servicios/ia.js';

/** alLeer recibe las líneas entendidas. Devuelve el bloque listo para poner en una ventana. */
export function pasoIA({ instrucciones, titulo, archivo, ejemplo, alLeer }) {
  let foto = null;
  const imagen = h('img', { class: 'foto-previa', alt: 'La foto elegida', hidden: true });
  const enviar = boton('primario', async () => {
    if (!puedeCompartirFoto(foto)) {
      await copiar(instrucciones);
      return avisar('Este navegador no puede compartir fotos. He copiado las instrucciones: abre tu IA, pégalas y adjunta la foto.');
    }
    if (!(await compartirFoto(foto, instrucciones, titulo))) await avisar('No se ha podido abrir el menú de compartir.');
    return undefined;
  }, '📤 Enviar a Gemini u otra IA');
  enviar.hidden = true;

  async function elegirYPreparar(camara) {
    const original = await elegirFoto({ camara });
    if (!original) return;
    try {
      foto = await fotoParaIA(original, archivo);
    } catch {
      await avisar('No se ha podido leer la foto. Prueba con otra.');
      return;
    }
    URL.revokeObjectURL(imagen.src);
    imagen.src = URL.createObjectURL(foto);
    imagen.hidden = enviar.hidden = false;
  }

  const texto = h('textarea', { rows: 6, placeholder: ejemplo, 'aria-label': 'Respuesta de la IA' });
  const aMano = h('details', {}, h('summary', {}, 'O pegarla / escribirla a mano'),
    h('div', { class: 'pila' },
      texto,
      boton('', () => entender(texto.value), 'Revisar'),
      boton('', async () => mensaje((await copiar(instrucciones)) ? 'Instrucciones copiadas' : 'No he podido copiarlas'), '📋 Copiar solo las instrucciones')));

  async function entender(respuesta) {
    const lineas = leerRespuesta(respuesta);
    if (lineas.length) return alLeer(lineas);
    texto.value = respuesta;
    aMano.open = true;
    return avisar(`No encuentro la lista en ese texto. Tiene que haber una línea por producto, así:\n\n${ejemplo}`);
  }

  return h('div', { class: 'pila' },
    h('p', { class: 'paso' }, h('b', {}, '1'), 'Saca la foto y envíala a la IA'),
    h('div', { class: 'dos' },
      boton('', () => elegirYPreparar(true), '📸 Hacer foto'),
      boton('', () => elegirYPreparar(false), '🖼️ Galería')),
    imagen, enviar,
    h('p', { class: 'paso' }, h('b', {}, '2'), 'Copia su respuesta y vuelve aquí'),
    boton('primario', async () => {
      const copiado = await leerPortapapeles();
      if (copiado === null) { aMano.open = true; texto.focus(); return mensaje('El móvil no me deja leer lo copiado: pégalo en el cuadro.'); }
      return entender(copiado);
    }, '📋 Pegar la respuesta'),
    aMano,
    pista('La foto solo sale del móvil si tú la compartes.'));
}
