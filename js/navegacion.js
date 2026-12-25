// Qué pantalla se ve. La dirección lleva el nombre (#lista), así el botón
// "atrás" del móvil funciona y al recargar sigues donde estabas.

export const PESTANAS = ['nevera', 'despensa', 'hogar', 'caducan'];
const PANTALLAS = ['inicio', ...PESTANAS, 'lista', 'compra', 'gastos', 'receta', 'opciones'];

export function pantallaActual() {
  const nombre = location.hash.slice(1);
  return PANTALLAS.includes(nombre) ? nombre : 'inicio';
}

/** Cambiar entre secciones hermanas no llena el historial: "atrás" vuelve al inicio. */
export function ir(pantalla) {
  const actual = pantallaActual();
  if (pantalla === actual) return;
  if (actual === 'inicio' || pantalla === 'compra') location.hash = pantalla;
  else location.replace(`#${pantalla}`);
}

export function volver() {
  if (pantallaActual() === 'compra') ir('lista');
  else ir('inicio');
}

let pintor = () => {};
export const alRefrescar = (fn) => { pintor = fn; };
export const refrescar = () => pintor();

// ---------- Secciones plegadas (preferencia de pantalla, no son datos) ----------

const CLAVE = 'comprapp.plegado';
const plegado = JSON.parse(localStorage.getItem(CLAVE) ?? '{}');
export const estaPlegado = (id) => !!plegado[id];
export function plegar(id, si) {
  if (si) plegado[id] = true;
  else delete plegado[id];
  localStorage.setItem(CLAVE, JSON.stringify(plegado));
}
