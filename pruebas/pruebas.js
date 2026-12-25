// Pruebas de la lógica. Se abren en el navegador (/pruebas/) y no tocan tus datos.

import * as m from '../js/datos/modelo.js';
import { sumarDias, diasHasta, hoy, moverMes } from '../js/util/fechas.js';
import { aNumero, parecidos } from '../js/util/texto.js';
import { emojiDe, pasilloDe } from '../js/datos/clasificar.js';
import { leerCodigo, unidadesDe } from '../js/servicios/codigos.js';
import { leerRespuesta, textoRecetas } from '../js/servicios/ia.js';
import { leerCopia } from '../js/datos/copia.js';

const pruebas = [];
const prueba = (nombre, fn) => pruebas.push([nombre, fn]);
const igual = (a, b) => {
  const [x, y] = [JSON.stringify(a), JSON.stringify(b)];
  if (x !== y) throw new Error(`esperaba ${y} y ha salido ${x}`);
};
const p = (datos = {}) => m.producto({ id: 'x', name: 'Leche', location: 'nevera', quantity: 0, min: 1, ...datos });
const lote = (qty, dias) => ({ qty, expiry: sumarDias(dias) });

prueba('sumar con fecha crea un lote', () => igual(m.sumar(p(), 2, sumarDias(5)).lots, [lote(2, 5)]));
prueba('sumar con días típicos estima la fecha', () => igual(m.sumar(p({ typicalDays: 7 }), 1).lots, [{ ...lote(1, 7), approx: true }]));
prueba('en el congelador no hay fechas', () => igual(m.sumar(p({ location: 'congelador' }), 2, sumarDias(5)).lots, []));
prueba('gastar quita lo que antes caduca', () => {
  const r = m.gastar(p({ quantity: 4, lots: [lote(2, 9), lote(2, 2)] }), 3);
  igual([r.quantity, r.lots], [1, [lote(1, 9)]]);
});
prueba('gastar más de lo que hay deja cero', () => igual(m.gastar(p({ quantity: 1 }), 5).quantity, 0));
prueba('gastar no toca las abiertas si quedan cerradas', () => {
  const r = m.gastar(p({ quantity: 2, opened: [{ openedAt: hoy(), expiry: sumarDias(3) }] }), 1);
  igual([r.quantity, r.opened.length], [1, 1]);
});
prueba('gastar con el escáner usa antes la abierta', () => {
  const r = m.gastar(p({ quantity: 2, lots: [lote(1, 9)], opened: [{ openedAt: hoy(), expiry: sumarDias(3) }] }), 1, { abiertasPrimero: true });
  igual([r.quantity, r.opened.length, r.lots.length], [1, 0, 1]);
});
prueba('abrir no alarga la caducidad', () => {
  const r = m.abrir(p({ quantity: 1, lots: [lote(1, 2)] }), 5);
  igual([r.opened[0].expiry, r.lots.length, r.quantity], [sumarDias(2), 0, 1]);
});
prueba('las funciones no modifican el original', () => {
  const o = p({ quantity: 3, lots: [lote(3, 4)], opened: [] });
  const antes = JSON.stringify(o);
  m.gastar(o, 2); m.abrir(o, 3); m.sumar(o, 1); m.mover(o, m.gemelo(o, 'despensa'), 2);
  igual(JSON.stringify(o), antes);
});
prueba('mover reparte unidades y fechas', () => {
  const o = p({ quantity: 3, lots: [lote(2, 2), lote(1, 8)] });
  const r = m.mover(o, m.gemelo(o, 'despensa'), 2);
  igual([r.origen.quantity, r.origen.lots, r.destino.quantity, r.destino.lots], [1, [lote(1, 8)], 2, [lote(2, 2)]]);
});
prueba('mover todo elimina el origen y conserva "esencial"', () => {
  const r = m.mover(p({ quantity: 1, essential: true }), p({ id: 'y', location: 'despensa', quantity: 2 }), 1);
  igual([r.origen, r.destino.quantity, r.destino.essential], [null, 3, true]);
});
prueba('mover al congelador quita las fechas', () => {
  const o = p({ quantity: 1, lots: [lote(1, 2)] });
  igual(m.mover(o, m.gemelo(o, 'congelador'), 1).destino.lots, []);
});
prueba('lo casi vacío no cuenta como stock', () => igual(m.pocoStock(p({ quantity: 2, min: 1, opened: [{ openedAt: hoy(), expiry: hoy(), level: 'casi' }] })), true));
prueba('un esencial entra solo en la lista', () => igual([m.enLista(p({ essential: true, quantity: 1 })), m.enLista(p({ essential: true, quantity: 2 })), m.enLista(p({ quantity: 0 }))], [true, false, false]));
prueba('la lista propone lo que falta', () => {
  igual(m.cantidadLista(p({ quantity: 1, ideal: 6 })), 5);
  igual(m.cantidadLista(p({ quantity: 0, min: 2, essential: true })), 3);
  igual(m.cantidadLista(p({ quantity: 0, ideal: 6, listQty: 2 })), 2);
  igual(m.cantidadLista(p({ quantity: 9, ideal: 6 })), 1);
});
prueba('comprar saca de la lista y suma', () => {
  const r = m.comprar(p({ onList: true, ticked: true, listQty: 3 }), 3, 1.2);
  igual([r.quantity, r.onList, r.ticked, r.listQty, r.price], [3, false, false, 0, 1.2]);
});
prueba('reparto de una compra', () => {
  const c = { lines: [{ qty: 2, price: 5 }, { qty: 1 }] };
  igual([m.miParte(c), m.miParte({ ...c, split: 4 }), m.miParte({ ...c, mine: 0 })], [10, 2.5, 0]);
});
prueba('historial de precios por nombre de ticket', () => {
  const compras = [{ date: '2026-02-01', lines: [{ name: 'LECHE ENT 1L', qty: 1, price: 1 }] }, { date: '2026-01-01', lines: [{ name: 'leche', qty: 1, price: 0.9 }] }];
  igual(m.historialPrecios(p({ aliases: ['LECHE ENT 1L'] }), compras).map((x) => x.price), [0.9, 1]);
});
prueba('caduca pronto: 3 días sí, 4 no', () => igual(m.caducanPronto([p({ quantity: 1, lots: [lote(1, 3)] }), p({ quantity: 1, lots: [lote(1, 4)] })]).total, 1));

prueba('fechas: cambio de hora y de año', () => {
  igual([diasHasta(sumarDias(200)), sumarDias(1, '2026-12-31'), sumarDias(1, '2026-03-28'), moverMes('2026-01', -1)], [200, '2027-01-01', '2026-03-29', '2025-12']);
});
prueba('números con coma y euro', () => igual([aNumero('1,45 €'), aNumero(''), aNumero('abc')], [1.45, undefined, undefined]));
prueba('parecidos por palabras largas', () => igual(parecidos('LECHE ENT 1L', [p(), p({ id: 'z', name: 'Pan' })]).length, 1));

prueba('emojis', () => igual(['Yogur de fresa', 'Tomates', 'Tomate frito', 'Manzanas verdes', 'Pimiento rojo', 'Filete de pollo', 'Xyz'].map(emojiDe), ['🍓', '🍅', '🥫', '🍏', '🌶️', '🍗', undefined]));
prueba('pasillos', () => igual(
  ['Yogur de fresa', 'Tomates', 'Zumo de naranja', 'Pechuga de pollo', 'Lejía', 'Papel higiénico', 'Champú', 'Algo raro'].map((name) => pasilloDe({ name, location: 'despensa' })),
  ['lacteos', 'fruta', 'bebidas', 'carne', 'limpieza', 'limpieza', 'higiene', 'otros']));
prueba('el pasillo elegido a mano manda', () => igual(pasilloDe({ name: 'Tomates', section: 'despensa' }), 'despensa'));

prueba('código de barras normal', () => igual(leerCodigo('8410000000001'), { code: '8410000000001' }));
prueba('QR GS1 con paréntesis', () => igual(leerCodigo('(01)08410000000001(17)261231(3922)345'), { code: '8410000000001', expiry: '2026-12-31', price: 3.45 }));
prueba('QR GS1 seguido, con lote', () => igual(leerCodigo('010841000000000110AB12\x1d17270200'), { code: '8410000000001', expiry: '2027-02-28' }));
prueba('QR GS1 en un enlace', () => igual(leerCodigo('https://tienda.es/01/08410000000001?17=270115'), { code: '8410000000001', expiry: '2027-01-15' }));
prueba('código vacío', () => igual(leerCodigo(null), null));
prueba('unidades de un paquete', () => igual(['6 x 125 g', '12 huevos', '1 L', 'pack de 4', '500 g'].map(unidadesDe), [6, 12, undefined, 4, undefined]));

prueba('leer la respuesta de la IA', () => igual(
  leerRespuesta('Aquí tienes:\n```\ncantidad | nombre | precio\n---|---|---\n2 | LECHE ENT 1L | 0,89\n| 1 | YOG NAT 4X | 1.45 € |\n- 3 | Pan\nTOTAL | 12,30\n```'),
  [{ qty: 2, name: 'LECHE ENT 1L', price: 0.89 }, { qty: 1, name: 'YOG NAT 4X', price: 1.45 }, { qty: 3, name: 'Pan' }]));
prueba('texto de recetas', () => {
  const t = textoRecetas([p({ quantity: 2, lots: [lote(1, 1)] }), p({ id: 'h', name: 'Lejía', location: 'hogar', quantity: 1 })], new Set(['x']));
  igual([t.includes('PRIORIDAD (gastar'), t.includes('caduca mañana'), t.includes('1 ud. sin fecha'), t.includes('Lejía')], [true, true, true, false]);
});

prueba('leer una copia de Nevera', () => {
  const c = leerCopia({
    app: 'nevera', version: 5,
    products: [
      { id: 'a', name: 'Leche', barcode: '123', householdId: 'local', quantity: 2, listQty: 1, location: 'nevera' },
      { id: 'b', name: 'Raro', quantity: -3, lots: [{ qty: 1, expiry: 'mañana' }], image: 'javascript:alert(1)', location: 'marte' },
      { sin: 'id' },
    ],
    purchases: [{ id: 'c', date: '2026-01-02', lines: [{ name: 'Pan', qty: 1, price: 1 }] }, { id: 'd' }],
    categories: [{ id: 'nevera:x', name: 'X', location: 'nevera' }],
  });
  igual([c.app, c.productos.length, c.compras.length, c.categorias.length, c.descartados], ['Nevera', 2, 1, 1, 2]);
  igual([c.productos[0].codes, c.productos[0].listQty], [[{ code: '123', qty: 1 }], 0]);
  igual([c.productos[1].quantity, c.productos[1].lots, c.productos[1].image, c.productos[1].location], [0, [], undefined, 'despensa']);
});
prueba('rechazar archivos que no son copias', () => {
  for (const malo of [null, {}, { products: [] }, { products: 'x' }]) {
    let falla = false;
    try { leerCopia(malo); } catch { falla = true; }
    igual(falla, true);
  }
});

let mal = 0;
const lista = document.querySelector('#lista');
for (const [nombre, fn] of pruebas) {
  const li = document.createElement('li');
  try {
    fn();
    li.textContent = `✓ ${nombre}`;
  } catch (e) {
    mal++;
    li.className = 'mal';
    li.textContent = `✗ ${nombre}: ${e.message}`;
  }
  lista.append(li);
}
const resumen = document.querySelector('#resumen');
resumen.textContent = mal ? `${mal} de ${pruebas.length} pruebas fallan` : `Las ${pruebas.length} pruebas pasan`;
resumen.className = mal ? 'mal' : '';
