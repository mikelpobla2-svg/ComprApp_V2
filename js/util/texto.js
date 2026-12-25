const formatoEuros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

export const euros = (n) => formatoEuros.format(n);

/** Para rellenar un campo de precio: 0.8 -> '0,80' (vacío si no hay). */
export const enCampo = (n) => (n === undefined ? '' : n.toFixed(2).replace('.', ','));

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

/** Convierte '1,45 €' en 1.45. Devuelve undefined si no es un número válido. */
export function aNumero(s) {
  if (s === undefined || s === null || String(s).trim() === '') return undefined;
  const n = Number(String(s).replace(/[€\s]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}
