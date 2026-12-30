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
  fecha.setDate(fecha.getDate() + Math.min(dias, MAX_DIAS)); // con más, la fecha podría no existir
  return aTexto(fecha);
}

/** Lo más que puede durar algo, en días. */
export const MAX_DIAS = 3650;
const AÑOS_ATRAS = 5;
const AÑOS_ADELANTE = 10;

/** Aviso para una caducidad que no puede ser ('' si está bien o vacía). */
export function errorCaducidad(texto) {
  const año = (n) => aTexto(new Date(new Date().getFullYear() + n, new Date().getMonth(), new Date().getDate()));
  return !texto || (esFecha(texto) && texto >= año(-AÑOS_ATRAS) && texto <= año(AÑOS_ADELANTE)) ? ''
    : `Esa fecha no puede ser. Tiene que estar entre ${año(-AÑOS_ATRAS).slice(0, 4)} y ${año(AÑOS_ADELANTE).slice(0, 4)}.`;
}

/** Aviso para una duración en días. anterior: la que ya tenía guardada, que se respeta. */
export const errorDias = (texto, anterior = 0) =>
  (texto === '' || (Number(texto) >= 1 && Number(texto) <= Math.max(MAX_DIAS, anterior)) ? '' : `Pon de 1 a ${MAX_DIAS} días.`);

/** Días que faltan hasta una fecha (negativo si ya ha pasado). */
export const diasHasta = (texto) => Math.round((aFecha(texto) - aFecha(hoy())) / DIA_MS);

/** 27/12 */
export const corta = (texto) => (texto.includes('NaN') ? 'fecha desconocida' : texto.split('-').reverse().slice(0, 2).join('/'));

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
  if (Number.isNaN(d)) return 'Fecha desconocida';
  if (d < 0) return `Pasado hace ${-d} día${d === -1 ? '' : 's'}`;
  if (d === 0) return 'Último día: hoy';
  if (d === 1) return 'Queda 1 día';
  return `Quedan ${d} días`;
}
