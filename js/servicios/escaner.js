// Cámara y lectura de códigos. Usa el lector del móvil si lo tiene (Android)
// y, si no (iPhone y otros), el lector incluido en vendor/zxing.

import { h } from '../util/dom.js';
import { avisar, preguntar, recogerMensaje } from '../util/dialogo.js';
import { leerCodigo } from './codigos.js';
import { elegirFoto } from './fotos.js';

const FORMATOS_MOVIL = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'qr_code', 'data_matrix'];
const FORMATOS_ZXING = ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E', 'QRCode', 'DataMatrix'];

let zxing;
function cargarZxing() {
  zxing ??= new Promise((ok, mal) => {
    const script = document.createElement('script');
    script.src = new URL('../../vendor/zxing/zxing-reader.js', import.meta.url);
    script.onload = () => {
      const wasm = new URL('../../vendor/zxing/zxing_reader.wasm', import.meta.url).href;
      window.ZXingWASM.prepareZXingModule({ overrides: { locateFile: () => wasm } });
      ok(window.ZXingWASM);
    };
    script.onerror = () => { zxing = undefined; mal(new Error('No se ha cargado el lector')); };
    document.head.append(script);
  });
  return zxing;
}

async function leerConZxing(imagen) {
  const { readBarcodes } = await cargarZxing();
  const leidos = await readBarcodes(imagen, { formats: FORMATOS_ZXING, tryHarder: true, maxNumberOfSymbols: 1 });
  return leidos.find((l) => l.isValid)?.text ?? null;
}

async function lectorDelMovil() {
  try {
    const admitidos = await window.BarcodeDetector?.getSupportedFormats();
    const formatos = FORMATOS_MOVIL.filter((f) => admitidos?.includes(f));
    return formatos.includes('ean_13') ? new window.BarcodeDetector({ formats: formatos }) : null;
  } catch {
    return null;
  }
}

/** Lee el código de una foto ya hecha. */
export const leerDeFoto = (archivo) => leerConZxing(archivo);

async function porFoto() {
  const archivo = await elegirFoto({ camara: true });
  if (!archivo) return null;
  const texto = await leerDeFoto(archivo).catch(() => null);
  if (!texto) await avisar('No se ha podido leer el código. Prueba con más luz y el código bien enfocado.');
  return texto;
}

async function escribirlo() {
  return preguntar('Escribe el código de barras', { modo: 'numeric', aceptar: 'Buscar' });
}

/**
 * Deja la cámara abierta y llama a alLeer({ code, expiry?, price? }) con cada producto,
 * hasta que se pulsa «Listo». alLeer puede abrir ventanas: mientras, no se lee nada.
 */
export const escanearSeguido = (alLeer) => conCamara(alLeer);

/** Lee un solo código. Devuelve { code, expiry?, price? } o null si se cancela. */
export async function escanear() {
  const texto = await conCamara();
  if (texto === 'foto') return leerCodigo(await porFoto());
  if (texto === 'teclado') return leerCodigo(await escribirlo());
  return leerCodigo(texto);
}

/** Un código que sigue delante de la cámara no cuenta otra vez hasta que se aparta este rato. */
const ESPERA_REPETIDO_MS = 2000;

function conCamara(alLeer) {
  return new Promise((ok) => {
    let flujo = null;
    let fin = false;
    const terminar = (valor) => {
      if (fin) return;
      fin = true;
      flujo?.getTracks().forEach((t) => t.stop());
      recogerMensaje(dialogo);
      dialogo.remove();
      ok(valor);
    };
    // ---------- Varios seguidos ----------
    const vistos = new Map(); // código -> cuándo se vio por última vez
    let ultimo = null;
    let ocupado = false;
    let leidos = 0;
    const hayOtraVentana = () => [...document.querySelectorAll('dialog[open]')].at(-1) !== dialogo;
    async function procesar(leido) {
      if (!leido || ocupado) return;
      ocupado = true;
      ultimo = leido.code;
      try {
        await alLeer(leido);
        leidos++;
        aviso.textContent = `${leidos === 1 ? '1 leído' : `${leidos} leídos`}. Pon el siguiente; para repetir el mismo, apártalo y vuelve a ponerlo.`;
      } finally {
        ocupado = false;
        vistos.set(leido.code, Date.now());
      }
    }
    function alVer(texto) {
      const leido = leerCodigo(texto);
      const reciente = Date.now() - (vistos.get(leido.code) ?? 0) < ESPERA_REPETIDO_MS;
      vistos.set(leido.code, Date.now());
      if (reciente) return;
      navigator.vibrate?.(60);
      procesar(leido);
    }
    const otraForma = async (cual, pedir) => {
      if (!alLeer) return terminar(cual);
      return procesar(leerCodigo(await pedir()));
    };

    const video = h('video', { playsInline: true, muted: true });
    const luz = h('button', { type: 'button', hidden: true, onclick: () => cambiarLuz() }, '🔦 Luz');
    const aviso = h('p', { class: 'esc-aviso' }, 'Abriendo la cámara…');
    const dialogo = h('dialog', { class: 'escaner', 'aria-label': 'Escanear código', oncancel: () => terminar(null), onclose: () => terminar(null) },
      video,
      h('div', { class: 'esc-marco', 'aria-hidden': 'true' }),
      aviso,
      h('div', { class: 'esc-botones' },
        luz,
        h('button', { type: 'button', onclick: () => otraForma('foto', porFoto) }, '📸 Foto'),
        h('button', { type: 'button', onclick: () => otraForma('teclado', escribirlo) }, '⌨️ Escribir'),
        h('button', { type: 'button', onclick: () => terminar(null) }, alLeer ? 'Listo' : 'Cancelar')),
    );
    document.body.append(dialogo);
    dialogo.showModal();

    let encendida = false;
    async function cambiarLuz() {
      encendida = !encendida;
      await flujo.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: encendida }] }).catch(() => {});
    }

    (async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        });
      } catch {
        aviso.textContent = 'No puedo usar la cámara. Haz una foto del código o escríbelo.';
        return;
      }
      if (fin) return flujo.getTracks().forEach((t) => t.stop());
      video.srcObject = flujo;
      await video.play().catch(() => {});
      aviso.textContent = 'Apunta al código de barras o al QR de la etiqueta';
      luz.hidden = !flujo.getVideoTracks()[0].getCapabilities?.().torch;

      const nativo = await lectorDelMovil();
      const lienzo = document.createElement('canvas');
      const mirar = async () => {
        if (fin) return;
        if (ocupado || hayOtraVentana()) {
          // El último sigue delante de la cámara: que no cuente otra vez al volver.
          if (ultimo) vistos.set(ultimo, Date.now());
          setTimeout(mirar, 200);
          return;
        }
        try {
          let texto = null;
          if (nativo) texto = (await nativo.detect(video))[0]?.rawValue;
          else if (video.videoWidth) {
            lienzo.width = video.videoWidth;
            lienzo.height = video.videoHeight;
            const ctx = lienzo.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(video, 0, 0);
            texto = await leerConZxing(ctx.getImageData(0, 0, lienzo.width, lienzo.height));
          }
          if (texto && alLeer) alVer(texto);
          else if (texto) {
            navigator.vibrate?.(60);
            return terminar(texto);
          }
        } catch { /* un fotograma malo no importa: se prueba con el siguiente */ }
        setTimeout(mirar, 200);
      };
      mirar();
    })();
  });
}
