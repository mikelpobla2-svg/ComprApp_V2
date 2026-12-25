// Busca un código de barras en las bases abiertas de Open Food Facts y hermanas.
// Es lo único que la app consulta en internet, y solo envía el código.

import { limpiarNombre } from '../util/texto.js';
import { unidadesDe } from './codigos.js';

const BASES = ['openfoodfacts', 'openbeautyfacts', 'openproductsfacts', 'openpetfoodfacts'];
const CAMPOS = 'product_name,product_name_es,brands,image_front_url,image_front_small_url,quantity';
const ESPERA_MS = 8000;

async function consultar(base, codigo) {
  const url = `https://world.${base}.org/api/v2/product/${encodeURIComponent(codigo)}.json?fields=${CAMPOS}`;
  const respuesta = await fetch(url, { signal: AbortSignal.timeout(ESPERA_MS) });
  const datos = respuesta.ok ? await respuesta.json() : null;
  if (datos?.status !== 1) throw new Error('no está');
  const p = datos.product;
  const nombre = [limpiarNombre(p.product_name_es || p.product_name || ''), p.brands?.split(',')[0]].filter(Boolean).join(' - ');
  if (!nombre) throw new Error('sin nombre');
  return {
    name: nombre,
    image: p.image_front_url ?? p.image_front_small_url,
    units: unidadesDe(p.quantity) ?? unidadesDe(p.product_name),
  };
}

/** Devuelve { name, image?, units? } o null si no está o no hay conexión. */
export async function buscarEnCatalogo(codigo) {
  if (!navigator.onLine || !/^\d{8,14}$/.test(codigo)) return null;
  try {
    return await Promise.any(BASES.map((b) => consultar(b, codigo)));
  } catch {
    return null;
  }
}
