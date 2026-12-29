// Fechas en formato 'AAAA-MM-DD' y siempre en la hora local del móvil.

const DIA_MS = 864e5;

export function aTexto(fecha) {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

export const hoy = () => aTexto(new Date());

export function aFecha(texto) {
  const [a, m, d] = texto.split('-').map(Number);
  return new Date(a, m - 1, d, 12);
}

/** ¿Es una fecha que existe? El 30 de febrero, no. */
export const esFecha = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x) && aTexto(aFecha(x)) === x;

export function sumarDias(dias, desde = hoy()) {
  const fecha = aFecha(desde);
  fecha.setDate(fecha.getDate() + dias);
  return aTexto(fecha);
}

/** Días que faltan hasta una fecha (negativo si ya ha pasado). */
export const diasHasta = (texto) => Math.round((aFecha(texto) - aFecha(hoy())) / DIA_MS);

/** 27/12 */
export const corta = (texto) => texto.split('-').reverse().slice(0, 2).join('/');

const mayuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Viernes, 25 de diciembre */
export const larga = (texto) =>
  mayuscula(aFecha(texto).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));

/** Diciembre de 2026 (recibe 'AAAA-MM') */
export const nombreMes = (mes) =>
  mayuscula(aFecha(`${mes}-01`).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));

export const mesCorto = (mes) =>
  aFecha(`${mes}-01`).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');

/** Mes 'AAAA-MM' desplazado n meses. */
export function moverMes(mes, n) {
  const [a, m] = mes.split('-').map(Number);
  return aTexto(new Date(a, m - 1 + n, 1)).slice(0, 7);
}


export function textoQuedan(fecha) {
  const d = diasHasta(fecha);
  if (d < 0) return `Pasado hace ${-d} día${d === -1 ? '' : 's'}`;
  if (d === 0) return 'Último día: hoy';
  if (d === 1) return 'Queda 1 día';
  return `Quedan ${d} días`;
}
