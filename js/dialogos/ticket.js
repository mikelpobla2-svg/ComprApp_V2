// Importar un ticket: cada línea se une a un producto (o crea uno nuevo) y se guarda todo de una vez.

import { h, boton, conAviso, pista } from '../util/dom.js';
import { ventana, avisar, camposBien, elegir, hacer } from '../util/dialogo.js';
import { errorCaducidad, errorDias, hoy, larga, sumarDias } from '../util/fechas.js';
import { comparable, errorUnidades, euros, limpiarNombre, MAX_PRECIO, nombreBonito, parecidos, plural, porNombre } from '../util/texto.js';
import * as m from '../datos/modelo.js';
import { diasQueDura, sitioHabitual, textoLote } from '../datos/caducidades.js';
import { articulos, compras, productos, cambiarProducto, guardar, guardarProducto, ponerAjuste } from '../datos/estado.js';
import { apuntarCompra, mismoEn } from '../acciones.js';
import { unidadesDeTicket } from '../servicios/codigos.js';
import { PEDIR_TICKET } from '../servicios/instrucciones-ia.js';
import { pasoIA } from './con-ia.js';
import { camposReparto } from './reparto.js';
import { camposLinea, filaDescuento, lineaValida, nuevoDescuento } from './linea.js';

const PEGADO = 'ticketPegado'; // la respuesta de la IA, hasta que se guarda la compra
const DIAS_TICKET_VIEJO = 30;

export function abrirTicket() {
  const v = ventana({
    titulo: 'Importar ticket', clase: 'alta', cerrarFuera: false,
    cuerpo: pasoIA({
      instrucciones: PEDIR_TICKET, titulo: 'Ticket de la compra', archivo: 'ticket.jpg',
      con: 'la foto del ticket. Si quieres que apunte las fechas reales, añade también fotos de los envases', recordar: PEGADO,
      ejemplo: '2 | LECHE ENT 1L | 0,89 | 1 | Leche entera\n1 | CERV PK9 | 6,00 | 9 | Cerveza\nTOTAL | 7,78',
      alLeer: (lineas, extra) => { v.cerrar(); revisar(lineas, extra); },
    }),
  });
}

const buscar = (id) => articulos().find((p) => p.id === id);

/** El producto tal como quedaría con lo puesto en la línea: sirve para calcular su fecha. */
function comoQuedaria(l) {
  const p = buscar(l.destino);
  const dias = l.dias ? { typicalDays: l.dias, typicalFor: l.sitio } : l.dias === null ? { typicalDays: undefined }
    : { typicalDays: p?.typicalDays, typicalFor: p?.typicalDays && (p.typicalFor ?? p.location) };
  return { name: l.enCasa, location: l.sitio, ...dias };
}

/** Al elegir producto, la línea toma su nombre, su sitio y cómo se cuenta. */
function segunDestino(l) {
  const p = buscar(l.destino);
  l.granel = !!p?.bulk;
  l.varia = !l.granel && !!(l.peso || p?.varies);
  if (l.peso || l.varia) l.trae = 1; // lo que va a peso entra como 1 y las piezas se cuentan después
  if (!p) return l;
  l.enCasa = p.name;
  if (p.buySite || !p.unplaced) l.sitio = p.buySite ?? p.location;
  return l;
}

/** Busca a qué producto corresponde una línea del ticket. dudas: lo que conviene mirar. */
export function proponer(linea, dia = hoy()) {
  if (linea.discount) return { ...linea, destino: 'descuento', dudas: [] };
  const todos = articulos();
  const clave = comparable(linea.name);
  const enCasa = nombreBonito(limpiarNombre(linea.clean ?? linea.name));
  const conocidos = todos.filter((p) => comparable(p.name) === clave || p.aliases.some((a) => comparable(a) === clave));
  const candidatos = conocidos.length ? conocidos : todos.filter((p) => comparable(p.name) === comparable(enCasa));
  // Si está en varios sitios: donde se guardó la última compra, el de la lista o donde queda algo.
  const deSiempre = candidatos.find((p) => p.buySite === p.location) ?? candidatos.find((p) => p.buySite);
  const elegido = deSiempre ?? candidatos.find(m.enLista) ?? candidatos.find((p) => p.quantity > 0) ?? candidatos[0];
  const sugeridos = candidatos.length ? candidatos : [...new Set([...parecidos(enCasa, todos), ...parecidos(linea.name, todos)])].slice(0, 5);
  // Lo que se corrigió otra vez manda; si no, lo que diga la IA, el nombre o el código de barras.
  const recordado = conocidos.map((p) => p.packs?.[clave]).find(Boolean);
  const delCodigo = conocidos[0]?.codes.length === 1 ? conocidos[0].codes[0].qty : 1;
  const sitio = sitioHabitual(enCasa);
  const l = segunDestino({
    ...linea, enCasa, sugeridos,
    sitio: linea.sitio ?? sitio ?? 'despensa',
    trae: recordado ?? (linea.units > 1 ? linea.units : unidadesDeTicket(linea.name) ?? delCodigo),
    destino: elegido?.id ?? 'nuevo',
  });
  const fechaMala = l.caduca && (l.caduca < dia || errorCaducidad(l.caduca));
  l.dudas = [
    l.duda && `Dudoso: ${l.duda}`,
    fechaMala && 'La fecha leída del envase no parece buena: he puesto la aproximada',
    !elegido && sugeridos.length && 'Se parece a algo que ya tienes. Si es lo mismo, únelo',
    elegido && !conocidos.length && 'Se llama igual que algo que ya tienes: comprueba que es lo mismo',
    elegido && !deSiempre && candidatos.length > 1 && 'Lo tienes en varios sitios: comprueba dónde va',
    !elegido && !linea.sitio && !sitio && 'No sé dónde se guarda: comprueba el sitio',
    (errorUnidades(l.qty * l.trae) || (l.price * l.qty > MAX_PRECIO && `Como mucho, ${MAX_PRECIO} € por producto.`)) && 'La cantidad o el precio son demasiado altos: corrígelos para poder guardar',
    l.price === undefined && 'Falta el precio',
    !l.varia && m.precioRaro(m.precioUd(elegido ?? {}), m.precioUnidad(l.price, l.trae)) && 'El precio cambia mucho respecto a la última vez',
  ].filter(Boolean);
  if (fechaMala) l.caduca = undefined;
  return l;
}

const opcion = (p) => h('option', { value: p.id }, `${p.name} (${m.SITIOS[p.location].nombre.toLowerCase()})`);

function revisar(leidas, extra) {
  const fecha = h('input', { type: 'date', value: extra.fecha && extra.fecha <= hoy() && extra.fecha > '2000' ? extra.fecha : hoy(), min: '2000-01-01', max: hoy(), onchange: () => repintar.forEach((fn) => fn()) });
  const dia = () => fecha.value || hoy();
  const repintar = new Set(); // los textos de fecha dependen del día de la compra
  let lineas = leidas.map((l) => proponer(l, dia())).sort((a, b) => !!b.dudas.length - !!a.dudas.length);
  const filas = h('div', { class: 'pila' });
  const activas = () => lineas.filter((l) => l.destino !== 'ignorar' && (!l.discount || lineaValida(l)));
  const total = () => activas().reduce((t, l) => t + (l.price ?? 0) * l.qty, extra.bolsas ?? 0);
  const reparto = camposReparto(total, {}, () => activas().every((l) => l.price !== undefined));
  const estado = pista();
  const avisos = h('div', { class: 'pila' });
  const aceptar = boton('primario', () => aplicarTicket(), 'Guardar');

  // Lo tachado que no venía en el ticket: quizá no se compró al final.
  const quitarSobras = h('input', { type: 'checkbox', class: 'interruptor' });
  const textoSobras = h('small');
  const zonaSobras = h('label', { class: 'linea-interruptor' }, h('span', {}, 'Quitar de la lista lo tachado que no está en el ticket', textoSobras), quitarSobras);
  const sobras = () => {
    const comprados = activas().map((l) => buscar(l.destino)).filter(Boolean);
    return productos().filter((p) => m.enLista(p) && p.ticked && !comprados.some((c) => m.esElMismo(c, p)));
  };

  function resumen() {
    const suma = total();
    const dif = extra.total === undefined ? 0 : Math.round((suma - extra.total) * 100) / 100;
    avisos.replaceChildren(...[
      extra.total === undefined && 'La respuesta no trae el total del ticket. Puede que esté cortada: comprueba que no falta nada al final.',
      dif !== 0 && `No cuadra: el ticket suma ${euros(extra.total)} y aquí salen ${euros(suma)} (${dif > 0 ? 'sobran' : 'faltan'} ${euros(Math.abs(dif))}). Puede faltar un producto o haber un precio mal leído.`,
      extra.raras.length > 0 && `No he entendido ${plural(extra.raras.length, 'línea')}: ${extra.raras.join(' / ')}`,
      dia() < sumarDias(-DIAS_TICKET_VIEJO) && `La compra es del ${larga(dia()).toLowerCase()} de ${dia().slice(0, 4)}. Si no es así, cambia la fecha abajo.`,
      total() < 0 && 'Los descuentos suman más que la compra: revísalos.',
    ].filter(Boolean).map((t) => h('p', { class: 'aviso-precio' }, `⚠️ ${t}`)));
    const dudosas = activas().filter((l) => l.dudas.length).length;
    estado.textContent = `${plural(activas().length, 'línea')} · ${euros(total())}${dudosas ? ` · ${plural(dudosas, 'dudosa')}, arriba` : ''}`;
    aceptar.disabled = !activas().length;
    const s = sobras();
    zonaSobras.hidden = !s.length;
    textoSobras.textContent = `${s.slice(0, 5).map((p) => p.name).join(', ')}${s.length > 5 ? '…' : ''}`;
    reparto.pintar();
  }

  function fila(l) {
    if (l.discount) return filaDescuento(l, { alCambiar: resumen, alQuitar: () => { lineas = lineas.filter((x) => x !== l); resumen(); } });
    const caja = h('details', { open: l.dudas.length > 0 });
    const titulo = h('strong');
    const detalle = h('small');
    const cabecera = h('summary', {}, h('span', {}, titulo, detalle));
    const fechaReal = conAviso(h('input', { type: 'date', value: l.caduca ?? '', onchange: (e) => { l.caduca = e.target.value || undefined; alCambiar(); } }), errorCaducidad);
    const dias = conAviso(h('input', { type: 'number', min: '1', inputMode: 'numeric', oninput: (e) => { l.dias = Math.floor(Number(e.target.value)) || null; alCambiar(); } }), (x) => errorDias(x));
    const caducidad = h('div', { class: 'dos' }, h('label', {}, 'Suele durar (días)', dias), h('label', {}, 'Fecha del envase', fechaReal));

    /** Pone al día lo que se lee, sin tocar las casillas en las que se escribe. */
    function alCambiar() {
      const p = comoQuedaria(l);
      const sin = m.sinCaducidad(l.sitio);
      const lote = sin ? null : { expiry: l.caduca ?? sumarDias(diasQueDura(p), dia()), approx: !l.caduca };
      const { icono } = m.SITIOS[l.sitio];
      caja.className = `linea-ticket ${l.destino === 'ignorar' ? 'ignorada' : l.dudas.length ? 'falta' : ''}`;
      titulo.textContent = `${l.enCasa || l.name} `;
      detalle.textContent = l.destino === 'ignorar' ? 'No se guarda'
        : `${l.qty * l.trae} ud. · ${l.price === undefined ? 'sin precio' : euros(l.price * l.qty)} · ${icono}${lote ? ` ${textoLote(p, lote, m.DIAS_PRONTO)}` : ''}`;
      caducidad.hidden = sin;
      dias.placeholder = sin ? '' : String(diasQueDura({ ...p, typicalDays: l.dias === null ? undefined : p.typicalDays }));
      resumen();
    }
    const pintar = () => {
      const destino = h('select', { 'aria-label': `Producto para ${l.name}`, onchange: (e) => elegirDestino(e.target.value) },
        h('option', { value: 'nuevo' }, '➕ Producto nuevo'),
        h('option', { value: 'ignorar' }, '✕ Ignorar esta línea'),
        l.sugeridos.length > 0 && h('optgroup', { label: 'Parecidos' }, l.sugeridos.map(opcion)),
        h('optgroup', { label: 'Todos' }, articulos().filter((p) => !l.sugeridos.includes(p)).sort(porNombre).map(opcion)));
      destino.value = l.destino;
      const sitio = h('select', { onchange: (e) => { l.sitio = e.target.value; alCambiar(); } },
        m.ORDEN_SITIOS.map((s) => h('option', { value: s }, `${m.SITIOS[s].icono} ${m.SITIOS[s].nombre}`)));
      sitio.value = l.sitio;
      dias.value = l.dias ?? '';
      caja.replaceChildren(cabecera, h('div', { class: 'pila' },
        pista(`En el ticket: ${l.name}`),
        l.dudas.map((d) => h('p', { class: 'aviso-precio' }, d)),
        l.destino === 'nuevo' && l.sugeridos.slice(0, 3).map((p) =>
          boton('', () => elegirDestino(p.id), `🔗 Es «${p.name}» (${m.SITIOS[p.location].nombre.toLowerCase()})`)),
        destino,
        l.destino !== 'ignorar' && [
          h('div', { class: 'dos' },
            h('label', {}, 'Nombre en casa', h('input', { value: l.enCasa, autocomplete: 'off', oninput: (e) => { l.enCasa = e.target.value; alCambiar(); } })),
            h('label', {}, 'Dónde va', sitio)),
          camposLinea(l, { alCambiar, precioAnterior: () => (l.varia ? undefined : m.precioUd(buscar(l.destino) ?? {})) }),
          caducidad,
          !l.granel && h('label', { class: 'linea-interruptor' },
            h('span', {}, '🍎 A peso', h('small', {}, 'Entra como 1 y luego dices cuántas piezas son')),
            h('input', { type: 'checkbox', class: 'interruptor', checked: l.varia, onchange: (e) => { l.varia = e.target.checked; if (l.varia) l.trae = 1; pintar(); } })),
        ]));
      alCambiar();
    };
    function elegirDestino(id) {
      l.destino = id;
      l.dudas = [];
      l.dias = undefined;
      segunDestino(l);
      pintar();
    }
    caja.append(cabecera);
    repintar.add(alCambiar);
    pintar();
    return caja;
  }

  const v = ventana({
    titulo: 'Revisar compra', clase: 'alta', cerrarFuera: false, protegida: true, tocada: true,
    cuerpo: h('div', { class: 'pila' },
      avisos,
      pista('Lo dudoso está arriba. Toca una línea para corregirla, o guarda tal cual.'),
      filas,
      extra.bolsas > 0 && pista(`🛍️ Bolsa: ${euros(extra.bolsas)}. Cuenta en Gastos y no entra en casa.`),
      boton('', () => { const l = proponer(nuevoDescuento()); lineas.push(l); filas.append(fila(l)); resumen(); }, '💸 Añadir descuento'),
      zonaSobras,
      h('label', {}, 'Fecha de la compra', fecha),
      h('details', {}, h('summary', {}, '🏷️ Nombre y reparto (opcional)'), reparto.el)),
    pie: [h('div', { class: 'v-estado' }, estado), boton('', () => v.salir(), 'Cancelar'), aceptar],
  });
  filas.append(...lineas.map(fila));
  repintar.add(resumen);
  resumen();

  async function aplicarTicket() {
    if (!camposBien(v.el)) return;
    // ¿Ya está apuntada? (el mismo ticket otra vez, o la lista guardada al terminar)
    let misma = m.compraParecida(compras(), dia(), new Set(activas().map((l) => l.destino)));
    if (misma) {
      const que = await elegir('¿Es la misma compra?', [
        ['misma', 'Sí, es la misma', 'Se queda una sola, con lo que dice el ticket'],
        ['otra', 'No, es otra compra', 'Se suma aparte'],
      ], `Ese día ya hay una compra parecida${misma.name ? ` («${misma.name}»)` : ''} de ${euros(m.totalCompra(misma))}.`);
      if (!que) return;
      if (que === 'otra') misma = undefined;
      else {
        misma = compras().find((c) => c.id === misma.id);
        if (!misma) { await avisar('Esa compra se ha borrado mientras tanto. No he guardado nada: vuelve a tocar Guardar.', 'Ya no está'); return; }
      }
    }
    const sobran = quitarSobras.checked ? sobras() : [];
    const { cambiados, compra } = m.entradaDeTicket(articulos(), activas(), { dia: dia(), misma, mismoEn, bolsas: extra.bolsas });
    const cambios = [
      ...[...cambiados.values()].map(guardarProducto),
      ...sobran.filter((p) => !cambiados.has(p.id)).map((p) => cambiarProducto(p.id, m.opQuitarDeLista(p))),
      misma
        ? guardar('compras', m.unirCompra(misma, { source: 'ticket', lines: compra, ...reparto.leer() }))
        : apuntarCompra('ticket', compra, { fecha: dia(), ...reparto.leer() }),
    ];
    // Si no se ha podido guardar, la ventana sigue abierta con todo lo corregido.
    aceptar.disabled = true; // dos toques seguidos la guardarían dos veces
    const guardada = await hacer(cambios, `Compra guardada: ${plural(compra.length, 'línea')}`);
    aceptar.disabled = false;
    if (!guardada) return;
    v.cerrar();
    await ponerAjuste(PEGADO, '');
  }
}
