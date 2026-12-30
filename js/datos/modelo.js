// Reglas de la app: qué es un producto, cuándo queda poco, qué caduca...
//
// Aquí no se toca ni la pantalla ni la base de datos. Las funciones reciben un
// producto y devuelven OTRO producto cambiado: nunca modifican el original.
// Gracias a eso, "Deshacer" es fiable y todo esto se puede probar por separado.
//
// Los campos conservan los nombres (en inglés) de la app Nevera para que sus
// copias de seguridad se puedan importar tal cual. Están explicados en CLAUDE.md.

import { hoy, sumarDias, diasHasta } from '../util/fechas.js';
import { comparable, euros, MAX_PRECIO, MAX_UNIDADES, simple } from '../util/texto.js';
import { diasQueDura } from './caducidades.js';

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

/** ¿Es un código de barras (EAN, UPC o GTIN) con su dígito de control correcto? */
export const codigoValido = (c) => /^(\d{8}|\d{12,14})$/.test(c) &&
  [...c.padStart(14, '0')].reduce((t, n, i) => t + Number(n) * (i % 2 ? 1 : 3), 0) % 10 === 0;

/** Algunos códigos se guardaron como 'EAN-8402001025433': se queda el número, una sola vez. */
function sinPrefijo(codes) {
  if (!codes?.some((c) => /^EAN-/i.test(c.code) && codigoValido(c.code.slice(4)))) return codes;
  const limpios = codes.map((c) => (/^EAN-/i.test(c.code) && codigoValido(c.code.slice(4)) ? { ...c, code: c.code.slice(4) } : c));
  return limpios.filter((c, i) => limpios.findIndex((x) => x.code === c.code) === i);
}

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
  p.codes = sinPrefijo(p.codes);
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
// Un "lote" es { qty, expiry, approx?, rel? }: cuántas unidades cerradas caducan ese día.
// approx: la fecha es orientativa. rel: su fiabilidad, si no es la de la tabla.
// Las unidades sin fecha no tienen lote.

const porFecha = (a, b) => a.expiry.localeCompare(b.expiry);
export const totalLotes = (lotes) => lotes.reduce((t, l) => t + l.qty, 0);

export function sumarLote(lotes, nuevo) {
  if (nuevo.qty <= 0) return lotes;
  const igual = lotes.find((l) => l.expiry === nuevo.expiry && !!l.approx === !!nuevo.approx && l.rel === nuevo.rel);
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

/** Por qué no se pueden guardar esos productos ('' si se puede). Lo que ya se pasaba de antes no estorba. */
export function exceso(antes, ahora) {
  const suma = (lista) => lista.reduce((t, p) => t + p.quantity, 0);
  const muchas = suma(ahora) > suma(antes) &&
    ahora.find((p) => p.quantity > Math.max(MAX_UNIDADES, antes.find((x) => x.id === p.id)?.quantity ?? 0));
  if (muchas) return `«${muchas.name}» pasaría a tener ${muchas.quantity} unidades y el máximo es ${MAX_UNIDADES}.`;
  const caro = ahora.find((p) => p.price > Math.max(MAX_PRECIO, ...antes.map((x) => x.price ?? 0)));
  return caro ? `«${caro.name}» costaría ${euros(caro.price)} y el máximo es ${euros(MAX_PRECIO)}.` : '';
}

// ---------- Movimientos ----------

/** Entra género: n unidades, con su fecha si se sabe o, si no, la orientativa desde el día de la compra. */
export function sumar(p, n, caducidad, desde = hoy()) {
  const lots = sinCaducidad(p.location) ? p.lots
    : sumarLote(p.lots, caducidad ? { qty: n, expiry: caducidad } : { qty: n, expiry: sumarDias(diasQueDura(p), desde), approx: true });
  return producto({ ...p, lots, quantity: p.quantity + n, skipList: false, level: undefined });
}

/** Lo comprado a peso entra como 1; al contar las piezas siguen siendo la misma compra, con su fecha. */
export function contarPiezas(p, n) {
  const lote = p.varies && primerLote(p);
  return lote ? producto({ ...p, quantity: p.quantity + n, lots: sumarLote(p.lots, { ...lote, qty: n }) }) : sumar(p, n);
}

/** El envase confirma la fecha de n unidades que ya habían entrado con una orientativa. */
export function confirmarFecha(p, n, expiry) {
  if (sinCaducidad(p.location)) return p;
  const { quedan } = separarLotes(p.lots.filter((l) => l.approx), n);
  return producto({ ...p, lots: sumarLote([...p.lots.filter((l) => !l.approx), ...quedan], { qty: n, expiry }) });
}

/** Se compra: entra en casa y sale de la lista. precio es lo pagado por las n unidades. */
export const comprar = (p, n, precio, { caducidad, desde } = {}) => ({
  ...sumar(p, n, caducidad, desde),
  ...fueraDeLista,
  ...(precio === undefined ? {} : { price: centimos(precio), priceUnits: n }),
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
  const { name, image, codes, price, min, ideal, essential, priceUnits, typicalDays, typicalFor = typicalDays && p.location, buySite, openDays, bulk, category, section, aliases, packs, varies } = p;
  return producto({
    id: nuevoId(), location: sitio, quantity: 0,
    name, image, codes, price, min, ideal, essential, priceUnits, typicalDays, typicalFor, buySite, openDays, bulk, category, section, aliases, packs, varies,
  });
}

/** n unidades llegan a p desde un sitio sin fechas. Lo descongelado no recupera la suya: hay que gastarlo ya. */
const DIAS_DESCONGELADO = 1;
const ponerFecha = (p, n, desde) => producto({ ...p, lots: sumarLote(p.lots, desde === 'congelador'
  ? { qty: n, expiry: sumarDias(DIAS_DESCONGELADO), approx: true, rel: 'baja' }
  : { qty: n, expiry: sumarDias(diasQueDura(p)), approx: true }) });

/** Todo el producto pasa a otro sitio (al ubicarlo, al editarlo o al comprarlo para otro sitio). */
export function cambiarSitio(p, sitio) {
  if (sitio === p.location) return p;
  const q = { ...p, location: sitio, typicalFor: p.typicalFor ?? (p.typicalDays && p.location) };
  if (sinCaducidad(sitio)) return producto(q);
  if (sinCaducidad(p.location)) return ponerFecha(q, cerradas(p) - totalLotes(p.lots), p.location);
  // Sin ubicar, el plazo era el de un sitio provisional: se cambia por el del bueno.
  const dif = p.unplaced ? diasQueDura(q) - diasQueDura(p) : 0;
  return producto({ ...q, lots: p.lots.map((l) => (l.approx ? { ...l, expiry: sumarDias(dif, l.expiry) } : l)) });
}

/** Mueve n unidades cerradas. origen es null cuando ya no hace falta conservarlo. */
export function mover(origen, destino, n) {
  const { fuera, quedan } = separarLotes(origen.lots, n);
  const o = producto({ ...origen, quantity: origen.quantity - n, lots: quedan });
  let d = producto({
    ...destino,
    quantity: destino.quantity + n,
    lots: fuera.reduce(sumarLote, destino.lots),
    skipList: false,
  });
  if (sinCaducidad(origen.location) && !sinCaducidad(d.location)) d = ponerFecha(d, n, origen.location);
  // Si el origen se queda vacío desaparece, así que el destino hereda lo suyo.
  const vacio = o.quantity === 0;
  if (vacio) {
    d.essential ||= origen.essential;
    d.codes = [...d.codes, ...origen.codes.filter((c) => !tieneCodigo(d, c.code))];
    d.aliases = [...new Set([...d.aliases, ...origen.aliases])];
    d.packs = { ...origen.packs, ...d.packs };
    d.varies ??= origen.varies;
    d.buySite ??= origen.buySite;
    if (!d.typicalDays && origen.typicalDays) Object.assign(d, { typicalDays: origen.typicalDays, typicalFor: origen.typicalFor ?? origen.location });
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

/**
 * Lo que cambia en casa al guardar un ticket ya revisado. Dos líneas pueden ser del mismo producto.
 * misma: la compra ya apuntada que este ticket completa; lo que entró con ella no se suma otra vez.
 * mismoEn(p, sitio): el mismo producto en otro sitio, si lo hay.
 * bolsas: lo pagado por ellas; va a Gastos sin entrar en casa.
 * Devuelve { cambiados: Map de id a producto, compra: líneas para Gastos }.
 */
export function entradaDeTicket(productos, lineas, { dia = hoy(), misma, mismoEn = () => undefined, bolsas = 0 } = {}) {
  const cambiados = new Map();
  const compra = [];
  const creados = new Map(); // nombre y sitio -> id, por si un producto nuevo sale en dos líneas
  const pagado = new Map(); // id -> { total, unidades }
  const yaEnCasa = unidadesCompradas(misma);
  for (const l of lineas) {
    const name = l.name.trim();
    if (l.discount) {
      compra.push({ name, qty: 1, price: l.price, discount: true });
      continue;
    }
    const clave = comparable(name);
    const enCasa = l.enCasa.trim() || name;
    const unidades = l.qty * l.trae;
    const nuevo = `${comparable(enCasa)}|${l.sitio}`;
    const id = l.destino === 'nuevo' ? creados.get(nuevo) : l.destino;
    const antes = cambiados.get(id) ?? productos.find((x) => x.id === id);
    let p = antes ?? producto({ id: nuevoId(), name: enCasa, location: l.sitio, pending: true, quantity: 0, min: unidades > 1 ? 1 : 0 });
    if (!antes) creados.set(nuevo, p.id);
    if (antes && antes.location !== l.sitio) {
      // Va a otro sitio. Lo que quede en el anterior se queda allí; si no quedaba nada, se cambia entero.
      const alli = mismoEn(antes, l.sitio);
      const otro = alli ? cambiados.get(alli.id) ?? alli : [...cambiados.values()].find((x) => x.location === l.sitio && esElMismo(x, antes));
      const seQueda = otro || (antes.quantity > 0 && !antes.unplaced);
      if (seQueda) cambiados.set(antes.id, { ...antes, ...fueraDeLista });
      p = otro ?? (seQueda ? gemelo(antes, l.sitio) : cambiarSitio(antes, l.sitio));
    }
    if (l.dias !== undefined) p = { ...p, typicalDays: l.dias ?? undefined, typicalFor: l.dias ? l.sitio : undefined };
    p = { ...p, name: enCasa, buySite: l.sitio, unplaced: false };
    const ya = Math.min(unidades, yaEnCasa.get(p.id) ?? 0);
    if (ya) yaEnCasa.set(p.id, yaEnCasa.get(p.id) - ya);
    p = comprar(p, unidades - ya, undefined, { caducidad: l.caduca, desde: dia });
    if (ya && l.caduca) p = confirmarFecha(p, ya, l.caduca);
    if (![p.name, ...p.aliases].some((a) => comparable(a) === clave)) p = { ...p, aliases: [...p.aliases, name] };
    p = l.varia ? { ...p, varies: true } : l.peso ? p : { ...recordarPack(p, clave, l.trae), varies: l.granel ? p.varies : undefined };
    if (l.price !== undefined) {
      const suma = pagado.get(p.id) ?? { total: 0, unidades: 0 };
      pagado.set(p.id, { total: suma.total + importeLinea(l), unidades: suma.unidades + unidades });
    }
    cambiados.set(p.id, p);
    compra.push({ name, qty: l.qty, price: l.price, ...(l.trae > 1 && { units: l.trae }), productId: p.id });
    // El mismo producto en otros sitios aprende el nombre y dónde se guarda la compra.
    if (antes) for (const x of productos) {
      if (x.id === p.id || !esElMismo(x, antes)) continue;
      cambiados.set(x.id, { ...(cambiados.get(x.id) ?? x), name: enCasa, buySite: l.sitio, onList: false, ticked: false, listQty: 0 });
    }
  }
  if (bolsas) compra.push({ name: 'Bolsa', qty: 1, price: centimos(bolsas) });
  for (const [id, { total, unidades }] of pagado) cambiados.set(id, { ...cambiados.get(id), price: centimos(total), priceUnits: unidades });
  // Se apuntaron más de las que dice el ticket: sobran en casa.
  for (const [id, n] of yaEnCasa) if (n > 0 && cambiados.has(id)) cambiados.set(id, gastar(cambiados.get(id), n));
  return { cambiados, compra };
}

/** El ticket completa una compra ya apuntada: manda él, y se conserva lo que no trae. */
export function unirCompra(vieja, nueva) {
  const ids = new Set(nueva.lines.map((l) => l.productId));
  const conDescuento = nueva.lines.some((l) => l.discount);
  const sueltas = new Set(nueva.lines.filter((l) => !l.productId).map((l) => comparable(l.name))); // la bolsa
  const resto = vieja.lines.filter((l) => (l.discount ? !conDescuento : l.productId ? !ids.has(l.productId) : !sueltas.has(comparable(l.name))));
  const otroReparto = nueva.split || nueva.mine !== undefined;
  return { ...vieja, ...(otroReparto && { split: undefined, mine: undefined }), ...nueva, lines: [...nueva.lines, ...resto] };
}

// En el producto, price es lo que se pagó en total la última vez y priceUnits, por cuántas unidades
// (sin él, 1). Cambiar las unidades de casa no toca ninguno de los dos.
export const precioUd = (p) => precioUnidad(p.price, p.priceUnits);

/** Lo que costaría comprar n. A peso no se multiplica: lo pagado era por todas las piezas. */
export const importeEstimado = (p, n) => (p.varies ? p.price ?? 0 : ((p.price ?? 0) / (p.priceUnits ?? 1)) * n);

/** Valor de cada unidad de casa: si luego se han contado más piezas, lo pagado se reparte entre todas. */
export const valorUnidad = (p) => precioUnidad(p.price, Math.max(p.priceUnits ?? 1, p.quantity));

const centimos = (n) => Math.round(n * 100) / 100;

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
  const price = ahora.price === undefined ? undefined : centimos(importeLinea(ahora));
  const priceUnits = ahora.qty * (ahora.units ?? 1);
  const igual = price === centimos(importeLinea(antes)) && priceUnits === antes.qty * (antes.units ?? 1);
  const q = p.varies || (antes.units ?? 1) === (ahora.units ?? 1) ? { ...p } : recordarPack(p, clave, ahora.units ?? 1);
  if (price !== undefined && !igual && (p.price === undefined || Math.abs(precioUd(p) - viejo) < 0.005)) Object.assign(q, { price, priceUnits });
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
    priceUnits: (p.priceUnits ?? 1) * trae,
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
