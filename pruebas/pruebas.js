// Pruebas de la lógica. Se abren en el navegador (/pruebas/) y no tocan tus datos.

import * as m from '../js/datos/modelo.js';
import { juntar, igual as dicenLoMismo } from '../js/datos/juntar.js';
import { corta, errorCaducidad, errorDias, sumarDias, diasHasta, hoy, moverMes, textoQuedan } from '../js/util/fechas.js';
import { aNumero, errorPrecio, errorUnidades, leerApuntes, limpiarNombre, mismoNombre, parecidos, precioDeCampo } from '../js/util/texto.js';
import { emojiDe, pasilloDe } from '../js/datos/clasificar.js';
import { plazo, sitioHabitual, fiabilidad, textoLote } from '../js/datos/caducidades.js';
import { proponer } from '../js/dialogos/ticket.js';
import { PEDIR_TICKET } from '../js/servicios/instrucciones-ia.js';
import { elMejor, leerCodigo, unidadesDe, unidadesDeTicket } from '../js/servicios/codigos.js';
import { leerRespuesta, textoRecetas } from '../js/servicios/ia.js';
import { leerCopia } from '../js/datos/copia.js';
import { apuntar, conPendientes, discrepancia, resolver } from '../js/datos/casa.js';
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
  igual([r.quantity, r.onList, r.ticked, r.listQty, r.price, r.priceUnits], [3, false, false, 0, 1.2, 3]);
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

prueba('código de barras normal', () => igual(leerCodigo('8410000000009'), { code: '8410000000009' }));
prueba('QR GS1 con paréntesis', () => igual(leerCodigo('(01)08410000000009(17)261231(3922)345'), { code: '8410000000009', expiry: '2026-12-31', price: 3.45 }));
prueba('QR GS1 seguido, con lote', () => igual(leerCodigo('010841000000000910AB12\x1d17270200'), { code: '8410000000009', expiry: '2027-02-28' }));
prueba('QR GS1 en un enlace', () => igual(leerCodigo('https://tienda.es/01/08410000000009?17=270115'), { code: '8410000000009', expiry: '2027-01-15' }));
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
  const r = m.corregirPrecio(manzana, { qty: 1, price: 1.5, units: 3 }, { qty: 1, price: 1.5, units: 5 }, 'manzana');
  igual([r.packs, r.price, r.priceUnits], [undefined, 1.5, 5]);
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
  igual([r.price, r.priceUnits, r.packs], [6, 9, { cerv: 9 }]);
  igual(m.corregirPrecio(p({ price: 0.5 }), antes, ahora, 'cerv').price, 0.5);
});
prueba('desempaquetar cuenta las unidades sueltas', () => {
  const r = m.desempaquetar(p({ quantity: 2, price: 6, min: 0, aliases: ['CERV'], lots: [lote(1, 5)], opened: [{ openedAt: hoy(), expiry: hoy() }] }), 9);
  igual([r.quantity, r.price, m.precioUd(r), r.lots, r.packs, r.min], [10, 6, 0.6667, [lote(9, 5)], { cerv: 9 }, 1]);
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
  leerRespuesta('1 | TOTAL COMPRA | 9\n1 | IVA 10% | 1\n1 | TARJETA VISA | 9\n1 | BOLSA PLASTICO | 0,10\n1 | TOTAL 0% FAGE | 1,20\n1 | TARJETA REGALO | 5\n1 | BOLSA ENSALADA | 1').map((l) => l.name),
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

// ---------- Caducidades orientativas ----------
const aprox = (qty, dias, otros = {}) => ({ qty, expiry: sumarDias(dias), approx: true, ...otros });

prueba('la tabla de caducidades', () => igual(
  [['Yogur de fresa', 'nevera'], ['Leche fresca', 'nevera'], ['Queso fresco', 'nevera'], ['Hummus', 'nevera'], ['Pechuga de pollo', 'nevera'], ['Huevos', 'nevera'], ['Manzanas', 'nevera'],
    ['Leche entera', 'despensa'], ['Macarrones', 'despensa'], ['Tomate frito', 'despensa'], ['Tomate', 'nevera'], ['Zumo de naranja', 'despensa'], ['Galletas de chocolate', 'despensa'],
    ['Atún en aceite', 'despensa'], ['Pan de molde', 'despensa'], ['Nueces', 'despensa'], ['Chorizo', 'nevera'], ['Hamburguesa de pollo', 'nevera'], ['Kiwi', 'nevera'], ['Xyz', 'nevera'], ['Xyz', 'despensa'],
  ].map(([n, s]) => Object.values(plazo(n, s)).join(' ')),
  ['14 baja', '7 baja', '7 baja', '7 baja', '1 baja', '21 baja', '28 media', '90 alta', '365 alta', '90 media', '2 media', '240 alta', '60 media',
    '365 alta', '3 media', '30 media', '14 baja', '1 baja', '3 media', '3 baja', '14 baja']));
prueba('congelador y hogar no tienen plazo', () => igual([plazo('Pollo', 'congelador'), plazo('Lejía', 'hogar')], [null, null]));
prueba('sitio habitual de un producto', () => igual(['Yogur', 'Arroz', 'Lejía', 'Helado', 'Xyz'].map((n) => sitioHabitual(n) ?? null), ['nevera', 'despensa', 'hogar', 'congelador', null]));
prueba('todo recibe fecha orientativa, desde el día de la compra', () => igual(
  [m.sumar(p({ name: 'Yogur' }), 2, undefined, sumarDias(-4)).lots, m.sumar(p({ name: 'Yogur', typicalDays: 9 }), 1).lots], [[aprox(2, 10)], [aprox(1, 9)]]));
prueba('lo que se lee en cada fecha', () => {
  const dia = (n) => sumarDias(n).split('-').reverse().slice(0, 2).join('/');
  igual([textoLote(p({ name: 'Pollo' }), aprox(1, 1)), textoLote(p({ name: 'Yogur' }), aprox(1, 9)), textoLote(p({ name: 'Yogur' }), aprox(1, -5)), textoLote(p(), lote(1, 9)), textoLote(p({ name: 'Uvas' }), aprox(1, 0))],
    ['Aprox. mañana · fiabilidad baja: mira el envase', `Aprox. ${dia(9)} · fiabilidad baja`, `Aprox. ${dia(-5)} · fiabilidad baja: mira el envase`, `Caduca ${dia(9)} · confirmada`, 'Aprox. hoy · fiabilidad media']);
});
prueba('del congelador a la nevera: 1 día y fiabilidad baja', () => {
  const enCongelador = m.sumar(p({ name: 'Arroz', location: 'congelador' }), 2);
  igual(enCongelador.lots, []);
  const { origen, destino } = m.mover(enCongelador, m.gemelo(enCongelador, 'nevera'), 1);
  igual([origen.quantity, destino.lots, fiabilidad(destino, destino.lots[0])], [1, [aprox(1, 1, { rel: 'baja' })], 'baja']);
  igual(m.cambiarSitio(enCongelador, 'nevera').lots, [aprox(2, 1, { rel: 'baja' })]);
});
prueba('ida y vuelta al congelador no recupera la fecha ni pierde los días aprendidos', () => {
  const o = p({ name: 'Pollo', quantity: 1, typicalDays: 2, lots: [lote(1, 9)] });
  const helado = m.mover(o, m.gemelo(o, 'congelador'), 1).destino;
  const vuelta = m.mover(helado, m.gemelo(helado, 'nevera'), 1).destino;
  igual([helado.lots, vuelta.lots, m.sumar({ ...vuelta, lots: [] }, 1).lots], [[], [aprox(1, 1, { rel: 'baja' })], [aprox(1, 2)]]);
});
prueba('lo ya guardado no cambia de fecha al cargarlo ni al moverlo', () => {
  const o = p({ quantity: 3, lots: [lote(1, 4), aprox(1, 20)] });
  igual([o.lots, m.cambiarSitio(o, 'despensa').lots], [[lote(1, 4), aprox(1, 20)], [lote(1, 4), aprox(1, 20)]]);
});

// ---------- Compra entera ----------
/** De la respuesta de la IA a lo que entra en casa, con lo dudoso ya propuesto y sin tocar nada. */
const comprarTicket = (texto, casa = [], cambiar = () => {}, datos = {}) => {
  const lineas = leerRespuesta(texto).map((l) => proponer(l));
  cambiar(lineas);
  const r = m.entradaDeTicket(casa, lineas, datos);
  return { ...r, lineas, casa: [...r.cambiados.values()] };
};
const NORMAL = 'FECHA | 2026-12-28\n2 | LECHE ENT 1L | 0,89 | 1 | Leche entera | despensa | |\n1 | YOG NAT 4X | 1,45 | 4 | Yogur natural | nevera | 2027-01-15 |\n1 | MANZANA GOLDEN | 2,40 | peso | Manzana | nevera | |\n1 | GUISANTES CONG | 1,30 | 1 | Guisantes | congelador | |\n1 | LEJIA | 0,95 | 1 | Lejía | hogar\n1 | BOLSA | 0,15\n1 | DTO | -0,45\nTOTAL | 7,58';

prueba('ticket normal: columnas, total, fecha y bolsa', () => {
  const extra = {};
  const l = leerRespuesta(NORMAL, extra);
  igual(extra, { raras: [], fecha: '2026-12-28', bolsas: 0.15, total: 7.58 });
  igual(l[1], { qty: 1, name: 'YOG NAT 4X', price: 1.45, units: 4, clean: 'Yogur natural', sitio: 'nevera', caduca: '2027-01-15' });
  igual(Math.round((m.totalCompra({ lines: l }) + extra.bolsas) * 100) / 100, extra.total);
});
prueba('ticket normal: todo entra con sitio, fecha y precio pagado', () => {
  const { casa, compra } = comprarTicket(NORMAL, [], undefined, { dia: '2026-12-28' });
  igual(casa.map((x) => [x.name, x.location, x.quantity, x.price, x.lots.map((l) => `${l.expiry}${l.approx ? '~' : ''}`).join()]), [
    ['Leche entera', 'despensa', 2, 1.78, '2027-03-28~'], ['Yogur natural', 'nevera', 4, 1.45, '2027-01-15'], ['Manzana', 'nevera', 1, 2.4, '2027-01-25~'],
    ['Guisantes', 'congelador', 1, 1.3, ''], ['Lejía', 'hogar', 1, 0.95, '']]);
  igual(Math.round(m.totalCompra({ lines: compra }) * 100) / 100, 7.43);
});
prueba('la bolsa cuenta en Gastos y no entra en casa', () => {
  const { casa, compra } = comprarTicket(NORMAL, [], undefined, { bolsas: 0.15 });
  igual([casa.some((x) => /bolsa/i.test(x.name)), compra.at(-1), Math.round(m.totalCompra({ lines: compra }) * 100) / 100], [false, { name: 'Bolsa', qty: 1, price: 0.15 }, 7.58]);
  const otraVez = m.unirCompra({ id: 'c', lines: [...compra, { name: 'Pilas', qty: 1, price: 2 }] }, { lines: compra });
  igual([otraVez.lines.filter((l) => l.name === 'Bolsa').length, otraVez.lines.length], [1, compra.length + 1]);
});
prueba('a peso: entra 1, se cuentan 5 y el gasto sigue igual', () => {
  const { casa: [manzana], compra } = comprarTicket('1 | MANZANA | 2,40 | peso | Manzana | nevera');
  const cinco = m.contarPiezas(manzana, 4);
  igual([manzana.quantity, cinco.quantity, cinco.price, m.totalCompra({ lines: compra }), m.importeEstimado(cinco, 5), cinco.lots], [1, 5, 2.4, 2.4, 2.4, [aprox(5, 28)]]);
  igual(m.valorUnidad(cinco) * 5, 2.4);
});
prueba('los kilos no son la cantidad', () => igual(
  ['0,850 | TOMATE | 1,90', '1,2 kg | PERA | 2,10', '1 | UVA | 3,00 | 0,5 kg'].flatMap((t) => leerRespuesta(t)).map((l) => [l.qty, l.price, l.peso]), [[1, 1.9, true], [1, 2.1, true], [1, 3, true]]));
prueba('a peso no se propone un número recordado', () => {
  const casa = [p({ name: 'Pera', packs: { pera: 3 }, quantity: 0 })];
  igual(comprarTicket('1 | PERA | 2 | peso', casa, ([l]) => { l.destino = 'x'; l.trae = 1; }, {}).casa[0].quantity, 1);
});
prueba('ticket dudoso: avisa y no inventa', () => {
  const l = leerRespuesta('1 | PECH POLLO | 5,20 | 1 | Pechuga | nevera | 31/02/2027 | precio borroso\n1 | XYZQ | | 1 | Xyzq\n1 | YOG | 1 | 1 | Yogur | nevera | 2020-01-01').map((x) => proponer(x));
  igual(l.map((x) => x.dudas.length), [1, 2, 1]);
  igual(l.map((x) => x.caduca ?? null), [null, null, null]);
});
prueba('fechas de envase escritas de varias formas', () => igual(
  ['2027-01-15', '15/01/2027', '15.1.27', '02/2027'].map((f) => leerRespuesta(`1 | PAN | 1 | 1 | Pan | despensa | ${f}`)[0].caduca), ['2027-01-15', '2027-01-15', '2027-01-15', '2027-02-28']));
prueba('texto mal pegado', () => {
  const extra = {};
  igual(leerRespuesta('Lo siento, no puedo ver la foto.', extra), []);
  igual([leerRespuesta('', extra), leerRespuesta('TOTAL: 12,30 €', extra), extra.total], [[], [], 12.3]);
  igual(leerRespuesta('1 | PAN | 1,00\n1 |\n2 | 33', extra).length, 1);
  igual([extra.raras, extra.total ?? null], [['1 |', '2 | 33'], 12.3]);
});
prueba('el ejemplo del texto para la IA se entiende y cuadra', () => {
  const extra = {};
  const l = leerRespuesta(PEDIR_TICKET.split('Ejemplo:')[1], extra);
  igual([l.length, Math.round(m.totalCompra({ lines: l }) * 100) / 100, extra.raras], [6, extra.total, []]);
});
prueba('aprende el nombre, el sitio y los días; la fecha del envase no', () => {
  const uno = comprarTicket('1 | QSO LONCH | 2,00 | 1 | Queso | nevera | 2099-01-01', [], ([l]) => { l.enCasa = 'Queso en lonchas'; l.sitio = 'despensa'; l.dias = 11; l.caduca = sumarDias(40); }).casa[0];
  igual([uno.name, uno.location, uno.buySite, uno.typicalDays, uno.lots], ['Queso en lonchas', 'despensa', 'despensa', 11, [lote(1, 40)]]);
  const dos = m.comprar(uno, 1, 2);
  igual([uno.aliases, dos.lots[0]], [['QSO LONCH'], aprox(1, 11)]);
});
prueba('corregir el sitio no mueve lo que ya había', () => {
  const casa = [p({ name: 'Pan', location: 'despensa', quantity: 2, lots: [aprox(2, 1)], onList: true })];
  const r = comprarTicket('1 | PAN | 1', casa, ([l]) => Object.assign(l, { destino: 'x', enCasa: 'Pan', sitio: 'congelador' }));
  igual(r.casa.map((x) => [x.location, x.quantity, x.buySite, x.onList, x.lots.length]), [['despensa', 2, 'congelador', false, 1], ['congelador', 1, 'congelador', false, 0]]);
});
prueba('el ticket de una compra ya apuntada no suma dos veces y confirma la fecha', () => {
  const casa = [m.sumar(p({ name: 'Yogur' }), 4)];
  const misma = { lines: [{ name: 'Yogur', qty: 4, price: 0.4, productId: 'x' }] };
  const r = comprarTicket(`1 | YOGUR | 1,60 | 4 | Yogur | nevera | ${sumarDias(20)}`, casa, ([l]) => Object.assign(l, { destino: 'x', enCasa: 'Yogur', sitio: 'nevera' }), { misma });
  igual([r.casa[0].quantity, r.casa[0].lots, r.casa[0].price], [4, [lote(4, 20)], 1.6]);
});
prueba('una copia antigua conserva fechas y precios', () => {
  const vieja = { app: 'comprapp', version: 1, products: [{ id: 'a', name: 'Leche', location: 'nevera', quantity: 5, price: 0.89, typicalDays: 7, varies: true,
    lots: [{ qty: 2, expiry: '2026-12-31' }, { qty: 1, expiry: '2027-01-05', approx: true }] }, { id: 'b', name: 'Pollo', location: 'congelador', quantity: 1 }], purchases: [] };
  const [leche, pollo] = leerCopia(vieja).productos;
  igual([leche.quantity, leche.price, m.precioUd(leche), leche.typicalDays, leche.lots, pollo.lots], [5, 0.89, 0.89, 7, vieja.products[0].lots, []]);
});
prueba('la copia nueva conserva lo aprendido', () => {
  const x = m.producto({ id: 'a', name: 'Pan', price: 2, priceUnits: 3, buySite: 'congelador', typicalDays: 4, typicalFor: 'despensa', quantity: 1, lots: [aprox(1, 1, { rel: 'baja' })] });
  igual(leerCopia({ app: 'comprapp', products: [JSON.parse(JSON.stringify(x))] }).productos.map((y) => [y.priceUnits, y.buySite, y.typicalFor, y.lots[0].rel]), [[3, 'congelador', 'despensa', 'baja']]);
});

// ---------- Lo que se escribe y se lee ----------
prueba('apuntar varios, con decimales, palabras y cantidades', () => {
  const leer = (t, conocidos = []) => leerApuntes(t, (n) => conocidos.includes(n)).map((a) => (a.qty ? `${a.qty}×${a.name}` : a.name));
  igual(['leche, pan,huevos', 'aceite 0,2º', 'leche 1,5 l', 'sal y pimienta', 'dos tomates, 100 huevos', '100 g de jamón', '1000 huevos', ' , '].map((t) => leer(t)),
    [['leche', 'pan', 'huevos'], ['aceite 0,2º'], ['leche 1,5 l'], ['sal y pimienta'], ['2×tomates', '100×huevos'], ['100 g de jamón'], ['1000×huevos'], []]);
  igual(leer('20 b. basura', ['20 b. basura']), ['20 b. basura']);
});
prueba('el mismo nombre en singular o plural, pero no parecido', () => igual(
  [['Tomates', 'tomate'], ['Limón', 'limones'], ['pez', 'Peces'], ['Tomates cherry', 'tomate cherry'], ['Tomate frito', 'tomate'], ['Pan', 'Pana'], ['Leche 1 l', 'Leche 2 l']].map(([a, b]) => mismoNombre(a, b)),
  [true, true, true, true, false, false, false]));

prueba('caducidades y duraciones con límite, y nunca NaN', () => {
  igual([sumarDias(-1700), sumarDias(3600), '', '0001-01-01', '9999-12-31', sumarDias(-1900), '2027-02-30'].map((f) => !errorCaducidad(f)), [true, true, true, false, false, false, false]);
  igual(['', '1', '3650', '0', '3651'].map((d) => !errorDias(d)), [true, true, true, false, false]);
  igual([sumarDias(1e12) === sumarDias(3650), corta('NaN-NaN-NaN'), textoQuedan('NaN-NaN-NaN')], [true, 'fecha desconocida', 'Fecha desconocida']);
});

prueba('máximo 999 unidades y 1000 € por producto, sin tocar lo que ya se pasaba', () => {
  igual([errorUnidades(999), errorPrecio('1000'), errorUnidades(1500, 2000), errorPrecio('1.500,00', 1500)], ['', '', '', '']);
  igual([errorUnidades(1000), errorPrecio('1000,01'), errorPrecio('1e9')].map(Boolean), [true, true, true]);
  const mucho = p({ quantity: 5000, price: 2000 });
  const r = m.mover(mucho, m.gemelo(mucho, 'despensa'), 2000);
  igual([m.exceso([mucho], [m.gastar(mucho, 1)]), m.exceso([mucho], [r.origen, r.destino]), m.exceso([p({ quantity: 990 })], [p({ quantity: 999 })])], ['', '', '']);
  igual([m.exceso([mucho], [m.sumar(mucho, 1)]), m.exceso([p({ quantity: 990 })], [p({ quantity: 1000 })]), m.exceso([], [p({ price: 1000.5 })])].map(Boolean), [true, true, true]);
});

prueba('respuesta de la IA numerada, en cursiva y con cabecera', () => {
  const extra = {};
  const l = leerRespuesta('Aquí tienes la lista:\n*Cantidad* | *Nombre del ticket* | *Precio (€)* | *Unidades que trae*\n1. 2 | LECHE | 0,89 | 1\n2) *1 | PAN DE MOLDE | 1,20 | 1*\n_3 | YOGUR | 0,50_\n4.- 1 | *Arroz* | 1,10\n1.5 | TOMATE | 2,00\n6. TOTAL | 8,68', extra);
  igual([l.map((x) => `${x.qty} ${x.name} ${x.price}`), extra], [['2 LECHE 0.89', '1 PAN DE MOLDE 1.2', '3 YOGUR 0.5', '1 Arroz 1.1', '1 TOMATE 2'], { raras: [], total: 8.68 }]);
});
prueba('lo dudoso de la IA no se pierde ni entra como producto', () => {
  const extra = {};
  const l = leerRespuesta('3. SAL | 0,40\n- Pimienta negra\n2 HUEVOS 1,95\nNombre | Lejía | 2\nDTO | sin leer\nFECHA | ayer\n1 | PAN | 1,2,3', extra);
  igual([l, extra.raras], [[{ qty: 1, name: 'PAN', duda: 'no entiendo el precio «1,2,3»' }], ['3. SAL | 0,40', 'Pimienta negra', '2 HUEVOS 1,95', 'Nombre | Lejía | 2', 'DTO | sin leer', 'FECHA | ayer']]);
});

prueba('QR con caducidad: en la ruta, tras otros datos o con prefijo del lector', () => {
  const bien = { code: '8410000000009', expiry: '2027-01-31' };
  igual(['https://tienda.es/p/01/08410000000009/10/AB/17/270131', ']d2010841000000000917270131', '01084100000000093103001250' + '3005\x1d17270131', '(01)08410000000009(15)270131(3103)001250'].map((t) => leerCodigo(t)), Array(4).fill(bien));
  igual(elMejor(['https://www.marca.es', '8410000000009', '(01)08410000000009(17)270131']), bien);
  const mala = leerCodigo('(01)08410000000009(17)991399');
  igual([mala.code, mala.expiry ?? null, !!mala.aviso], ['8410000000009', null, true]);
});
prueba('lo que no es un código de producto no se guarda', () => {
  igual(['https://www.marca.es/oferta', 'Hola', '12345'].map((t) => leerCodigo(t).error), Array(3).fill('Este QR no trae datos del producto. Prueba con el código de barras'));
  igual([leerCodigo('8410000000001').code, leerCodigo('(01)08410000000001').code, leerCodigo('hola', { aMano: true }).code].map((x) => x ?? null), [null, null, null]);
  igual([leerCodigo('12345', { aMano: true }), leerCodigo('04252614'), leerCodigo('EAN-8410000000009')], [{ code: '12345' }, { code: '04252614' }, { code: '8410000000009' }]);
});
prueba('un código guardado con «EAN-» pierde el prefijo y los demás no cambian', () => igual(
  p({ codes: [{ code: 'EAN-8410000000009', qty: 2 }, { code: 'EAN-123', qty: 1 }, { code: 'https://x.es', qty: 1 }] }).codes,
  [{ code: '8410000000009', qty: 2 }, { code: 'EAN-123', qty: 1 }, { code: 'https://x.es', qty: 1 }]));

prueba('juntar: si nadie más ha cambiado nada, sale lo nuevo tal cual', () => {
  const base = p({ quantity: 2, lots: [lote(2, 5)] });
  const nuevo = m.sumar(base, 1);
  igual(juntar(base, nuevo, { ...base, lots: [{ ...lote(2, 5), approx: false }], price: undefined }) === nuevo, true);
  igual([dicenLoMismo({ a: 1, b: undefined }, { a: 1 }), dicenLoMismo({ a: 1 }, { a: 2 })], [true, false]);
});
prueba('juntar: dos cambios a la vez se conservan los dos', () => {
  const abierto = { openedAt: hoy(), expiry: sumarDias(3) };
  const base = p({ quantity: 5, lots: [{ ...lote(2, 5), approx: true }, lote(2, 5)], opened: [abierto], codes: [{ code: 'a', qty: 1 }], aliases: ['x'], price: 2, packs: { x: 1 } });
  const nuevo = { ...base, name: 'Leche entera', quantity: 6, lots: [{ ...lote(3, 5), approx: true }, lote(2, 5)], opened: [abierto, abierto], codes: [{ code: 'a', qty: 6 }], aliases: [], price: 12, priceUnits: 6, packs: { x: 6 } };
  const actual = { ...base, quantity: 4, lots: [{ ...lote(2, 5), approx: true }, lote(1, 5)], codes: [...base.codes, { code: 'b', qty: 1 }], aliases: ['x', 'y'], price: 3, packs: { x: 1, y: 2 }, min: 4 };
  const r = juntar(base, nuevo, actual);
  igual([r.name, r.min, r.quantity, r.lots.map((l) => [l.qty, !!l.approx]), r.opened.length, r.codes, r.aliases, r.price, r.priceUnits, r.packs],
    ['Leche entera', 4, 5, [[3, true], [1, false]], 2, [{ code: 'a', qty: 6 }, { code: 'b', qty: 1 }], ['y'], 12, 6, { x: 6, y: 2 }]);
  igual(juntar(p({ quantity: 3 }), p({ quantity: 0 }), p({ quantity: 1 })).quantity, 0);
});
prueba('juntar: las líneas repetidas de una compra se cuentan', () => {
  const [pan, sal, col] = ['Pan', 'Sal', 'Col'].map((name) => ({ name, qty: 1, price: 1 }));
  const junta = (b, n, a) => juntar({ lines: b }, { lines: n }, { lines: a }).lines.map((l) => `${l.name} ${l.price}`);
  igual(junta([pan, pan], [pan], [pan, pan, sal]), ['Pan 1', 'Sal 1']);
  igual(junta([pan], [{ ...pan, price: 2 }, col], [{ ...pan, price: 3 }, sal]), ['Sal 1', 'Pan 2', 'Col 1']);
});
prueba('juntar: borrar gana a editar, salvo que hayan entrado más unidades', () => {
  const base = p({ quantity: 1 });
  igual([juntar(base, { ...base, name: 'Otra' }, null) === undefined, juntar(base, null, p({ quantity: 4 }))], [true, null]);
  igual([4, 1].map((quantity) => juntar(base, null, p({ quantity, min: 3 }), { siVacio: true })?.quantity ?? null), [3, null]);
});
prueba('deshacer respeta lo que ha cambiado después', () => {
  const antes = p({ quantity: 1, price: 1 });
  const guardado = { ...antes, quantity: 3, price: 5, priceUnits: 2 };
  const r = juntar(guardado, antes, { ...guardado, quantity: 2, name: 'Otra', priceUnits: 3 }, { deshacer: true });
  igual([r.quantity, r.name, r.price, r.priceUnits], [0, 'Otra', 5, 3]);
  igual([juntar(guardado, null, antes, { deshacer: true }), juntar(guardado, antes, null, { deshacer: true })].map((x) => x === undefined), [true, true]);
});

let mal = 0;
const lista = document.querySelector('#lista');
// ---------- La casa compartida ----------
const gasto = (de, a, id = 'x') => apuntar([{ almacen: 'productos', id, actual: p({ id, quantity: de }), valor: p({ id, quantity: a }) }]);
const enServidor = (q, mas = {}) => p({ quantity: q, ...mas });
prueba('casa: un cambio se aplica una vez, aunque se repita', () => {
  const g = gasto(5, 4);
  const [uno] = resolver(g, () => enServidor(3)).escribir;
  igual([uno.valor.quantity, uno.valor.hechos], [2, [g.marca]]);
  igual(resolver(g, () => uno.valor).escribir, []);
});
prueba('casa: lo mío pendiente se suma a lo que llega, y no dos veces', () => {
  const [g, h] = [gasto(5, 4), gasto(4, 3)];
  igual(conPendientes('productos', 'x', enServidor(9), [g, h]).quantity, 7);
  igual(conPendientes('productos', 'x', enServidor(8, { hechos: [g.marca] }), [g, h]).quantity, 7);
  igual(conPendientes('productos', 'x', enServidor(7, { hechos: [h.marca] }), [g, h]).quantity, 7);
});
prueba('casa: si el producto se ha borrado, se guarda el resto y se dice', () => {
  const dos = { ...gasto(5, 4), cambios: [...gasto(5, 4).cambios, ...gasto(2, 1, 'y').cambios] };
  const r = resolver(dos, (_, id) => (id === 'y' ? p({ id, quantity: 2 }) : null));
  igual([r.escribir.map((c) => [c.id, c.valor.quantity]), r.perdidos.map((c) => c.name)], [[['y', 1]], ['Leche']]);
});
prueba('casa: gastar y mover las mismas unidades se avisa en los dos órdenes, y dos gastos no', () => {
  const en = (id, quantity, mas = {}) => p({ id, quantity, location: id === 'x' ? 'nevera' : 'congelador', ...mas });
  const mueve = apuntar([
    { almacen: 'productos', id: 'x', actual: en('x', 5), valor: null, siVacio: true },
    { almacen: 'productos', id: 'y', actual: null, valor: en('y', 5) },
  ]);
  const enviar = (g, docs) => {
    const r = resolver(g, (_, id) => docs.get(id) ?? null);
    const queda = new Map(docs);
    for (const { id, valor } of r.escribir) { if (valor) queda.set(id, valor); else queda.delete(id); }
    return { r, queda, dice: r.sobran && discrepancia(g, r.sobran, queda) };
  };
  const antes = new Map([['x', en('x', 5)]]);
  const g = gasto(5, 3);
  const despues = enviar(mueve, enviar(g, antes).queda);
  igual([despues.dice.hay, despues.dice.quedan, despues.dice.n, despues.dice.muevoYo], [5, 3, 2, true]);
  igual(enviar(mueve, despues.queda).r.sobran, despues.r.sobran); // si se perdió la respuesta, al repetirlo se sabe igual
  const movido = enviar(mueve, antes).queda;
  const alReves = enviar(g, movido).dice;
  igual([alReves.hay, alReves.quedan, alReves.n, alReves.muevoYo], [5, 3, 2, false]);
  igual(enviar({ ...g, vistos: [mueve.marca] }, movido).dice, null); // ya sabía que se habían movido
  igual(enviar(gasto(1, 0), enviar(gasto(1, 0), new Map([['x', en('x', 1)]])).queda).dice, null);
});
prueba('casa: la foto va aparte, con su huella en el producto', () => {
  const foto = 'data:image/png;base64,AAAA';
  const g = apuntar([{ almacen: 'productos', id: 'x', actual: p(), valor: p({ image: foto }) }]);
  const { valor } = g.cambios[0];
  igual([valor.image, g.fotos[valor.foto]], [undefined, foto]);
});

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
