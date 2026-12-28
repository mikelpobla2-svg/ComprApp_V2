const formatoEuros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

export const euros = (n) => formatoEuros.format(n);

/** Para rellenar un campo de precio: 0.8 -> '0,80' (vacío si no hay). */
export const enCampo = (n) => (n === undefined ? '' : n.toFixed(2).replace('.', ','));

/** El precio escrito en un campo; si no se ha tocado, conserva los decimales que tenía. */
export const precioDeCampo = (texto, anterior) => (texto === enCampo(anterior) ? anterior : aNumero(texto));

/** Unidades escritas en un campo: entero y, como poco, 1. */
export const enteroDe = (texto) => Math.max(1, Math.floor(Number(texto) || 1));

/** plural(2, 'producto') -> '2 productos' */
export const plural = (n, palabra, varios = `${palabra}s`) => `${n} ${n === 1 ? palabra : varios}`;

const sinTildes = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Para buscar: sin tildes ni mayúsculas. */
export const simple = (s) => sinTildes(s ?? '').trim();

/** Para comparar nombres: además, sin signos ni espacios de más. */
export const comparable = (s) => sinTildes(s ?? '').replace(/[^a-z0-9]+/g, ' ').trim();

export const porNombre = (a, b) => a.name.localeCompare(b.name, 'es');

const palabrasLargas = (s) => comparable(s).split(' ').filter((p) => p.length >= 4);

/** Productos que comparten alguna palabra de 4 letras o más con el nombre. */
export function parecidos(nombre, productos, excepto) {
  const palabras = new Set(palabrasLargas(nombre));
  if (!palabras.size) return [];
  return productos.filter(
    (p) => !p.freeText && p.id !== excepto && palabrasLargas(p.name).some((x) => palabras.has(x)),
  );
}

/** Los tickets vienen en mayúsculas: 'LECHE ENT 1L' -> 'Leche ent 1l' */
export function nombreBonito(s) {
  const t = s.trim();
  return t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t;
}

const SOBRA_EN_EL_NOMBRE = [
  /\b\d+\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:cl|ml|kg|gr?|l)?\b\.?/gi, // 9 x 33cl
  /\b\d+(?:[.,]\d+)?\s*(?:cl|ml|kg|gr?|l)\b\.?/gi, // 33cl
  /\b\d+\s*(?:packs?|pk|x|uds?|unidades)\b\.?/gi, // 6 uds, 4X
  /\b(?:packs?|pk)\s*(?:de\s+)?\d*(?:\s+(?:latas|botellas|briks?)\b)?/gi, // pack de 9 latas
  /\bx\s*\d+\b/gi, // x6
];

/** Quita del nombre el pack y los tamaños: 'Cerveza pack 9 x 33cl' -> 'Cerveza'. */
export function limpiarNombre(s) {
  const limpio = SOBRA_EN_EL_NOMBRE.reduce((t, r) => t.replace(r, ' '), s)
    .replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ')
    .replace(/^[\s,.\-–]*(?:de\s+)?/i, '').replace(/[\s,\-–(]+$/, '');
  if (!/[a-zñáéíóú]{2}/i.test(limpio)) return s.trim();
  return limpio[0].toUpperCase() + limpio.slice(1);
}

/** Convierte '1,45 €' en 1.45. Devuelve undefined si no es un número válido. */
export function aNumero(s) {
  if (s === undefined || s === null || String(s).trim() === '') return undefined;
  const n = Number(String(s).replace(/[€\s]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}
