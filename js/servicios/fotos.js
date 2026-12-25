// Fotos: hacerlas o elegirlas, reducirlas y guardarlas dentro de la app.

/** Abre la cámara o la galería. Devuelve el archivo, o null si se cancela. */
export function elegirFoto({ camara = false } = {}) {
  return new Promise((ok) => {
    const entrada = document.createElement('input');
    entrada.type = 'file';
    entrada.accept = 'image/*';
    if (camara) entrada.setAttribute('capture', 'environment');
    entrada.addEventListener('change', () => ok(entrada.files?.[0] ?? null));
    entrada.addEventListener('cancel', () => ok(null));
    entrada.click();
  });
}

async function reducir(archivo, lado) {
  const mapa = await createImageBitmap(archivo);
  const escala = Math.min(1, lado / Math.max(mapa.width, mapa.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(mapa.width * escala);
  lienzo.height = Math.round(mapa.height * escala);
  const ctx = lienzo.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
  mapa.close();
  return lienzo;
}

/** Foto pequeña para guardar con el producto. */
export const fotoDeProducto = async (archivo) => (await reducir(archivo, 480)).toDataURL('image/jpeg', 0.78);

/** Foto con detalle suficiente para que la IA lea un ticket. */
export async function fotoParaIA(archivo, nombre) {
  const lienzo = await reducir(archivo, 1800);
  const blob = await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.85));
  if (!blob) throw new Error('foto');
  return new File([blob], nombre, { type: 'image/jpeg' });
}

/** Descarga una foto de internet para poder verla sin conexión. */
export async function traerFoto(url) {
  try {
    const respuesta = await fetch(url, { signal: AbortSignal.timeout(8000) });
    return respuesta.ok ? await fotoDeProducto(await respuesta.blob()) : undefined;
  } catch {
    return undefined;
  }
}
