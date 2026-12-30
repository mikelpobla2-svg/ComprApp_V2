// Cámara y lectura de códigos. Usa el lector del móvil si lo tiene (Android)
// y, si no (iPhone y otros), el lector incluido en vendor/zxing.

import { h } from '../util/dom.js';
import { avisar, mensaje, preguntar, recogerMensaje } from '../util/dialogo.js';
import { elMejor, leerCodigo } from './codigos.js';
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

/** Devuelve los textos de todos los códigos que se ven. */
async function leerConZxing(imagen) {
  const { readBarcodes } = await cargarZxing();
  const leidos = await readBarcodes(imagen, { formats: FORMATOS_ZXING, tryHarder: true, maxNumberOfSymbols: 4 });
  return leidos.filter((l) => l.isValid).map((l) => l.text);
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

async function porFoto() {
  const archivo = await elegirFoto({ camara: true });
  if (!archivo) return null;
  const leido = elMejor(await leerConZxing(archivo).catch(() => []));
  if (leido?.code) return leido;
  await avisar(leido?.error ?? 'No se ha podido leer el código. Prueba con más luz y el código bien enfocado.');
  return null;
}

async function escribirlo() {
  const leer = (x) => leerCodigo(x, { aMano: true });
  return leer(await preguntar('Escribe el código de barras', { modo: 'numeric', aceptar: 'Buscar', error: (x) => leer(x)?.error ?? '' }));
}

/**
 * Deja la cámara abierta y llama a alLeer({ code, expiry?, price?, aviso? }) con cada producto,
 * hasta que se pulsa «Listo». alLeer puede abrir ventanas: mientras, no se lee nada.
 */
export const escanearSeguido = (alLeer) => conCamara(alLeer);

/** Lee un solo código. Devuelve { code, expiry?, price?, aviso? } o null si se cancela. */
export async function escanear() {
  const leido = await conCamara();
  if (leido === 'foto') return porFoto();
  if (leido === 'teclado') return escribirlo();
  return leido;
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
    function alVer(leido) {
      const clave = leido.code ?? leido.error;
      const reciente = Date.now() - (vistos.get(clave) ?? 0) < ESPERA_REPETIDO_MS;
      vistos.set(clave, Date.now());
      if (reciente) return;
      navigator.vibrate?.(60);
      if (leido.error) mensaje(leido.error);
      else if (alLeer) procesar(leido);
      else terminar(leido);
    }
    const otraForma = async (cual, pedir) => {
      if (!alLeer) return terminar(cual);
      return procesar(await pedir());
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
          let textos = [];
          if (nativo) textos = (await nativo.detect(video)).map((c) => c.rawValue);
          else if (video.videoWidth) {
            lienzo.width = video.videoWidth;
            lienzo.height = video.videoHeight;
            const ctx = lienzo.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(video, 0, 0);
            textos = await leerConZxing(ctx.getImageData(0, 0, lienzo.width, lienzo.height));
          }
          const leido = elMejor(textos);
          if (leido) alVer(leido);
        } catch { /* un fotograma malo no importa: se prueba con el siguiente */ }
        setTimeout(mirar, 200);
      };
      mirar();
    })();
  });
}
