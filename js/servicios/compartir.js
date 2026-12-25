// Compartir y copiar usando los menús del móvil.

export async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

export async function leerPortapapeles() {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

/** Resultado: 'compartido', 'cancelado', 'copiado' o 'nada'. */
export async function compartirTexto(title, text) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'compartido';
    } catch (e) {
      if (e.name === 'AbortError') return 'cancelado';
    }
  }
  return (await copiar(text)) ? 'copiado' : 'nada';
}

export const puedeCompartirFoto = (archivo) => !!navigator.canShare?.({ files: [archivo] });

/** Comparte la foto y deja las instrucciones copiadas por si la otra app no las recoge. */
export async function compartirFoto(archivo, text, title) {
  await copiar(text);
  try {
    await navigator.share({ files: [archivo], text, title });
    return true;
  } catch (e) {
    return e.name === 'AbortError';
  }
}
