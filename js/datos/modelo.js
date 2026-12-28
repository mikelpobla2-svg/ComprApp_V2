// Reglas de la app: qué es un producto, cuándo queda poco, qué caduca...
//
// Aquí no se toca ni la pantalla ni la base de datos. Las funciones reciben un
// producto y devuelven OTRO producto cambiado: nunca modifican el original.
// Gracias a eso, "Deshacer" es fiable y todo esto se puede probar por separado.
//
// Los campos conservan los nombres (en inglés) de la app Nevera para que sus
// copias de seguridad se puedan importar tal cual. Están explicados en CLAUDE.md.

import { hoy, sumarDias, diasHasta } from '../util/fechas.js';
import { comparable, simple } from '../util/texto.js';

export const SITIOS = {
  nevera: { nombre: 'Nevera', icono: '🧊' },
  congelador: { nombre: 'Congelador', icono: '❄️' },
  despensa: { nombre: 'Despensa', icono: '🥫' },
  hogar: { nombre: 'Hogar', icono: '🧴' },
};
export const ORDEN_SITIOS = Object.keys(SITIOS);

/** "Caduca pronto" = en estos días o menos. */
export const DIAS_PRONTO = 3;
export const DIAS_SEMANA = 7;

/** En el congelador y en Hogar no se controla la caducidad. */
export const sinCaducidad = (sitio) => sitio === 'congelador' || sitio === 'hogar';

export const nuevoId = () => crypto.randomUUID();

const entero = (n, porDefecto = 0) => (Number.isFinite(Number(n)) ? Math.max(0, Math.floor(Number(n))) : porDefecto);

/** Completa los campos que falten y corrige los imposibles. */
export function producto(datos) {
  const { barcode, householdId, ...resto } = datos;
  const p = {
    location: 'despensa',
    min: 1,
    essential: false,
    onList: false,
    ticked: false,
    skipList: false,
    lots: [],
    opened: [],
    aliases: [],
    codes: barcode ? [{ code: barcode, qty: 1 }] : [],
    ...resto,
  };
  if (!SITIOS[p.location]) p.location = 'despensa';
  p.quantity = entero(p.quantity);
  p.min = entero(p.min);
  p.listQty = entero(p.listQty);
  if (sinCaducidad(p.location)) {
    p.lots = [];
    p.opened = [];
  }
  if (p.opened.length > p.quantity) p.opened = ultimosAbiertos(p.opened, p.quantity);
  p.lots = recortarLotes(p.lots, p.quantity - p.opened.length);
  return p;
}

// ---------- Caducidades ----------
// Un "lote" es { qty, expiry, approx? }: cuántas unidades cerradas caducan ese día.
// Las unidades sin fecha no tienen lote.

const porFecha = (a, b) => a.expiry.localeCompare(b.expiry);
export const totalLotes = (lotes) => lotes.reduce((t, l) => t + l.qty, 0);

export function sumarLote(lotes, nuevo) {
  if (nuevo.qty <= 0) return lotes;
  const igual = lotes.find((l) => l.expiry === nuevo.expiry && !!l.approx === !!nuevo.approx);
  return igual
    ? lotes.map((l) => (l === igual ? { ...l, qty: l.qty + nuevo.qty } : l))
    : [...lotes, { ...nuevo }];
}

/** Separa n unidades empezando por las que antes caducan. */
export function separarLotes(lotes, n) {
  const fuera = [];
  const quedan = [];
  let falta = n;
  for (const lote of [...lotes].sort(porFecha)) {
    const saca = Math.min(Math.max(falta, 0), lote.qty);
    if (saca > 0) fuera.push({ ...lote, qty: saca });
    if (lote.qty > saca) quedan.push({ ...lote, qty: lote.qty - saca });
    falta -= saca;
  }
  return { fuera, quedan };
}

const recortarLotes = (lotes, maximo) =>
  separarLotes(lotes, Math.max(0, totalLotes(lotes) - Math.max(0, maximo))).quedan;

const ultimosAbiertos = (abiertos, cuantos) =>
  [...abiertos].sort(porFecha).slice(Math.max(0, abiertos.length - cuantos));

export const cerradas = (p) => Math.max(0, p.quantity - p.opened.length);
export const primerLote = (p) => [...p.lots].sort(porFecha)[0];

/** Lo primero que caduca, abierto o cerrado. */
export const primeraCaducidad = (p) =>
  [...p.lots, ...p.opened.map((a) => ({ qty: 1, expiry: a.expiry, opened: true }))].sort(porFecha)[0];

export const urgencia = (fecha) => {
  if (!fecha) return '';
  const d = diasHasta(fecha);
  return d <= DIAS_PRONTO ? 'rojo' : d <= DIAS_SEMANA ? 'ambar' : '';
};

// ---------- Nivel (lleno / mitad / casi vacío) ----------

export const NIVELES = ['lleno', 'mitad', 'casi'];
export const textoNivel = (nivel = 'lleno', granel = false) =>
  (granel
    ? { lleno: 'Hay', mitad: 'Queda la mitad', casi: 'Se acaba' }
    : { lleno: 'Lleno', mitad: 'Mitad', casi: 'Casi vacío' })[nivel];

/** Hogar y los productos a granel llevan nivel aunque no estén "abiertos". */
export const llevaNivel = (p) => p.location === 'hogar' || !!p.bulk;

// ---------- Stock y lista de la compra ----------

/** Unidades con las que se puede contar: lo que está casi vacío no cuenta. */
export function utiles(p) {
  const casiVacios = p.opened.filter((a) => a.level === 'casi').length;
  const envaseCasi = llevaNivel(p) && p.level === 'casi' && p.quantity > 0 ? 1 : 0;
  return Math.max(0, p.quantity - casiVacios - envaseCasi);
}

export const faltaStock = (p) => utiles(p) <= p.min;
export const pocoStock = (p) => !p.freeText && p.quantity > 0 && faltaStock(p);

export const enLista = (p) => p.onList || (p.essential && !p.freeText && !p.skipList && faltaStock(p));

/**
 * Cuánto conviene comprar: lo que falta para llegar a lo que quieres tener.
 * Sin ese dato, lo justo para dejar de estar "bajo mínimos" si es esencial, o 1.
 */
export function cantidadSugerida(p) {
  if (p.freeText) return 1;
  const meta = p.ideal ?? (p.essential ? p.min + 1 : 0);
  return Math.max(1, meta - utiles(p));
}

/** listQty = 0 significa "automática"; si la cambias a mano, manda la tuya. */
export const cantidadLista = (p) => p.listQty || cantidadSugerida(p);

const fueraDeLista = { onList: false, ticked: false, listQty: 0 };

export const ponerEnLista = (p) => ({ ...p, onList: true, ticked: false, listQty: 0, skipList: false });
export const quitarDeLista = (p) => ({ ...p, ...fueraDeLista, skipList: true });

/** Los productos apuntados como texto libre se borran al salir de la lista. */
export const opQuitarDeLista = (p) => (p.freeText ? null : quitarDeLista(p));

// ---------- Movimientos ----------

/** Entra género: n unidades, con fecha si se sabe (o estimada con los días típicos). */
export function sumar(p, n, caducidad) {
  let lots = p.lots;
  if (!sinCaducidad(p.location)) {
    if (caducidad) lots = sumarLote(lots, { qty: n, expiry: caducidad });
    else if (p.typicalDays) lots = sumarLote(lots, { qty: n, expiry: sumarDias(p.typicalDays), approx: true });
  }
  return producto({ ...p, lots, quantity: p.quantity + n, skipList: false, level: undefined });
}

/** Se compra: entra en casa y sale de la lista. */
export const comprar = (p, n, precio) => ({
  ...sumar(p, n),
  ...fueraDeLista,
  ...(precio === undefined ? {} : { price: precio }),
});

/** Se gastan n unidades. Con abiertasPrimero, antes las que ya estaban abiertas. */
export function gastar(p, n = 1, { abiertasPrimero = false } = {}) {
  const total = Math.min(n, p.quantity);
  const abiertas = abiertasPrimero
    ? Math.min(total, p.opened.length)
    : Math.max(0, total - cerradas(p));
  const quantity = p.quantity - total;
  return producto({
    ...p,
    quantity,
    opened: ultimosAbiertos(p.opened, p.opened.length - abiertas),
    lots: separarLotes(p.lots, total - abiertas).quedan,
    level: quantity ? p.level : undefined,
  });
}

/** Abre una unidad: dura los días indicados, o menos si ya caducaba antes. */
export function abrir(p, dias) {
  if (!cerradas(p)) return p;
  const lote = primerLote(p);
  const limite = sumarDias(dias);
  const expiry = lote && lote.expiry < limite ? lote.expiry : limite;
  return producto({
    ...p,
    openDays: dias,
    lots: separarLotes(p.lots, lote ? 1 : 0).quedan,
    // lot: la fecha que tenía cerrada, por si se abrió sin querer.
    opened: [...p.opened, { openedAt: hoy(), expiry, ...(lote && { lot: { expiry: lote.expiry, approx: lote.approx } }) }],
  });
}

/** Se había abierto sin querer: vuelve a contar como cerrada, con su fecha de antes. */
export function cerrarAbierto(p, unidad) {
  const i = posicionAbierto(p, unidad);
  if (i < 0) return p;
  const { lot } = p.opened[i];
  return producto({ ...p, opened: p.opened.filter((_, j) => j !== i), lots: lot ? sumarLote(p.lots, { ...lot, qty: 1 }) : p.lots });
}

const posicionAbierto = (p, unidad) =>
  p.opened.findIndex((a) => a === unidad || (a.openedAt === unidad.openedAt && a.expiry === unidad.expiry && a.level === unidad.level));

/** Quita una unidad abierta concreta (gastada o tirada). */
export function terminarAbierto(p, unidad) {
  const i = posicionAbierto(p, unidad);
  if (i < 0) return p;
  return producto({ ...p, quantity: p.quantity - 1, opened: p.opened.filter((_, j) => j !== i) });
}

export function nivelAbierto(p, unidad, level) {
  const i = posicionAbierto(p, unidad);
  return { ...p, opened: p.opened.map((a, j) => (j === i ? { ...a, level } : a)) };
}

export const tieneCodigo = (p, codigo) => p.codes.some((c) => c.code === codigo);

/** ¿Son el mismo producto aunque estén en sitios distintos? */
export const esElMismo = (a, b) =>
  comparable(a.name) === comparable(b.name) || a.codes.some((c) => tieneCodigo(b, c.code));

/** Copia de un producto para tenerlo también en otro sitio, sin unidades. */
export function gemelo(p, sitio) {
  const { name, image, codes, price, min, ideal, essential, typicalDays, openDays, bulk, category, section, aliases, packs, varies } = p;
  return producto({
    id: nuevoId(), location: sitio, quantity: 0,
    name, image, codes, price, min, ideal, essential, typicalDays, openDays, bulk, category, section, aliases, packs, varies,
  });
}

/** Mueve n unidades cerradas. origen es null cuando ya no hace falta conservarlo. */
export function mover(origen, destino, n) {
  const { fuera, quedan } = separarLotes(origen.lots, n);
  const o = producto({ ...origen, quantity: origen.quantity - n, lots: quedan });
  const d = producto({
    ...destino,
    quantity: destino.quantity + n,
    lots: fuera.reduce(sumarLote, destino.lots),
    skipList: false,
  });
  // Si el origen se queda vacío desaparece, así que el destino hereda lo suyo.
  const vacio = o.quantity === 0;
  if (vacio) {
    d.essential ||= origen.essential;
    d.codes = [...d.codes, ...origen.codes.filter((c) => !tieneCodigo(d, c.code))];
    d.aliases = [...new Set([...d.aliases, ...origen.aliases])];
    d.packs = { ...origen.packs, ...d.packs };
    d.varies ??= origen.varies;
    if (origen.onList) Object.assign(d, { onList: true, listQty: origen.listQty, ticked: origen.ticked });
  }
  return { origen: vacio ? null : o, destino: d };
}

/** Pasa a la nevera una unidad abierta de la despensa. */
export function moverAbierto(origen, unidad, destino) {
  const d = producto({ ...destino, quantity: destino.quantity + 1, opened: [...destino.opened, { ...unidad }] });
  return { origen: terminarAbierto(origen, unidad), destino: d };
}

// ---------- Compras y gastos ----------
// Una compra es { id, date, source, lines: [{ name, qty, price, units?, productId }], name?, split?, mine? }
// Un descuento es una línea con discount: true y price negativo.
// En un pack, qty y price son los del ticket (1 pack a 6 €) y units, las unidades que trae.

export const importeLinea = (l) => (l.price ?? 0) * l.qty;
export const totalCompra = (c) => c.lines.reduce((t, l) => t + importeLinea(l), 0);

/** Lo que cuenta en tus gastos: todo, una parte entre varios o lo que pagaste tú. */
export function miParte(c) {
  if (c.mine !== undefined) return c.mine;
  return c.split > 1 ? totalCompra(c) / c.split : totalCompra(c);
}

/** Compra del mismo día que comparte al menos la mitad de los productos: puede ser la misma. */
export const compraParecida = (compras, dia, ids) => compras.find((c) => {
  const suyos = new Set(c.lines.map((l) => l.productId).filter(Boolean));
  const comunes = [...suyos].filter((id) => ids.has(id)).length;
  return c.date === dia && comunes > 0 && comunes * 2 >= Math.min(suyos.size, ids.size);
});

/** Unidades que entraron en casa con una compra: Map de id de producto a cuántas. */
export function unidadesCompradas(c) {
  const total = new Map();
  for (const l of c?.lines ?? []) if (l.productId) total.set(l.productId, (total.get(l.productId) ?? 0) + l.qty * (l.units ?? 1));
  return total;
}

/** El ticket completa una compra ya apuntada: manda él, y se conserva lo que no trae. */
export function unirCompra(vieja, nueva) {
  const ids = new Set(nueva.lines.map((l) => l.productId));
  const conDescuento = nueva.lines.some((l) => l.discount);
  const resto = vieja.lines.filter((l) => (l.discount ? !conDescuento : !l.productId || !ids.has(l.productId)));
  const otroReparto = nueva.split || nueva.mine !== undefined;
  return { ...vieja, ...(otroReparto && { split: undefined, mine: undefined }), ...nueva, lines: [...nueva.lines, ...resto] };
}

/** Precio de cada unidad de un pack. Con 4 decimales, para que 9 × 0,6667 siga siendo 6 €. */
export const precioUnidad = (precio, trae = 1) => (precio === undefined ? undefined : Math.round((precio / trae) * 10000) / 10000);

/** ¿Se aleja tanto del precio anterior que parece un pack mal contado o una errata? */
export const precioRaro = (antes, ahora) => antes > 0 && ahora > 0 && (ahora / antes >= 2.5 || ahora / antes <= 0.4);

/**
 * Apunta cuántas unidades trae el producto cuando el ticket lo llama así.
 * Los que cambian cada vez (varies: fruta a peso) no se recuerdan: el ticket lo pregunta.
 */
export const recordarPack = (p, clave, trae) => ({ ...p, packs: { ...p.packs, [clave]: trae } });

/** Se corrige una línea de compra: el producto toma el precio nuevo si tenía el de esa línea. */
export function corregirPrecio(p, antes, ahora, clave) {
  const viejo = precioUnidad(antes.price, antes.units);
  const nuevo = precioUnidad(ahora.price, ahora.units);
  const q = p.varies || (antes.units ?? 1) === (ahora.units ?? 1) ? { ...p } : recordarPack(p, clave, ahora.units ?? 1);
  if (nuevo !== undefined && nuevo !== viejo && (p.price === undefined || Math.abs(p.price - viejo) < 0.005)) q.price = nuevo;
  return q;
}

/**
 * Un pack que entró contado como 1 pasa a contarse por unidades (1 pack de 9 -> 9).
 * Las unidades abiertas ya eran sueltas: no se multiplican.
 */
export function desempaquetar(p, trae) {
  return producto({
    ...p,
    quantity: cerradas(p) * trae + p.opened.length,
    lots: p.lots.map((l) => ({ ...l, qty: l.qty * trae })),
    price: precioUnidad(p.price, trae),
    min: Math.max(1, p.min),
    packs: Object.fromEntries([...Object.keys(p.packs ?? {}), ...p.aliases.map(comparable)].map((clave) => [clave, trae])),
  });
}

/** Precios pagados por unidad de un producto, del más antiguo al más reciente. */
export function historialPrecios(p, compras) {
  const nombres = new Set([p.name, ...p.aliases].map(comparable));
  return compras
    .flatMap((c) =>
      c.lines
        .filter((l) => l.price > 0 && (l.productId === p.id || nombres.has(comparable(l.name))))
        .map((l) => ({ date: c.date, price: precioUnidad(l.price, l.units) })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- Categorías ----------

export const claveCategoria = simple;
export const idCategoria = (sitio, nombre) => `${sitio}:${(nombre ?? '').trim().toLowerCase()}`;

// ---------- Qué caduca ----------

/** Lo que caduca pronto, separado en unidades abiertas y productos cerrados. */
export function caducanPronto(productos, dias = DIAS_PRONTO) {
  const con = productos.filter((p) => !p.freeText && p.quantity > 0);
  const abiertos = con
    .flatMap((p) => p.opened.filter((u) => diasHasta(u.expiry) <= dias).map((u) => ({ p, u })))
    .sort((a, b) => porFecha(a.u, b.u));
  const cerrados = con
    .filter((p) => primerLote(p) && diasHasta(primerLote(p).expiry) <= dias)
    .sort((a, b) => porFecha(primerLote(a), primerLote(b)));
  return { abiertos, cerrados, total: abiertos.length + cerrados.length };
}
