// Formulario para añadir o editar un producto.

import { h, boton, campoNumero, conAviso, selector, pista } from '../util/dom.js';
import { ventana, avisar, camposBien, confirmar, elegir, hacer } from '../util/dialogo.js';
import { corta, errorCaducidad, errorDias, sumarDias, textoQuedan } from '../util/fechas.js';
import { comparable, enCampo, enteroDe, errorPrecio, errorUnidades, euros, parecidos, precioDeCampo, simple } from '../util/texto.js';
import * as m from '../datos/modelo.js';
import { diasQueDura, fiabilidad } from '../datos/caducidades.js';
import { emojiDe, pasilloDe, PASILLOS, ORDEN_PASILLOS } from '../datos/clasificar.js';
import { articulos, categorias, compras, guardar as guardarEn, loAnterior } from '../datos/estado.js';
import { sumarUnidades, eliminar } from '../acciones.js';
import { pantallaActual } from '../navegacion.js';
import { elegirFoto, fotoDeProducto, traerFoto } from '../servicios/fotos.js';
import { escanear } from '../servicios/escaner.js';
import { leerCodigo } from '../servicios/codigos.js';
import { buscarEnCatalogo } from '../servicios/catalogo.js';

/** Categorías de un sitio, de más a menos usada. */
function categoriasUsadas(sitio) {
  const usos = new Map();
  for (const c of categorias()) if (c.location === sitio) usos.set(m.claveCategoria(c.name), { nombre: c.name, n: 0 });
  for (const p of articulos()) {
    const c = p.location === sitio && usos.get(m.claveCategoria(p.category));
    if (c) c.n++;
  }
  return [...usos.values()].sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, 'es')).map((c) => c.nombre);
}

/** Buscar una categoría o crear una nueva. Devuelve null si se cancela y '' para ninguna. */
async function elegirCategoria(sitio) {
  const todas = [...new Map([...categoriasUsadas(sitio), ...m.ORDEN_SITIOS.flatMap(categoriasUsadas)].map((c) => [m.claveCategoria(c), c])).values()];
  const lista = h('div', { class: 'pila lista-larga' });
  const entrada = h('input', { placeholder: 'Buscar o escribir una nueva…', 'aria-label': 'Categoría', autocomplete: 'off', oninput: () => pintar() });
  const v = ventana({ titulo: 'Categoría', clase: 'pequena', cuerpo: h('div', { class: 'pila' }, entrada, lista), pie: boton('', () => v.cerrar(''), 'Sin categoría') });
  function pintar() {
    const buscado = simple(entrada.value);
    const visibles = todas.filter((c) => simple(c).includes(buscado));
    lista.replaceChildren(
      ...(buscado && !todas.some((c) => simple(c) === buscado) ? [boton('fila-elegir', () => v.cerrar(entrada.value.trim()), `＋ Crear «${entrada.value.trim()}»`)] : []),
      ...visibles.map((c) => boton('fila-elegir', () => v.cerrar(c), c)));
    if (!lista.children.length) lista.append(pista('Aún no hay categorías. Escribe un nombre para crear la primera.'));
  }
  pintar();
  return (await v.cerrado) ?? null;
}

/**
 * Abre el formulario. Con un producto, lo edita; con null, crea uno nuevo.
 * borrador: datos ya conocidos del nuevo (sitio, código, nombre, foto...).
 */
export function abrirFormulario(original, borrador = {}) {
  const pantalla = pantallaActual();
  const p = original ?? m.producto({
    id: m.nuevoId(), name: '', quantity: 1, min: 0,
    location: m.SITIOS[pantalla] ? pantalla : 'nevera',
    ...borrador,
  });
  // Lo que se puede tocar antes de guardar.
  let sitio = p.location;
  let categoria = p.category ?? '';
  let foto = p.image;
  let lotes = p.lots.map((l) => ({ ...l }));
  let abiertos = [...p.opened];
  let codigos = [...p.codes];
  let alias = [...p.aliases];
  let minTocado = !!original || borrador.min !== undefined;

  // ---------- Nombre y foto ----------
  const nombre = h('input', { class: 'grande', value: p.name, placeholder: 'Nombre', 'aria-label': 'Nombre del producto', autocomplete: 'off', required: true, list: 'nombres', oninput: () => pintarNombre() });
  const similares = pista();
  const avatar = h('button', { type: 'button', class: 'avatar', 'aria-label': 'Cambiar la foto', onclick: cambiarFoto });
  function pintarNombre() {
    pintarDias();
    avatar.replaceChildren(foto ? h('img', { src: foto, alt: '' }) : h('span', {}, emojiDe(nombre.value) ?? '🛒'), h('i', {}, '📷'));
    const lista = original ? [] : parecidos(nombre.value, articulos(), p.id).slice(0, 3);
    similares.hidden = !lista.length;
    similares.textContent = `Ya tienes algo parecido: ${lista.map((x) => `${x.name} (${m.SITIOS[x.location].nombre.toLowerCase()})`).join(', ')}`;
    pasilloAuto.textContent = `Automático (${PASILLOS[pasilloDe({ name: nombre.value, location: sitio })].nombre})`;
  }
  async function cambiarFoto() {
    const que = await elegir('Foto', [['camara', '📸 Hacer una foto'], ['galeria', '🖼️ Elegir de la galería'], ...(foto ? [['quitar', '✕ Quitar la foto']] : [])]);
    if (que === 'quitar') foto = undefined;
    else if (que) {
      const archivo = await elegirFoto({ camara: que === 'camara' });
      if (!archivo) return;
      try { foto = await fotoDeProducto(archivo); } catch { await avisar('No se ha podido leer esa foto.'); }
    }
    pintarNombre();
  }

  // ---------- Sitio y categoría ----------
  const sitios = selector(m.ORDEN_SITIOS.map((s) => [s, h('span', { 'aria-hidden': 'true' }, m.SITIOS[s].icono), m.SITIOS[s].nombre]), sitio, (s) => { sitio = s; pintarSitio(); }, 'sitios');
  const avisoSitio = pista('Aquí no se controla la caducidad: al guardar se quitan las fechas.');
  const chips = h('div', { class: 'chips' });
  function pintarCategorias() {
    const usadas = categoriasUsadas(sitio);
    const tres = usadas.slice(0, 3);
    if (categoria && !tres.some((c) => m.claveCategoria(c) === m.claveCategoria(categoria))) tres.splice(0, tres.length, categoria, ...usadas.filter((c) => m.claveCategoria(c) !== m.claveCategoria(categoria)).slice(0, 2));
    chips.replaceChildren(
      ...tres.map((c) => {
        const si = m.claveCategoria(c) === m.claveCategoria(categoria);
        return h('button', { type: 'button', 'aria-pressed': String(si), onclick: () => { categoria = si ? '' : c; pintarCategorias(); } }, c);
      }),
      boton('mas', async () => {
        const nueva = await elegirCategoria(sitio);
        if (nueva !== null) { categoria = nueva; pintarCategorias(); }
      }, usadas.length > 3 ? 'Más…' : '＋ Nueva'));
  }

  // ---------- Cantidades ----------
  const cantidad = campoNumero({
    valor: p.quantity, nombre: 'Cantidad',
    alCambiar: (n = 0) => { if (!minTocado) minimo.poner(n > 1 ? 1 : 0); pintarLotes(); },
  });
  const minimo = campoNumero({ valor: p.min, nombre: 'Avisar cuando quede', alCambiar: () => { minTocado = true; } });
  const ideal = campoNumero({ valor: p.ideal, min: 1, nombre: 'Quiero tener', vacio: '–' });
  const esencial = h('input', { type: 'checkbox', class: 'interruptor', checked: p.essential });
  const granel = h('input', { type: 'checkbox', class: 'interruptor', checked: !!p.bulk });

  // ---------- Caducidad ----------
  const fechaNueva = conAviso(h('input', { type: 'date', value: borrador.expiry ?? '' }), errorCaducidad);
  const fechasDeAntes = new Set(p.lots.map((l) => l.expiry)); // las que ya estaban se respetan
  const diasTipicos = conAviso(h('input', { type: 'number', min: '1', inputMode: 'numeric', value: p.typicalDays && (p.typicalFor ?? p.location) === p.location ? p.typicalDays : '' }), (x) => errorDias(x, p.typicalDays));
  const diasAbierto = conAviso(h('input', { type: 'number', min: '1', inputMode: 'numeric', value: p.openDays ?? '', placeholder: '–' }), (x) => errorDias(x, p.openDays));
  const zonaLotes = h('div', { class: 'pila' });
  const sinFecha = () => Math.max(0, (cantidad.leer() ?? 0) - abiertos.length - m.totalLotes(lotes));
  const textoFecha = h('span');
  function pintarLotes() {
    lotes = lotes.filter((l) => l.qty > 0);
    const n = sinFecha();
    zonaLotes.replaceChildren(
      ...abiertos.map((a) => h('div', { class: 'quitable' }, h('span', {}, `📂 Abierto el ${corta(a.openedAt)} · ${textoQuedan(a.expiry)}`),
        h('button', { type: 'button', 'aria-label': 'Quitar la marca de abierto', onclick: () => { abiertos = abiertos.filter((x) => x !== a); if (a.lot) lotes = m.sumarLote(lotes, { ...a.lot, qty: 1 }); pintarLotes(); } }, '✕'))),
      ...lotes.map((l) => h('div', { class: 'lote' },
        h('div', { class: 'contador' },
          boton('', () => { l.qty--; pintarLotes(); }, '−'), h('span', {}, String(l.qty)),
          boton('', () => { if (sinFecha() > 0) l.qty++; pintarLotes(); }, '+')),
        h('span', {}, l.approx ? `aprox. (${fiabilidad({ name: nombre.value, location: sitio }, l)})` : 'confirmada'),
        conAviso(h('input', { type: 'date', value: l.expiry, 'aria-label': 'Fecha de caducidad', onchange: (e) => { if (e.target.value) { l.expiry = e.target.value; l.approx = false; delete l.rel; } pintarLotes(); } }), (x) => (fechasDeAntes.has(x) ? '' : errorCaducidad(x))))),
      n > 1 && (lotes.length > 0 || fechaNueva.value) ? boton('enlace', () => {
        lotes = m.sumarLote(lotes, { qty: 1, expiry: fechaNueva.value || sumarDias(7), ...(!fechaNueva.value && { approx: true }) });
        pintarLotes();
      }, '＋ Otra fecha para una parte') : '');
    textoFecha.textContent = lotes.length || original ? `Caducidad de las ${n} sin fecha` : 'Caducidad';
    fechaNueva.closest('label')?.toggleAttribute('hidden', n === 0);
  }
  fechaNueva.addEventListener('change', pintarLotes);

  /** Lo que duraría según la tabla, por si no se escriben unos días propios. */
  const pintarDias = () => { diasTipicos.placeholder = String(diasQueDura({ name: nombre.value, location: sitio }) ?? '–'); };
  function pintarSitio() {
    const sin = m.sinCaducidad(sitio);
    zonaCaducidad.hidden = sin;
    avisoSitio.hidden = !sin || !(lotes.length || abiertos.length);
    pintarCategorias();
    pintarNombre();
  }

  // ---------- Precio ----------
  // Es lo pagado en total por «cubre» unidades. Cambiar las que hay en casa no lo toca.
  let cubre = p.priceUnits;
  const precio = conAviso(h('input', { inputMode: 'decimal', placeholder: '0,00', value: enCampo(p.price), oninput: () => { if (!original) cubre = undefined; } }), (x) => errorPrecio(x, original?.price));
  const historial = original ? m.historialPrecios(p, compras()).slice(-5) : [];

  /** Con un pack, dice por cuántas unidades es ese precio, sin cambiarlo. */
  const repartir = boton('enlace', () => { cubre = unidadesPack(); pintarRepartir(); }, '');
  const notaPrecio = pista();
  const unidadesPack = () => Math.max(1, ...codigos.map((c) => c.qty));
  function pintarRepartir() {
    repartir.hidden = !original || unidadesPack() < 2 || cubre === unidadesPack();
    repartir.textContent = `Es el precio del pack de ${unidadesPack()}`;
    notaPrecio.hidden = !(cubre > 1);
    notaPrecio.textContent = `Pagado por ${cubre} unidades.`;
  }

  /** En un producto nuevo, la cantidad sigue a lo que trae el código mientras no la cambies. */
  function ajustarCantidad(antes, ahora) {
    if (original || cantidad.leer() !== antes) return;
    cantidad.poner(ahora);
    if (!minTocado) minimo.poner(ahora > 1 ? 1 : 0);
    pintarLotes();
  }

  // ---------- Códigos ----------
  const zonaCodigos = h('div', { class: 'pila' });
  const leerEscrito = () => leerCodigo(codigo.value, { aMano: true });
  const codigo = h('input', { inputMode: 'numeric', placeholder: 'Código de barras', 'aria-label': 'Código de barras', autocomplete: 'off' });
  conAviso(codigo, () => leerEscrito()?.error ?? '');
  function pintarCodigos() {
    pintarRepartir();
    zonaCodigos.replaceChildren(
      ...codigos.map((c) => h('div', { class: 'quitable' }, h('span', {}, `Código ${c.code}`),
        h('label', { class: 'mini-campo' }, 'trae', conAviso(h('input', { type: 'number', min: '1', inputMode: 'numeric', value: String(c.qty), 'aria-label': 'Unidades que trae este código', onchange: (e) => { const qty = enteroDe(e.target.value); codigos = codigos.map((x) => (x === c ? { ...c, qty } : x)); ajustarCantidad(c.qty, qty); pintarCodigos(); } }), (x) => errorUnidades(x, Math.max(...p.codes.map((y) => y.qty), 0))), 'ud.'),
        h('button', { type: 'button', 'aria-label': `Quitar código ${c.code}`, onclick: () => { codigos = codigos.filter((x) => x !== c); pintarCodigos(); } }, '✕'))),
      ...alias.map((a) => h('div', { class: 'quitable' }, h('span', {}, `En el ticket: ${a}`),
        h('button', { type: 'button', 'aria-label': `Quitar En el ticket: ${a}`, onclick: () => { alias = alias.filter((x) => x !== a); pintarCodigos(); } }, '✕'))));
  }
  /** La fecha del código es la del envase: para lo que no tiene fecha o, si no, en lugar de una orientativa. */
  async function ponerFechaLeida({ code, expiry, aviso }) {
    if (aviso) await avisar(aviso);
    if (!expiry) return;
    const n = Math.min(cantidad.leer() ?? 0, codigos.find((c) => c.code === code)?.qty ?? 1);
    if (sinFecha() > 0) fechaNueva.value ||= expiry;
    else if (lotes.some((l) => l.approx)) lotes = m.confirmarFecha(m.producto({ ...p, location: sitio, quantity: cantidad.leer(), lots: lotes, opened: abiertos }), n, expiry).lots;
    pintarLotes();
  }
  async function ponerCodigo(leido) {
    codigo.value = '';
    if (!leido) return;
    if (codigos.some((c) => c.code === leido.code)) { await ponerFechaLeida(leido); return; }
    const otro = articulos().find((x) => x.id !== p.id && m.tieneCodigo(x, leido.code) && comparable(x.name) !== comparable(nombre.value));
    const copiar = otro && !original && !nombre.value.trim();
    if (otro && !copiar && !(await confirmar(`Ese código ya es de «${otro.name}». ¿Lo pongo también aquí?`, { titulo: 'Código repetido', aceptar: 'Ponerlo' }))) return;
    const ponerUnidades = (qty) => {
      codigos = codigos.map((c) => (c.code === leido.code ? { ...c, qty } : c));
      ajustarCantidad(1, qty);
    };
    codigos = [...codigos, { code: leido.code, qty: 1 }];
    await ponerFechaLeida(leido);
    if (copiar) copiarDe(otro, ponerUnidades, leido.code);
    if (leido.price !== undefined && !precio.value) precio.value = enCampo(leido.price);
    pintarCodigos();
    pintarLotes();
    if (copiar) return;
    const ficha = await buscarEnCatalogo(leido.code);
    if (!ficha || !v.el.open) return;
    if (ficha.units) ponerUnidades(ficha.units);
    const cambiar = original && comparable(ficha.name) !== comparable(nombre.value) &&
      (await confirmar(`En el catálogo se llama «${ficha.name}». ¿Uso ese nombre y su foto?`, { titulo: 'Nombre del catálogo', aceptar: 'Usarlos', cancelar: 'Dejar el mío' }));
    if (cambiar || !nombre.value.trim()) nombre.value = ficha.name;
    if ((cambiar || !foto) && ficha.image) foto = (await traerFoto(ficha.image)) ?? ficha.image;
    pintarCodigos();
    pintarNombre();
  }

  /** El código ya es de un producto que está en otro sitio: se rellena con sus datos. */
  function copiarDe(otro, ponerUnidades, code) {
    nombre.value = otro.name;
    precio.value = enCampo(otro.price);
    cubre = otro.priceUnits;
    foto ??= otro.image;
    categoria ||= otro.category ?? '';
    diasTipicos.value = (otro.typicalFor ?? otro.location) === sitio ? otro.typicalDays ?? '' : '';
    diasAbierto.value = otro.openDays ?? '';
    esencial.checked = otro.essential;
    granel.checked = !!otro.bulk;
    ponerUnidades(otro.codes.find((c) => c.code === code).qty);
    minimo.poner(otro.min);
    minTocado = true;
    pintarCategorias();
    pintarNombre();
  }

  // ---------- Pasillo ----------
  const pasilloAuto = h('option', { value: '' }, 'Automático');
  const pasillo = h('select', {}, pasilloAuto, ORDEN_PASILLOS.map((id) => h('option', { value: id }, `${PASILLOS[id].icono} ${PASILLOS[id].nombre}`)));
  pasillo.value = p.section ?? '';

  // ---------- Montaje ----------
  const zonaCaducidad = h('div', { class: 'pila' }, zonaLotes, h('label', {}, textoFecha, fechaNueva));
  let guardando = false;
  const formulario = h('form', { class: 'pila', id: 'form-producto', noValidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (guardando) return; // dos toques seguidos sumarían dos veces
    guardando = botonGuardar.disabled = true;
    botonGuardar.textContent = 'Guardando…';
    try { await guardar(); } finally {
      guardando = botonGuardar.disabled = false;
      botonGuardar.textContent = 'Guardar';
    }
  } },
    h('div', { class: 'identidad' }, avatar, nombre),
    h('datalist', { id: 'nombres' }, [...new Set(articulos().map((x) => x.name))].map((x) => h('option', { value: x }))),
    similares,
    h('div', { class: 'campo' }, h('span', {}, 'Dónde lo guardas'), sitios, avisoSitio),
    h('div', { class: 'campo' }, h('span', {}, 'Categoría (opcional)'), chips),
    h('div', { class: 'campo' }, h('span', {}, 'Cantidad'), cantidad.el),
    zonaCaducidad,
    h('label', {}, 'Precio total pagado (€)', precio),
    notaPrecio,
    repartir,
    historial.length > 1 && pista(`Últimos precios: ${historial.map((x) => `${euros(x.price)} (${corta(x.date)})`).join(' → ')}`),
    h('label', { class: 'linea-interruptor' }, h('span', {}, '⭐ Esencial', h('small', {}, 'Entra solo en la lista cuando queda poco')), esencial),
    h('div', { class: 'dos' },
      h('div', { class: 'campo' }, h('span', {}, 'Avisar cuando quede'), minimo.el),
      h('div', { class: 'campo' }, h('span', {}, 'Quiero tener'), ideal.el)),
    pista('«Quiero tener» sirve para apuntar en la lista justo lo que falta.'),
    h('details', { class: 'mas-opciones', open: codigos.length > 0 && !original }, h('summary', {}, 'Más opciones'),
      h('div', { class: 'pila' },
        zonaCodigos,
        h('div', { class: 'con-boton' }, codigo,
          boton('primario', async () => {
            if (codigo.value.trim()) return codigo.reportValidity() && ponerCodigo(leerEscrito());
            return ponerCodigo(await escanear());
          }, '📷 Código')),
        h('div', { class: 'dos' },
          h('label', {}, 'Días que suele durar', diasTipicos),
          h('label', {}, 'Días una vez abierto', diasAbierto)),
        pista('Si no pones cuánto suele durar, se usa la tabla de la app. Lo que pongas tú se recuerda.'),
        h('label', { class: 'linea-interruptor' }, h('span', {}, '🍚 A granel', h('small', {}, 'Arroz, pasta… Hay, queda la mitad o se acaba')), granel),
        h('label', {}, 'Pasillo del súper', pasillo),
        original && boton('peligro', async () => { if (await eliminar(original)) v.cerrar(); }, 'Eliminar producto'))));

  const botonGuardar = h('button', { type: 'submit', class: 'primario', form: 'form-producto' }, 'Guardar');
  /** Mientras tanto se puede cerrar la ventana sin que diga que se pierde. */
  const guardandose = async (promesa) => {
    v.el.guardando = true;
    try { return await promesa; } finally { v.el.guardando = false; }
  };
  const v = ventana({
    titulo: original ? 'Editar producto' : 'Añadir producto',
    clase: 'alta', cerrarFuera: false, protegida: true,
    cuerpo: formulario,
    pie: [
      boton('', () => v.salir(), 'Cancelar'),
      botonGuardar,
    ],
  });
  pintarSitio();
  pintarLotes();
  pintarCodigos();
  if (!original && !nombre.value) nombre.focus();

  async function guardar() {
    const texto = nombre.value.trim();
    if (!texto) return nombre.focus();
    if (!camposBien(v.el)) return undefined;
    if (codigo.value.trim()) {
      const leido = leerEscrito();
      await ponerFechaLeida(leido);
      if (!codigos.some((c) => c.code === leido.code)) codigos = [...codigos, { code: leido.code, qty: 1 }];
    }
    const total = cantidad.leer() ?? 0;
    const entran = total - (original?.quantity ?? 0);

    if (!original) {
      await guardandose(loAnterior()); // si no, el que aún se está guardando no saldría como repetido
      const repetido = articulos().find((x) => x.location === sitio && !x.unplaced &&
        (comparable(x.name) === comparable(texto) || codigos.some((c) => m.tieneCodigo(x, c.code))));
      if (repetido) {
        const que = await elegir(`Ya tienes «${repetido.name}» aquí`, [
          ['sumar', `➕ Sumar ${total} a lo que tengo`, `Ahora hay ${repetido.quantity}`],
          ['aparte', 'Crear otro producto aparte'],
        ]);
        if (!que) return undefined;
        if (que === 'sumar') {
          if (!total || (await guardandose(sumarUnidades(repetido, total, { caducidad: fechaNueva.value || undefined, precio: precioDeCampo(precio.value, p.price) })))) v.cerrar();
          return undefined;
        }
      }
    }

    // Las unidades sin fecha toman la indicada o, si son nuevas, una aproximada.
    const tipicos = Math.floor(Number(diasTipicos.value)) || undefined;
    const libres = sinFecha();
    const pagado = precioDeCampo(precio.value, p.price);
    // En uno nuevo, el precio es por todo lo que entra; en uno que ya estaba, por lo mismo que antes.
    const datos = { ...p, name: texto, price: pagado, priceUnits: pagado === undefined ? undefined : original || cubre ? cubre : total || undefined };
    if (tipicos || (p.typicalFor ?? p.location) === p.location) Object.assign(datos, { typicalDays: tipicos, typicalFor: tipicos && sitio });
    if (libres > 0 && fechaNueva.value) lotes = m.sumarLote(lotes, { qty: libres, expiry: fechaNueva.value });
    const otroSitio = original && sitio !== original.location;
    if (otroSitio) lotes = m.cambiarSitio(m.producto({ ...datos, quantity: total, lots: lotes, opened: abiertos }), sitio).lots;
    const quedan = Math.min(sinFecha(), entran);
    if (quedan > 0 && !m.sinCaducidad(sitio)) {
      // A peso, contar las piezas no es comprar más: siguen con la fecha que tenían.
      const mismo = p.varies && m.primerLote({ lots: lotes });
      lotes = m.sumarLote(lotes, mismo ? { ...mismo, qty: quedan } : { qty: quedan, expiry: sumarDias(diasQueDura({ ...datos, location: sitio })), approx: true });
    }

    const nuevo = m.producto({
      ...datos,
      location: sitio, category: categoria || undefined, image: foto,
      quantity: total, min: minimo.leer() ?? 0, ideal: ideal.leer(),
      essential: esencial.checked, bulk: granel.checked, openDays: Math.floor(Number(diasAbierto.value)) || undefined,
      section: pasillo.value || undefined,
      lots: lotes, opened: abiertos, codes: codigos, aliases: alias,
      skipList: entran > 0 ? false : p.skipList,
      pending: false, unplaced: false, ephemeral: false, expiry: undefined,
    });
    if (await guardandose(hacer([guardarEn('productos', nuevo, original)], original ? `«${texto}» guardado` : `«${texto}» añadido a ${m.SITIOS[sitio].nombre}`))) v.cerrar();
    return undefined;
  }
}
