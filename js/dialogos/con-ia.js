// Primer paso común de "importar un ticket" e "importar una lista":
// foto -> compartir con la IA -> pegar su respuesta.

import { h, boton, pista } from '../util/dom.js';
import { avisar, mensaje } from '../util/dialogo.js';
import { elegirFoto, fotoParaIA } from '../servicios/fotos.js';
import { compartirFoto, puedeCompartirFoto, copiar, leerPortapapeles } from '../servicios/compartir.js';
import { leerRespuesta } from '../servicios/ia.js';
import { ajuste, ponerAjuste } from '../datos/estado.js';

/**
 * alLeer recibe las líneas entendidas y lo demás que traía la respuesta (total, fecha y líneas raras).
 * con: qué foto hay que adjuntar. recordar: ajuste donde se conserva lo pegado hasta que se guarde.
 * Devuelve el bloque listo para poner en una ventana.
 */
export function pasoIA({ instrucciones, titulo, archivo, ejemplo, con, recordar, alLeer }) {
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

  const guardado = recordar ? ajuste(recordar, '') : '';
  const texto = h('textarea', { rows: 6, placeholder: ejemplo, value: guardado, 'aria-label': 'Respuesta de la IA' });
  const aMano = h('details', { open: !!guardado }, h('summary', {}, 'O pegarla / escribirla a mano'),
    h('div', { class: 'pila' },
      guardado && pista('Aquí sigue lo último que pegaste y no llegaste a guardar.'),
      texto,
      boton('', () => entender(texto.value), 'Revisar')));

  async function entender(respuesta) {
    if (!respuesta.trim()) return avisar('No hay nada que leer. Copia la respuesta de la IA y vuelve a intentarlo.');
    texto.value = respuesta;
    if (respuesta.includes(instrucciones.slice(0, 40))) return avisar('Eso es el texto que preparo yo para la IA, no su respuesta. Pégalo en su chat, copia lo que te conteste y vuelve aquí.');
    if (recordar) await ponerAjuste(recordar, respuesta);
    const extra = {};
    const lineas = leerRespuesta(respuesta, extra);
    if (lineas.length) return alLeer(lineas, extra);
    aMano.open = true;
    return avisar(`No encuentro la lista en ese texto. Lo dejo en el cuadro para que no se pierda. Pídele a la IA que repita la lista con una línea por producto, así:\n\n${ejemplo}`);
  }

  return h('div', { class: 'pila' },
    h('p', { class: 'paso' }, h('b', {}, '1'), 'Pídeselo a la IA'),
    pista(`Copia este texto y pégalo en el chat de tu IA junto con ${con}.`),
    boton('primario', async () => mensaje((await copiar(instrucciones)) ? 'Copiado. Pégalo en el chat de tu IA y adjunta la foto.' : 'No he podido copiarlo.'), '📋 Copiar'),
    h('details', {}, h('summary', {}, 'O enviar la foto desde aquí'),
      h('div', { class: 'pila' },
        h('div', { class: 'dos' },
          boton('', () => elegirYPreparar(true), '📸 Hacer foto'),
          boton('', () => elegirYPreparar(false), '🖼️ Galería')),
        imagen, enviar)),
    h('p', { class: 'paso' }, h('b', {}, '2'), 'Copia su respuesta y vuelve aquí'),
    boton('primario', async () => {
      const copiado = await leerPortapapeles();
      if (copiado === null) { aMano.open = true; texto.focus(); return mensaje('El móvil no me deja leer lo copiado: pégalo en el cuadro.'); }
      return entender(copiado);
    }, '📋 Pegar la respuesta'),
    aMano,
    pista('La foto solo sale del móvil si tú la compartes.'));
}
