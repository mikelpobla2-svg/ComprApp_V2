// Pruebas de la lógica. Se abren en el navegador (/pruebas/) y no tocan tus datos.

import * as m from '../js/datos/modelo.js';
import { sumarDias, diasHasta, hoy, moverMes } from '../js/util/fechas.js';
import { aNumero, limpiarNombre, parecidos, precioDeCampo } from '../js/util/texto.js';
import { emojiDe, pasilloDe } from '../js/datos/clasificar.js';
import { leerCodigo, unidadesDe, unidadesDeTicket } from '../js/servicios/codigos.js';
import { leerRespuesta, textoRecetas } from '../js/servicios/ia.js';
import { leerCopia } from '../js/datos/copia.js';
import { esPosterior } from '../js/dialogos/novedades.js';
import { NOVEDADES, VERSION } from '../js/ayuda.js';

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

prueba('la IA añade unidades del pack y nombre claro', () => igual(
  leerRespuesta('1 | CERV LAGER PK9 33CL | 6,00 | 9 | Cerveza\n2 | PAN |  | 1 | Pan\n| 1 | SAL | 0,40 |'),
  [{ qty: 1, name: 'CERV LAGER PK9 33CL', price: 6, units: 9, clean: 'Cerveza' }, { qty: 2, name: 'PAN', units: 1, clean: 'Pan' }, { qty: 1, name: 'SAL', price: 0.4 }]));

prueba('los descuentos del ticket restan', () => {
  const lineas = leerRespuesta('2 | PAN | 1,00\n1 | DTO 2A UNIDAD | -0,45\n1 | OFERTA | −0,50 €\nDescuento | 0,25\nCUPON | 1,00-\nTotal descuentos | -2,20\nAHORRO | 2,20\n1 | PAN-RALLADO | 0,80');
  igual(lineas.map((l) => [l.price, !!l.discount]), [[1, false], [-0.45, true], [-0.5, true], [-0.25, true], [-1, true], [0.8, false]]);
  igual(Math.round(m.totalCompra({ lines: lineas }) * 100) / 100, 0.6);
});
prueba('la copia conserva descuentos y packs', () => {
  const lines = [{ name: 'CERV', qty: 1, price: 6, units: 9 }, { name: 'DTO', qty: 1, price: -1.5, discount: true }];
  igual(leerCopia({ app: 'comprapp', products: [], purchases: [{ id: 'c', date: '2026-12-25', lines }] }).compras[0].lines, lines);
});

prueba('lo que cambia cada vez no se recuerda al corregir ni se pierde al mover', () => {
  const manzana = p({ quantity: 3, price: 0.5, varies: true });
  const r = m.corregirPrecio(manzana, { price: 1.5, units: 3 }, { price: 1.5, units: 5 }, 'manzana');
  igual([r.packs, r.price], [undefined, 0.3]);
  igual(m.gemelo(manzana, 'despensa').varies, true);
});

prueba('unidades en nombres de ticket', () => igual(
  ['CERV LAGER PK9 33CL', 'PACK 9 CERVEZA', 'YOG NAT 4X', 'CERVEZA 33CLX6', 'HUEVOS L DOCENA', 'HUEVOS MEDIA DOCENA', 'LECHE ENT 1L', 'AGUA 6X1,5L', 'COCA COLA 2L', 'PAN'].map(unidadesDeTicket),
  [9, 9, 4, 6, 12, 6, undefined, 6, undefined, undefined]));
prueba('nombres sin pack ni tamaños', () => igual(
  ['Cerveza pack 9 x 33cl', 'Pack de 9 cervezas', 'Pack 9 latas cerveza', 'Leche entera 1 L', 'YOG NAT 4X', 'Cerveza 0,0 (6 uds.)', 'Tomate frito', 'Pack 6', 'Café molido 250 g'].map(limpiarNombre),
  ['Cerveza', 'Cervezas', 'Cerveza', 'Leche entera', 'YOG NAT', 'Cerveza 0,0', 'Tomate frito', 'Pack 6', 'Café molido']));
prueba('precio de un pack por unidad', () => igual([m.precioUnidad(6, 9), m.precioUnidad(6), m.precioUnidad(undefined, 9), Math.round(m.precioUnidad(6, 9) * 900) / 100], [0.6667, 6, undefined, 6]));
prueba('un precio sin tocar conserva sus decimales', () => igual([precioDeCampo('0,67', 0.6667), precioDeCampo('0,70', 0.6667), precioDeCampo('', 1)], [0.6667, 0.7, undefined]));
prueba('precios raros', () => igual([m.precioRaro(0.67, 6), m.precioRaro(6, 0.67), m.precioRaro(1, 1.3), m.precioRaro(undefined, 6)], [true, true, false, false]));
prueba('un pack cuesta en Gastos lo que el pack', () => igual(m.totalCompra({ lines: [{ qty: 1, price: 6, units: 9 }] }), 6));
prueba('corregir una compra arregla el precio del producto', () => {
  const antes = { name: 'CERV', qty: 9, price: 6 };
  const ahora = { name: 'CERV', qty: 1, price: 6, units: 9 };
  const r = m.corregirPrecio(p({ price: 6 }), antes, ahora, 'cerv');
  igual([r.price, r.packs], [0.6667, { cerv: 9 }]);
  igual(m.corregirPrecio(p({ price: 0.5 }), antes, ahora, 'cerv').price, 0.5);
});
prueba('desempaquetar cuenta las unidades sueltas', () => {
  const r = m.desempaquetar(p({ quantity: 2, price: 6, min: 0, aliases: ['CERV'], lots: [lote(1, 5)], opened: [{ openedAt: hoy(), expiry: hoy() }] }), 9);
  igual([r.quantity, r.price, r.lots, r.packs, r.min], [10, 0.6667, [lote(9, 5)], { cerv: 9 }, 1]);
});
prueba('el historial compara precios por unidad', () => igual(
  m.historialPrecios(p(), [{ date: '2026-01-01', lines: [{ name: 'Leche', qty: 1, price: 6, units: 6 }] }]).map((x) => x.price), [1]));
prueba('orden de versiones y novedades al día', () => igual([esPosterior('1.10', '1.9'), esPosterior('1.1', '1.1'), esPosterior('2.0', '1.9'), NOVEDADES[0].version === VERSION], [true, false, true, true]));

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

prueba('precios escritos de varias formas', () => igual(
  ['1.234,56', "1'50", '1,234.56', '12,5 euros', '1.50', '0,8'].map(aNumero), [1234.56, 1.5, 1234.56, 12.5, 1.5, 0.8]));
prueba('precios que no se entienden', () => igual(['tres', '1e9', '0x10', '-2', '1.2.3', '1,2,3'].map((x) => aNumero(x) ?? null), Array(6).fill(null)));
prueba('volver a cerrar devuelve la fecha que tenía', () => {
  const antes = p({ quantity: 3, lots: [lote(3, 20)] });
  const abierto = m.abrir(antes, 4);
  const r = m.cerrarAbierto(abierto, abierto.opened[0]);
  igual([r.quantity, r.opened, r.lots], [3, [], [lote(3, 20)]]);
});
prueba('volver a cerrar sin fecha guardada no inventa ninguna', () => {
  const r = m.cerrarAbierto(p({ quantity: 1, opened: [{ openedAt: hoy(), expiry: sumarDias(2) }] }), { openedAt: hoy(), expiry: sumarDias(2) });
  igual([r.quantity, r.opened, r.lots], [1, [], []]);
});
prueba('el total no es un producto, el yogur Total sí', () => igual(
  leerRespuesta('1 | TOTAL COMPRA | 9\n1 | IVA 10% | 1\n1 | TARJETA VISA | 9\n1 | BOLSA | 0,10\n1 | TOTAL 0% FAGE | 1,20\n1 | TARJETA REGALO | 5\n1 | BOLSA ENSALADA | 1').map((l) => l.name),
  ['TOTAL 0% FAGE', 'TARJETA REGALO', 'BOLSA ENSALADA']));
{
  const linea = (id, qty = 1, otros = {}) => ({ name: id, qty, price: 1, productId: id, ...otros });
  const vieja = { id: 'c', date: hoy(), source: 'lista', name: 'Súper', lines: [linea('pan', 2), linea('sal'), linea('pilas')] };
  prueba('reconoce la misma compra', () => igual([
    m.compraParecida([vieja], hoy(), new Set(['pan', 'sal', 'ajo']))?.id, m.compraParecida([vieja], sumarDias(-1), new Set(['pan', 'sal'])) ?? null, m.compraParecida([vieja], hoy(), new Set(['ajo', 'pan', 'x', 'y'])) ?? null,
  ], ['c', null, null]));
  prueba('el ticket completa la compra sin repetir líneas', () => {
    const r = m.unirCompra(vieja, { source: 'ticket', lines: [linea('pan', 3), linea('ajo')] });
    igual([r.id, r.name, r.lines.map((l) => `${l.qty} ${l.name}`)], ['c', 'Súper', ['3 pan', '1 ajo', '1 sal', '1 pilas']]);
  });
  prueba('unidades compradas con packs', () => igual([...m.unidadesCompradas({ lines: [linea('a', 2, { units: 6 }), linea('a')] })], [['a', 13]]));
}
prueba('una copia con datos raros se importa arreglada', () => {
  const c = leerCopia({ app: 'comprapp', products: [
    { id: 'a', name: 'Leche', location: 'nevera', quantity: 2, category: { x: 1 }, typicalDays: 1e12, lots: [{ qty: 1, expiry: '2026-02-30' }] },
    { id: 'a', name: 'Pan', quantity: 1 }, { id: 'b', name: '  ', quantity: 1 },
  ], purchases: [{ id: 'c', date: '2026-12-01', mine: 'mucho', lines: [{ name: 'Pan', qty: -3, price: 2 }] }, { id: 'd', date: '2026-13-45', lines: [] }] });
  igual([c.productos.map((x) => [x.id, x.name, x.category, x.typicalDays, x.lots.length]), m.miParte(c.compras[0]), c.descartados],
    [[['a', 'Leche', undefined, undefined, 0], ['a-2', 'Pan', undefined, undefined, 0]], 2, 2]);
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
