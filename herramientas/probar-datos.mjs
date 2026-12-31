// Pruebas de compartir los datos de la casa. Las lanza probar-casa.mjs, con sus simuladores y sus navegadores.
// Cada prueba tiene su propia casa y sus propios móviles, todo inventado: por eso pueden ir varias a la vez.
// SEMILLAS=7,8,9 cambia las de la prueba al azar. SOLO=^1[123] pasa solo las que encajen (expresión regular).
import { AsyncLocalStorage } from 'node:async_hooks';
import { join } from 'node:path';

const A_LA_VEZ = 4;
const MODULOS = `const [e, a, n, s, m] = await Promise.all(['datos/estado', 'acciones', 'servicios/nube', 'servicios/sincro', 'datos/modelo'].map((x) => import('./js/' + x + '.js')));`;
const FOTO = (letra, n = 3000) => `data:image/png;base64,${letra.repeat(n)}`;

export async function probarDatos({ WEB, servir, carpeta, navegador, que, espera, poner, listar, confirmarCorreo, contadas, P, BD, duenio }) {
  // ---------- Leer el servidor sin pasar por la app: cada consulta, una conexión nueva ----------
  const valor = (v) => {
    const [[tipo, x]] = Object.entries(v);
    if (tipo === 'integerValue' || tipo === 'doubleValue') return Number(x);
    if (tipo === 'arrayValue') return (x.values ?? []).map(valor);
    if (tipo === 'mapValue') return campos(x.fields);
    return tipo === 'nullValue' ? null : x;
  };
  const campos = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, valor(v)]));
  const zona = async (casa, z) => {
    const docs = [];
    let pagina = '';
    do {
      const r = await (await fetch(`${BD}/casas/${casa}/${z}?pageSize=300${pagina && `&pageToken=${pagina}`}`, { headers: duenio })).json();
      docs.push(...(r.documents ?? []));
      pagina = r.nextPageToken;
    } while (pagina);
    return docs.map((d) => ({ ...campos(d.fields), id: d.name.split('/').at(-1) }));
  };
  const ordenado = (x) => {
    if (Array.isArray(x)) return x.map(ordenado);
    if (!x || typeof x !== 'object') return x;
    return Object.fromEntries(Object.keys(x).sort().filter((k) => x[k] !== undefined && x[k] !== null).map((k) => [k, ordenado(x[k])]));
  };
  const canon = (t) => JSON.stringify(ordenado(Object.fromEntries(Object.entries(t).map(([k, l]) => [k, k === 'pasillos' ? l : [...l].sort((x, y) => (x.id < y.id ? -1 : 1))]))));
  async function servidor(casa) {
    const [productos, fotos, compras, bajas, ajustes] = await Promise.all(['productos', 'fotos', 'compras', 'bajas', 'ajustes'].map((z) => zona(casa, z)));
    const suya = new Map(fotos.map((f) => [f.id, f.image]));
    const conFoto = productos.filter((p) => p.foto).map((p) => p.id).sort().join();
    que(conFoto === [...suya.keys()].sort().join(), `fotos sueltas o que faltan: ${conFoto} / ${[...suya.keys()]}`);
    const sin = ({ hechos, ...x }) => x;
    return {
      productos: productos.map(({ foto, ...p }) => sin(foto ? { ...p, image: suya.get(p.id) } : p)), compras: compras.map(sin), bajas: bajas.map(sin),
      categorias: ajustes.find((x) => x.id === 'categorias')?.lista ?? [], pasillos: ajustes.find((x) => x.id === 'pasillos')?.lista,
    };
  }

  // ---------- Un móvil ----------
  const abiertos = new AsyncLocalStorage(); // los navegadores de cada prueba, para cerrarlos al acabar
  let cuantos = 0;
  async function movil(quien, { web = WEB, antes = '' } = {}) {
    const nombre = `${quien}${++cuantos}`;
    const correo = `${nombre.toLowerCase()}@example.com`;
    const nav = await navegador(nombre);
    abiertos.getStore().push(nav);
    const t = await nav.pestana(`${web}#nevera`);
    const x = {
      ...t, nombre, correo, nav, linea: nav.linea,
      hace: (codigo) => t.js(`${MODULOS} ${codigo}`),
      cuando: async (codigo, porque, ms = 15000) => {
        const fin = Date.now() + ms;
        let r;
        while (!(r = await x.hace(`return ${codigo}`))) {
          if (Date.now() > fin) throw new Error(`${nombre}: ${porque ?? codigo}. Va: ${await x.hace('return s.comoVa() + " | " + JSON.stringify(n.estadoNube()).slice(0, 200)')}\n        Sesión guardada: ${await t.js("return await new Promise((ok) => { const p = indexedDB.open('firebaseLocalStorageDb'); p.onsuccess = () => { try { const q = p.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll(); q.onsuccess = () => ok(q.result.map((x) => x.fbase_key).join() || 'ninguna'); } catch (e) { ok(String(e)); } }; })")}\n        Consola: ${[...new Set(t.consola)].slice(-4).join(' / ')}`);
          await espera(60);
        }
        return r;
      },
      alDia: (ms) => x.cuando("(await s.cuantosQuedan()) === 0 && s.comoVa() === 'Al día'", 'no llega a estar al día', ms),
      datos: () => x.hace("return { productos: e.productos(), compras: e.compras(), bajas: e.bajas(), categorias: e.categorias(), pasillos: e.ajuste('pasillos') }"),
      cantidad: (id) => x.hace(`return e.buscarProducto(${JSON.stringify(id)})?.quantity ?? null`),
      recarga: async () => { await t.cdp('Page.reload'); await espera(700); },
      quitarAvisos: () => t.js("document.querySelectorAll('dialog[open]').forEach((d) => d.close())"),
      /** Todo lo que hay guardado en lo mío, tal cual. */
      loMio: () => t.js(`const bd = await new Promise((ok, no) => { const p = indexedDB.open('comprapp'); p.onsuccess = () => ok(p.result); p.onerror = no; });
        const tx = bd.transaction([...bd.objectStoreNames]); const r = {};
        for (const a of bd.objectStoreNames) r[a] = await new Promise((ok) => { const p = tx.objectStore(a).getAll(); p.onsuccess = () => ok(p.result); });
        r.version = bd.version; bd.close(); return JSON.stringify(r);`),
      bases: () => t.js("return (await indexedDB.databases()).map((b) => b.name).filter((x) => x.startsWith('comprapp')).sort()"),
    };
    await x.cuando("n.estadoNube().fase === 'sin-cuenta'", 'no arranca');
    await x.quitarAvisos();
    if (antes) await x.hace(antes);
    await x.hace(`await n.crearCuenta('${correo}', 'inventada-1')`);
    await confirmarCorreo(correo);
    await x.hace('await n.yaConfirmado()');
    await x.cuando("n.estadoNube().fase === 'sin-casa'");
    return x;
  }
  async function crear(x, conLoMio = false) {
    await poner(`puedenCrear/${x.correo}`, { si: { booleanValue: true } });
    await x.hace(`await n.crearCasa('Casa', '${x.nombre}')`);
    await x.cuando('s.hayQueElegir()', 'no pregunta con qué empezar');
    await x.hace(`await s.estrenar(${conLoMio})`);
    return x.hace('return n.estadoNube().casa.id');
  }
  async function entrar(x, admin) {
    await admin.hace('await n.invitar()');
    const codigo = await admin.cuando('n.estadoNube().invitaciones?.[0]?.codigo');
    await x.hace(`await n.entrarConCodigo('${codigo}', '${x.nombre}')`);
    await x.cuando('e.casaActual()', 'no entra en la casa');
    await x.alDia();
  }
  async function pareja(opciones) {
    const [ana, luis] = await Promise.all([movil('Ana', opciones), movil('Luis', opciones)]);
    const casa = await crear(ana);
    await entrar(luis, ana);
    return { ana, luis, casa };
  }
  /** Los móviles y el servidor, iguales. */
  async function iguales(casa, moviles, ms = 25000) {
    const fin = Date.now() + ms;
    for (;;) {
      for (const x of moviles) await x.alDia(ms);
      const s = canon(await servidor(casa));
      const suyos = await Promise.all(moviles.map(async (x) => canon(await x.datos())));
      if (suyos.every((x) => x === s)) return;
      if (Date.now() > fin) {
        const i = suyos.findIndex((x) => x !== s);
        const d = [...s].findIndex((c, j) => c !== suyos[i][j]);
        throw new Error(`${moviles[i].nombre} no coincide con el servidor:\n   servidor …${s.slice(Math.max(0, d - 200), d + 200)}\n   móvil    …${suyos[i].slice(Math.max(0, d - 200), d + 200)}`);
      }
      await espera(150);
    }
  }
  const P1 = (id, name, quantity, mas = {}) => `m.producto(${JSON.stringify({ id, name, quantity, location: 'nevera', category: 'Otros', ...mas })})`;
  const poneProductos = (x, ...lista) => x.hace(`await e.aplicar([${lista.map((p) => `e.guardarProducto(${p})`).join()}])`);
  const p = (id) => `e.buscarProducto('${id}')`;

  // ---------- Las pruebas ----------
  const pruebas = [];
  const prueba = (nombre, fn) => pruebas.push([nombre, fn]);

  prueba('2. lo que hace uno aparece en el otro sin recargar', async () => {
    const { ana, luis, casa } = await pareja();
    const enLuis = (codigo) => luis.cuando(codigo);
    const seVe = async (donde, texto) => { await luis.js(`location.hash = '${donde}'`); await luis.cuando(`document.querySelector('#app main').innerText.includes(${JSON.stringify(texto)})`, `no se ve «${texto}» en ${donde}`); };
    await luis.js("window.sinRecargar = 1; location.hash = 'nevera'");
    await poneProductos(ana, P1('p1', 'Leche', 5, { price: 5, priceUnits: 5 }), P1('p2', 'Queso', 2, { category: 'Lácteos' }));
    await seVe('nevera', 'Leche'); // añadir
    await ana.hace(`await a.gastarUnidades(${p('p1')}, 2)`);
    await enLuis(`${p('p1')}?.quantity === 3`);
    await ana.hace(`const x = ${p('p1')}; await e.aplicar([e.guardarProducto({ ...x, name: 'Leche entera', price: 6 })])`);
    await seVe('nevera', 'Leche entera'); // editar
    await luis.hace(`const x = ${p('p2')}; await e.aplicar([e.guardarProducto({ ...x, image: '${FOTO('A')}' })])`);
    await ana.cuando(`${p('p2')}?.image === '${FOTO('A')}'`, 'no llega la foto');
    await ana.hace(`const x = ${p('p2')}; await e.aplicar([e.guardarProducto({ ...x, image: '${FOTO('B')}' })])`);
    await enLuis(`${p('p2')}?.image === '${FOTO('B')}'`);
    await ana.hace("await a.apuntar([{ name: 'pan' }])");
    await ana.hace(`await a.ponerEnLista(${p('p1')})`);
    await seVe('lista', 'Pan'); // lista
    await luis.cuando('e.productos().filter(m.enLista).length === 2');
    await luis.hace("for (const x of e.productos().filter(m.enLista)) await a.tachar(x)");
    await ana.cuando("a.tachados().length === 2"); // tachar
    await ana.hace("await a.guardarTachados({ name: 'Mercado' })"); // guardar una compra
    await enLuis("e.compras().length === 1 && e.productos().find((x) => x.name === 'Pan')?.quantity === 1");
    await seVe('gastos', 'Mercado'); // gastos
    await ana.hace(`const x = ${p('p2')}; const { nuevoId } = m; await e.aplicar([e.guardarProducto(m.gastar(x, 1)), e.guardar('bajas', { id: nuevoId(), date: '2026-12-30', productId: x.id, name: x.name, qty: 1, price: 1 })])`);
    await enLuis(`e.bajas().length === 1 && ${p('p2')}.quantity === 1`); // tirar
    await ana.hace("window.volver = await e.aplicar([e.borrar('productos', 'p2')])");
    await enLuis(`!${p('p2')}`); // borrar
    que(!(await zona(casa, 'fotos')).length, 'la foto del producto borrado sigue en el servidor');
    await ana.hace('await e.aplicar(window.volver, { deshacer: true })');
    await enLuis(`${p('p2')}?.image === '${FOTO('B')}'`); // deshacer, con su foto
    await ana.hace("const o = (await import('./js/pantallas/lista.js')).ordenPasillos().reverse(); await e.ponerAjuste('pasillos', o, { refrescar: true })");
    await enLuis("e.ajuste('pasillos')?.length > 3"); // pasillos
    await ana.hace("await e.ponerAjuste('tema', 'oscuro')");
    que(await luis.js('return window.sinRecargar === 1'), 'Luis ha recargado');
    await iguales(casa, [ana, luis]);
    que((await luis.hace("return e.ajuste('tema', 'auto')")) === 'auto', 'se comparte el tema');
    const copia = await ana.hace("return JSON.stringify((await import('./js/datos/copia.js')).crearCopia())");
    que(!/hechos|"foto"|marca/.test(copia), 'las marcas salen en la copia');
    await luis.js("location.hash = 'opciones'");
    await espera(200);
    const texto = await luis.js("return document.querySelector('#app main').innerText");
    que(texto.includes('no se puede importar') && !texto.includes('Traer los datos') && !texto.includes('solo están en este') && texto.includes('Al día'), `Opciones dice: ${texto.slice(0, 400)}`);
    await luis.foto('20-opciones-en-casa');
  });

  prueba('2b. con el formulario abierto llega un cambio: no se pierde lo escrito ni el cambio', async () => {
    const { ana, luis, casa } = await pareja();
    await poneProductos(ana, P1('p1', 'Leche', 5));
    await luis.cuando(`${p('p1')}?.quantity === 5`);
    await luis.hace(`const f = await import('./js/dialogos/producto.js'); f.abrirFormulario(${p('p1')})`);
    await luis.js("const i = document.querySelector('dialog[open] input[type=text], dialog[open] input:not([type])'); i.value = 'Leche fresca'; i.dispatchEvent(new Event('input', { bubbles: true }));");
    await ana.hace(`await a.gastarUnidades(${p('p1')}, 2)`);
    await luis.cuando(`${p('p1')}?.quantity === 3`);
    que(await luis.js("return document.querySelector('dialog[open] input[type=text], dialog[open] input:not([type])').value === 'Leche fresca'"), 'se ha perdido lo escrito');
    await luis.toca('Guardar');
    await luis.cuando(`${p('p1')}?.name === 'Leche fresca'`);
    await ana.cuando(`${p('p1')}?.name === 'Leche fresca'`);
    await iguales(casa, [ana, luis]);
    que((await ana.cantidad('p1')) === 3, `quedan ${await ana.cantidad('p1')}`);
  });

  prueba('3. los dos sin conexión: 5 −1 −2 = 2; y 1 −1 −1 = 0', async () => {
    const { ana, luis, casa } = await pareja();
    await poneProductos(ana, P1('p5', 'Cinco', 5), P1('p1', 'Uno', 1));
    await luis.cuando(`${p('p5')}`);
    await ana.alDia();
    await Promise.all([ana.sinRed(true), luis.sinRed(true)]);
    await ana.hace(`await a.gastarUnidades(${p('p5')}, 1); await a.gastarUnidades(${p('p1')}, 1)`);
    await luis.hace(`await a.gastarUnidades(${p('p5')}, 2); await a.gastarUnidades(${p('p1')}, 1)`);
    que((await ana.cantidad('p5')) === 4 && (await luis.cantidad('p5')) === 3, 'sin conexión no se ve el cambio');
    que((await ana.hace('return s.comoVa()')) === 'Sin conexión: 2 cambios por enviar', await ana.hace('return s.comoVa()'));
    await Promise.all([ana.sinRed(false), luis.sinRed(false)]);
    await iguales(casa, [ana, luis]);
    for (const x of [ana, luis]) que((await x.cantidad('p5')) === 2 && (await x.cantidad('p1')) === 0, `${x.nombre}: ${await x.cantidad('p5')} y ${await x.cantidad('p1')}`);
  });

  prueba('4. uno borra un producto y el otro, sin conexión, guarda una compra con él y dos más', async () => {
    const { ana, luis, casa } = await pareja();
    await poneProductos(ana, ...['Leche', 'Pan', 'Huevos'].map((x, i) => P1(`p${i}`, x, 1, { onList: true, ticked: true, price: 2 })));
    await luis.cuando('a.tachados().length === 3');
    await luis.sinRed(true);
    await ana.hace("await e.aplicar([e.borrar('productos', 'p0')])");
    await ana.alDia();
    await luis.hace('await a.guardarTachados({})');
    await luis.sinRed(false);
    await luis.ve('«Leche» se ha borrado en la casa. Tu cambio en ese producto no se ha guardado.');
    await luis.foto('21-borrado-en-la-casa');
    await luis.quitarAvisos();
    await iguales(casa, [ana, luis]);
    const s = await servidor(casa);
    que(s.compras.length === 1 && s.compras[0].lines.length === 3, 'la compra no está entera');
    que(s.productos.map((x) => `${x.name}${x.quantity}`).sort().join() === 'Huevos2,Pan2', JSON.stringify(s.productos.map((x) => [x.name, x.quantity])));
  });

  const perdida = async (web) => {
    const ana = await movil('Ana', { web });
    const casa = await crear(ana);
    await poneProductos(ana, P1('p1', 'Leche', 5));
    await ana.alDia();
    ana.linea.poner('sorda');
    await ana.hace(`await a.sumarUnidades(${p('p1')}, 1)`);
    for (let i = 0; !ana.linea.perdidas && i < 100; i++) await espera(50);
    que(ana.linea.perdidas, 'no se ha perdido ninguna respuesta');
    ana.linea.poner('bien');
    await ana.hace('dispatchEvent(new Event("online"))');
    await ana.alDia(40000);
    return { casa, ana, hay: (await zona(casa, 'productos'))[0].quantity };
  };
  prueba('5. respuesta perdida: no se suma dos veces', async () => {
    const { hay, casa, ana } = await perdida(WEB);
    que(hay === 6, `había 5, se suma 1 y quedan ${hay}`);
    await iguales(casa, [ana]);
  });
  prueba('5b. la misma, quitando la marca: tiene que salir de más', async () => {
    const COMPRUEBA = 'if (ya)';
    servir(join(carpeta, 'web'), P.sinMarca, (ruta, x) => {
      if (ruta !== '/js/datos/casa.js') return x;
      if (!x.toString().includes(COMPRUEBA)) throw new Error('la marca ya no se comprueba ahí');
      return Buffer.from(x.toString().replace(COMPRUEBA, 'if (false)'));
    });
    const { hay } = await perdida(`http://localhost:${P.sinMarca}/`);
    que(hay > 6, `sin la marca también sale ${hay}: la prueba 5 no demuestra nada`);
    console.log(`        (sin la marca quedan ${hay} en vez de 6)`);
  });

  prueba('6. cerrar con cambios pendientes, abrir sin conexión y luego con ella', async () => {
    const { ana, luis, casa } = await pareja();
    await poneProductos(ana, ...Array.from({ length: 8 }, (_, i) => P1(`p${i}`, `Cosa ${i}`, 3)));
    await luis.cuando('e.productos().length === 8');
    await ana.alDia();
    await ana.sinRed(true);
    await ana.hace(`await a.gastarUnidades(${p('p1')}, 1); await e.aplicar([e.guardarProducto(${P1('nuevo', 'Nuevo', 1, { image: FOTO('C') })})])`);
    const antes = canon(await ana.datos());
    await ana.recarga();
    await ana.cuando('e.productos().length === 9', 'sin conexión faltan productos');
    await ana.recarga();
    // A los 10 segundos sin conexión, Firebase da una respuesta vacía de su memoria: no hay que hacerle caso.
    await espera(13000);
    que(canon(await ana.datos()) === antes, 'abrir sin conexión ha cambiado los datos');
    que((await ana.hace('return s.comoVa()')) === 'Sin conexión: 2 cambios por enviar', await ana.hace('return s.comoVa()'));
    await ana.sinRed(false);
    await iguales(casa, [ana, luis], 40000);
    que((await luis.cantidad('p1')) === 2 && (await luis.cantidad('nuevo')) === 1, 'no han llegado');
  });

  // ---------- 7. Al azar ----------
  const azar = (semilla) => async () => {
    let z = semilla * 2654435761;
    const r = (max) => { z = (Math.imul(z ^ (z >>> 15), 2246822519) + 0x9e3779b9) | 0; return ((z ^ (z >>> 13)) >>> 0) % max; };
    const { ana, luis, casa } = await pareja();
    await poneProductos(ana, P1('cuenta', 'Contador', 500), ...Array.from({ length: 6 }, (_, i) => P1(`p${i}`, `Cosa ${i}`, 4)));
    await luis.cuando("e.productos().length === 7");
    let esperado = 500;
    const compras = [];
    const deshechas = new Set(); // al deshacer una compra, quitarla es lo correcto
    let cortes = 0;
    const hacer = {
      sumar: (id) => `const x = ${p(id)}; if (x) await e.aplicar([e.guardarProducto(m.sumar(x, ${1 + r(3)}))]);`,
      gastar: (id) => `const x = ${p(id)}; if (x) await e.aplicar([e.cambiarProducto(x.id, m.gastar(x, ${1 + r(3)}))]);`,
      nombre: (id) => `const x = ${p(id)}; if (x) await e.aplicar([e.guardarProducto({ ...x, name: 'N${r(99)}', price: ${r(9) + 1}, category: 'Cat ${r(4)}' })]);`,
      foto: (id) => `const x = ${p(id)}; if (x) await e.aplicar([e.guardarProducto({ ...x, image: ${r(4) ? `'${FOTO('ABCDEFG'[r(7)], 200)}'` : 'undefined'} })]);`,
      lista: (id) => `const x = ${p(id)}; if (x) await e.aplicar([e.guardarProducto(m.enLista(x) ? { ...x, ticked: !x.ticked } : m.ponerEnLista(x))]);`,
      abrir: (id) => `const x = ${p(id)}; if (x && m.cerradas(x)) await e.aplicar([e.guardarProducto(m.abrir(x, 4))]);`,
      mover: (id) => `const x = ${p(id)}; if (x && m.cerradas(x) && x.location === 'nevera') { const { origen, destino } = m.mover(x, m.gemelo(x, 'despensa'), 1); await e.aplicar([e.cambiarProducto(x.id, origen), e.guardarProducto(destino)]); }`,
      borrar: (id) => `if (${p(id)}) await e.aplicar([e.borrar('productos', '${id}')]);`,
      volver: (id) => `if (!${p(id)}) await e.aplicar([e.guardarProducto(${P1(id, 'Otra vez', 2)})]);`,
      compra: (id) => { compras.push(`c${compras.length}`); return `const x = ${p(id)}; await e.aplicar([...(x ? [e.guardarProducto(m.sumar(x, 2))] : []), e.guardar('compras', { id: '${compras.at(-1)}', date: '2026-12-30', source: 'lista', lines: [{ name: 'Cosa', qty: 2, price: 1 }] })]);`; },
      corregir: () => `const c = e.compras()[${r(5)}]; if (c) await e.aplicar([e.guardar('compras', { ...c, name: 'Tienda ${r(9)}' })]);`,
      tirar: (id) => `const x = ${p(id)}; if (x?.quantity) await e.aplicar([e.guardarProducto(m.gastar(x, 1)), e.guardar('bajas', { id: m.nuevoId(), date: '2026-12-30', name: x.name, qty: 1, price: 1 })]);`,
      deshacer: () => 'if (window.ultimo) { const u = window.ultimo; window.ultimo = null; await e.aplicar(u, { deshacer: true }); return u.filter((c) => c.almacen === "compras" && !c.valor).map((c) => c.id); }',
      pasillos: () => `await e.ponerAjuste('pasillos', ['${'abcdefgh'[r(8)]}', '${'abcdefgh'[r(8)]}'], { refrescar: true });`,
      contar: () => { const d = r(2) ? 1 + r(3) : -1 - r(3); esperado += d; return `const x = ${p('cuenta')}; await e.aplicar([e.guardarProducto({ ...x, quantity: x.quantity + ${d} })]);`; },
    };
    const tipos = [...Object.keys(hacer), 'contar', 'contar', 'gastar', 'sumar', 'compra'];
    for (let i = 0; i < 100; i++) {
      const x = r(2) ? ana : luis;
      const tipo = tipos[r(tipos.length)];
      const codigo = hacer[tipo](`p${r(6)}`);
      // El contador y las compras no pueden fallar aquí; lo demás puede ser rechazado con razón.
      const guarda = ['contar', 'compra'].includes(tipo) ? codigo : `try { ${codigo} } catch (f) { if (!(f instanceof e.Rechazo)) throw f; }`;
      const quitadas = await x.hace(['deshacer', 'contar', 'pasillos'].includes(tipo) ? guarda : guarda.replace('await e.aplicar(', 'window.ultimo = await e.aplicar('));
      quitadas?.forEach((id) => deshechas.add(id));
      if (r(100) < 22) {
        cortes++;
        const y = r(2) ? ana : luis;
        const cual = ['bien', 'bien', 'caida', 'sorda', 'sorda'][r(5)];
        y.linea.poner(cual);
        if (cual === 'bien') await y.js('dispatchEvent(new Event("online"))');
      }
      if (r(100) < 4) { await x.recarga(); await x.cuando('e.productos().length'); }
      if (r(3) === 0) await espera(r(250));
    }
    const perdidas = ana.linea.perdidas + luis.linea.perdidas;
    for (const x of [ana, luis]) { x.linea.poner('bien'); await x.js('dispatchEvent(new Event("online"))'); }
    await iguales(casa, [ana, luis], 90000);
    const s = await servidor(casa);
    const hay = s.productos.find((x) => x.id === 'cuenta').quantity;
    que(hay === esperado, `el contador debía ser ${esperado} y es ${hay}`);
    const estan = s.compras.map((c) => c.id);
    const faltan = compras.filter((id) => !estan.includes(id) && !deshechas.has(id));
    que(!faltan.length && new Set(estan).size === estan.length, `faltan las compras ${faltan}`);
    que(s.productos.every((x) => x.quantity >= 0), 'hay cantidades negativas');
    console.log(`        (semilla ${semilla}: ${cortes} cambios de red, ${perdidas} respuestas perdidas, contador ${hay}, ${compras.length} compras, ${deshechas.size} deshechas)`);
  };
  for (const semilla of (process.env.SEMILLAS ?? '1,2,3').split(',')) prueba(`7. al azar, 100 cambios, semilla ${semilla}`, azar(Number(semilla)));

  // ---------- 8, 9 y 10 ----------
  const MIO = `await e.aplicar([e.guardarProducto(${P1('mio', 'Lo mío', 2, { image: FOTO('M') })}), e.guardar('compras', { id: 'cm', date: '2026-12-01', source: 'lista', lines: [{ name: 'Algo', qty: 1, price: 3 }] })]);
    await e.ponerAjuste('pasillos', ['frio']); await e.ponerAjuste('tema', 'claro');`;
  prueba('8. entrar, cambiar y salir: lo mío, igual que antes', async () => {
    const [ana, luis] = await Promise.all([movil('Ana'), movil('Luis', { antes: MIO })]);
    const antes = await luis.loMio();
    await crear(ana);
    await entrar(luis, ana);
    que(!(await luis.hace('return e.productos().length')), 'lo mío se ha mezclado con la casa');
    await poneProductos(luis, P1('mio', 'El mismo identificador', 9), P1('otro', 'Otro', 1));
    await luis.hace("await e.ponerAjuste('tema', 'oscuro'); await e.ponerAjuste('pasillos', ['x'], { refrescar: true })");
    await luis.alDia();
    que((await luis.loMio()) === antes, 'dentro de la casa se ha tocado lo mío');
    await luis.hace('await s.salir()');
    await luis.cuando('!e.casaActual()');
    await luis.cuando("e.productos().length === 1 && e.buscarProducto('mio').name === 'Lo mío'");
    await espera(300);
    que((await luis.loMio()) === antes, 'al salir, lo mío no es igual');
    que((await luis.bases()).join() === 'comprapp', `quedan ${await luis.bases()}`);
    que(!(await luis.texto()).includes('Ya no estás'), 'le avisa de que le han quitado');
  });
  prueba('8b. me quitan mientras estoy sin conexión', async () => {
    const [ana, luis] = await Promise.all([movil('Ana'), movil('Luis', { antes: MIO })]);
    const antes = await luis.loMio();
    await crear(ana);
    await entrar(luis, ana);
    await luis.sinRed(true);
    await poneProductos(luis, P1('sin-enviar', 'Sin enviar', 1));
    await luis.recarga();
    await ana.hace("const { casa, uid } = n.estadoNube(); await n.quitar(casa.miembros.find((x) => x !== uid))");
    que((await luis.hace('return e.productos().length')) === 1, 'sin conexión debería seguir viendo la casa');
    await luis.sinRed(false);
    await luis.ve('Ya no estás en esta casa', { ms: 30000 });
    await luis.ve('1 cambio sin enviar');
    await luis.cuando('!e.casaActual()');
    await espera(300);
    que((await luis.loMio()) === antes, 'lo mío no es igual');
    que((await luis.bases()).join() === 'comprapp', `quedan ${await luis.bases()}`);
  });
  prueba('8c. cerrar sesión y volver a entrar', async () => {
    const ana = await movil('Ana', { antes: MIO });
    const antes = await ana.loMio();
    const casa = await crear(ana);
    await poneProductos(ana, P1('c1', 'De la casa', 1));
    await ana.alDia();
    await ana.hace('await s.cerrarSesion()');
    que((await ana.loMio()) === antes && (await ana.bases()).join() === 'comprapp', 'lo mío no ha vuelto');
    await ana.hace(`await n.entrar('${ana.correo}', 'inventada-1')`);
    await ana.cuando(`${p('c1')}?.quantity === 1`);
    await iguales(casa, [ana]);
  });

  prueba('8d. la sesión se cierra sola con cambios sin enviar: siguen ahí y salen al volver a entrar', async () => {
    const ana = await movil('Ana');
    const casa = await crear(ana);
    await poneProductos(ana, P1('p1', 'Leche', 5));
    await ana.alDia();
    ana.linea.poner('caida');
    await ana.hace(`await a.gastarUnidades(${p('p1')}, 2)`);
    await ana.hace('await n.cerrarSesion()'); // como si la cerrara Firebase: la app no lo ha pedido
    await ana.recarga();
    await ana.cuando("s.comoVa().startsWith('1 cambio por enviar. Entra en tu cuenta')");
    que((await ana.cantidad('p1')) === 3, 'se ha perdido el cambio');
    ana.linea.poner('bien');
    await ana.hace(`await n.entrar('${ana.correo}', 'inventada-1')`);
    await iguales(casa, [ana], 40000);
    que((await ana.cantidad('p1')) === 3, 'no cuadra al volver');
  });

  prueba('9. empezar con lo de este móvil (20 productos y 3 fotos), con un corte a la mitad', async () => {
    const lista = Array.from({ length: 20 }, (_, i) => P1(`p${i}`, `Cosa ${i}`, i + 1, { category: `Cat ${i % 3}`, ...(i % 7 === 0 && { image: FOTO('XYZ'[i / 7], 60000) }) }));
    const [ana, luis] = await Promise.all([movil('Ana', { antes: `await e.aplicar([${lista.map((x) => `e.guardarProducto(${x})`).join()}, e.guardar('compras', { id: 'c1', date: '2026-12-01', source: 'lista', lines: [{ name: 'Algo', qty: 1, price: 3 }] })])` }), movil('Luis')]);
    const antes = await ana.loMio();
    const suyo = canon(await ana.datos());
    const casa = await crear(ana, true);
    for (let i = 0; (await zona(casa, 'productos')).length < 8 && i < 400; i++) await espera(5);
    ana.linea.poner('caida');
    const van = (await zona(casa, 'productos')).length;
    que(van >= 8 && van < 20, `el corte no ha caído a la mitad: ${van}`);
    const dice = await ana.hace('return s.comoVa()');
    que(/\d+ cambio/.test(dice), dice);
    await ana.recarga();
    await ana.cuando('e.productos().length === 20');
    ana.linea.poner('bien');
    await ana.hace('dispatchEvent(new Event("online"))');
    await iguales(casa, [ana], 60000);
    que(canon(await servidor(casa)) === suyo, 'en la casa no está lo mismo que había');
    que((await zona(casa, 'fotos')).length === 3, 'no hay 3 fotos');
    await entrar(luis, ana);
    await luis.cuando("e.productos().filter((x) => x.image).length === 3", 'no llegan las fotos');
    await iguales(casa, [ana, luis]);
    que((await ana.loMio()) === antes, 'lo mío ha cambiado');
    console.log(`        (cortado con ${van} de 20; «${dice}»)`);
  });

  /**
   * Documentos que ha leído y escrito un móvil desde una marca. Cada versión de un documento cuenta una vez: al cambiar uno,
   * el simulador reenvía toda la lista por la misma escucha, y el servicio de verdad cobra solo el que cambia.
   */
  const cuenta = (x, desde) => {
    const suyas = contadas.slice(desde).filter((c) => c.nombre === x.nombre);
    const vistos = new Set();
    const r = suyas.reduce((t, c) => {
      if (c.url.includes(':commit')) t.escritas += (JSON.parse(c.envio).writes ?? []).length;
      else if (c.url.includes(':batchGet')) t.leidas += (c.respuesta().match(/"found"|"missing"/g) ?? []).length;
      else {
        t.consultas += (c.envio.match(/addTarget/g) ?? []).length;
        for (const [, nombre, version] of c.respuesta().matchAll(/"documentChange":[^]*?"name":\s*"([^"]+)"[^]*?"updateTime":\s*"([^"]+)"/g)) vistos.add(nombre + version);
      }
      return t;
    }, { leidas: 0, escritas: 0, consultas: 0 });
    r.leidas += vistos.size;
    return r;
  };
  prueba('10. lecturas y escrituras con 100 productos', async () => {
    const { ana, luis, casa } = await pareja();
    await ana.hace(`for (let i = 0; i < 4; i++) await e.aplicar(Array.from({ length: 25 }, (_, j) => e.guardarProducto(m.producto({ id: 'p' + (i * 25 + j), name: 'Cosa ' + (i * 25 + j), quantity: 5, location: 'nevera', category: 'Otros' }))))`);
    await iguales(casa, [ana, luis]);
    let desde = contadas.length;
    await luis.recarga();
    await luis.alDia();
    await espera(500);
    console.log(`        (abrir la app con 100 productos: ${JSON.stringify(cuenta(luis, desde))})`);
    const abrir = cuenta(luis, desde);
    que(abrir.leidas >= 100 && abrir.leidas < 110 && !abrir.escritas, 'no cuadra');
    // Lo que se está escuchando sigue en la misma respuesta: se cuenta lo que crece.
    const total = (x) => cuenta(x, 0);
    const [a0, l0] = [total(ana), total(luis)];
    await luis.hace(`await a.gastarUnidades(${p('p3')}, 1)`);
    await ana.cuando(`${p('p3')}.quantity === 4`);
    await luis.alDia();
    await espera(500);
    const [a1, l1] = [total(ana), total(luis)];
    console.log(`        (gastar una unidad: quien la gasta, ${l1.leidas - l0.leidas} lecturas y ${l1.escritas - l0.escritas} escritura; el otro móvil, ${a1.leidas - a0.leidas} lectura)`);
    que(l1.escritas - l0.escritas === 1 && l1.leidas - l0.leidas <= 2 && a1.leidas - a0.leidas === 1, 'lee o escribe de más');
    que(l1.consultas === l0.consultas && a1.consultas === a0.consultas, 'vuelve a pedir la lista entera');
  });

  // ---------- Lo demás que pide el encargo ----------
  prueba('un cambio que el servidor no acepta se aparta y los demás siguen', async () => {
    const { ana, luis, casa } = await pareja();
    await poneProductos(ana, P1('p1', 'Leche', 5));
    await ana.alDia();
    await ana.sinRed(true);
    await ana.hace(`await e.aplicar([e.guardarProducto({ ...${p('p1')}, name: 'L'.repeat(301) })]); await e.aplicar([e.guardarProducto(${P1('p2', 'Pan', 2)})])`);
    await ana.sinRed(false);
    await ana.ve('no ha aceptado un cambio');
    await ana.quitarAvisos();
    await iguales(casa, [ana, luis]);
    que((await ana.hace(`return ${p('p1')}.name`)) === 'Leche' && (await luis.cantidad('p2')) === 2, 'no se ha recuperado');
  });
  prueba('límite gratuito agotado: espera, lo dice y luego sale', async () => {
    const ana = await movil('Ana');
    const casa = await crear(ana);
    await poneProductos(ana, P1('p1', 'Leche', 5));
    await ana.alDia();
    ana.linea.poner('agotada');
    await ana.hace(`await a.gastarUnidades(${p('p1')}, 1)`);
    await ana.cuando("/por enviar/.test(s.comoVa())", 'no dice que espera', 25000);
    const dice = await ana.hace('return s.comoVa()');
    ana.linea.poner('bien');
    await iguales(casa, [ana], 60000);
    que((await zona(casa, 'productos'))[0].quantity === 4, 'no cuadra');
    que(dice.includes('límite gratuito'), `dice «${dice}»`);
  });
  prueba('una foto demasiado grande no se comparte, y lo dice', async () => {
    const ana = await movil('Ana');
    const casa = await crear(ana);
    await poneProductos(ana, P1('p1', 'Leche', 5, { image: FOTO('A') }));
    await ana.hace(`await e.aplicar([e.guardarProducto({ ...${p('p1')}, quantity: 7, image: 'data:image/png;base64,' + 'A'.repeat(700000) })])`);
    await ana.ve('pesa demasiado');
    await iguales(casa, [ana]);
    const s = await servidor(casa);
    que(s.productos[0].quantity === 7 && s.productos[0].image === FOTO('A'), 'no se ha guardado el resto');
  });
  prueba('dos ventanas en el mismo móvil: un solo emisor y no se cuenta dos veces', async () => {
    const { ana, luis, casa } = await pareja();
    await poneProductos(ana, P1('p1', 'Leche', 50));
    await luis.cuando(`${p('p1')}`);
    const otra = await ana.nav.pestana(`${WEB}#nevera`);
    const enOtra = (codigo) => otra.js(`${MODULOS} ${codigo}`);
    await espera(800);
    for (let i = 0; i < 5; i++) {
      await ana.hace(`await a.gastarUnidades(${p('p1')}, 1)`);
      await enOtra(`await a.gastarUnidades(${p('p1')}, 2)`);
    }
    await luis.cuando(`${p('p1')}.quantity === 35`);
    await enOtra("await e.aplicar([e.borrar('productos', 'p1')])");
    await luis.cuando(`!${p('p1')}`);
    await ana.cuando(`!${p('p1')}`, 'la otra ventana no se entera');
    await ana.hace('await n.pasarCargo((n.estadoNube().casa.miembros).find((x) => x !== n.estadoNube().uid))');
    await espera(300);
    await ana.hace('await s.salir()');
    await espera(1500);
    que(!(await ana.hace('return e.casaActual()')) && !(await enOtra('return e.casaActual()')), 'una ventana se ha quedado en la casa');
    que((await ana.bases()).join() === 'comprapp', `quedan ${await ana.bases()}`);
  });
  prueba('comprobar.html deja las categorías y los pasillos como estaban; borrar la casa quita también las fotos', async () => {
    const { ana, luis, casa } = await pareja();
    const eva = await movil('Eva');
    await poneProductos(ana, P1('p1', 'Leche', 5, { image: FOTO('A') }), P1('p2', 'Pan', 1, { category: 'Horno' }));
    await ana.hace("await e.ponerAjuste('pasillos', ['frio', 'pan'], { refrescar: true })");
    await iguales(casa, [ana, luis]);
    const antes = JSON.stringify((await listar(`casas/${casa}/ajustes`)).map((d) => d.fields));
    const suyos = canon(await ana.datos());
    for (const [x, sale] of [[luis, 'Permitido'], [eva, 'Bloqueado']]) {
      const c = await x.nav.pestana(`${WEB}comprobar.html`);
      await c.ve(x === luis ? casa : 'no estás en ninguna casa');
      if (x === luis) { await c.toca('Preparar mi casa'); await c.ve('Tu casa está preparada'); }
      await c.js(`document.querySelector('#probar input').value = '${casa}'`);
      await c.toca('Probar');
      await c.ve('Prueba terminada', { ms: 45000 });
      const filas = await c.js("return [...document.querySelectorAll('#resultados li')].map((l) => [l.firstChild.textContent, l.querySelector('b').textContent])");
      que(filas.length === 27 && filas.every(([, y]) => y === sale), JSON.stringify(filas.filter(([, y]) => y !== sale)));
      if (x === luis) { await c.toca('Limpiar'); await c.ve('Datos inventados borrados'); }
      que(JSON.stringify((await listar(`casas/${casa}/ajustes`)).map((d) => d.fields)) === antes, `${x.nombre} ha cambiado los ajustes`);
    }
    await ana.cuando('e.productos().length === 2');
    que(canon(await ana.datos()) === suyos, 'algo de la casa ha cambiado');
    que((await zona(casa, 'fotos')).length === 1, 'falta la foto');
    await ana.hace('await s.borrarCasa()');
    for (const z of ['productos', 'fotos', 'compras', 'bajas', 'ajustes']) que(!(await zona(casa, z)).length, `queda ${z}`);
    await luis.ve('Ya no estás en esta casa');
    await ana.cuando('!e.casaActual()');
  });

  // ---------- Guardar despacio, unidades de más y wifi sin internet ----------
  prueba('11. guardar tarda: el botón lo dice, y añadirlo otra vez pregunta', async () => {
    const ana = await movil('Ana');
    // Otra conexión ocupa la base de datos hasta que se la suelta.
    await ana.js(`const bd = await new Promise((ok) => { const q = indexedDB.open('comprapp'); q.onsuccess = () => ok(q.result); });
      const s = bd.transaction([...bd.objectStoreNames], 'readwrite').objectStore('ajustes');
      const sigue = () => { if (!window.soltar) s.get('nada').onsuccess = sigue; else bd.close(); }; sigue();`);
    const abre = () => ana.hace(`(await import('./js/dialogos/producto.js')).abrirFormulario(null, { name: 'Prueba 2', location: 'nevera' });
      document.querySelector('dialog[open]').dispatchEvent(new Event('input'));`);
    const boton = "document.querySelector('dialog[open] [form=form-producto]')";
    await abre();
    await ana.toca('Guardar');
    que(await ana.js(`return ${boton}.disabled && ${boton}.textContent === 'Guardando…'`), 'el botón no dice que está guardando');
    await ana.js(`${boton}.click(); document.querySelector('#form-producto').requestSubmit()`);
    await ana.foto('30-guardando');
    await ana.toca('Cancelar');
    que(!(await ana.js("return !!document.querySelector('dialog[open]')")), 'al cerrar dice que se pierde');
    await abre();
    await ana.toca('Guardar');
    await espera(300);
    await ana.js('window.soltar = true');
    await ana.ve('Ya tienes «Prueba 2» aquí');
    que((await ana.hace('return e.productos().length')) === 1, 'hay dos');
    await ana.js("[...document.querySelectorAll('.fila-elegir')].find((b) => b.innerText.includes('Sumar')).click()");
    await ana.cuando("!document.querySelector('dialog[open]')");
    que((await ana.hace('return e.productos().map((x) => x.quantity).join()')) === '2', 'no ha sumado');
  });

  const mueve = (id, n) => `await a.moverUnidades(${p(id)}, 'congelador', ${n});`;
  /** Ana y Luis, sin conexión, hacen cada uno lo suyo con 5 de Leche. Primero llega lo de primero y luego lo del otro. */
  const choque = async (deAna, deLuis, primero, { cantidad = 5, antes = '', linea = 'bien' } = {}) => {
    const { ana, luis, casa } = await pareja();
    await poneProductos(ana, P1('p1', 'Leche', cantidad));
    if (antes) { await ana.hace(antes); await ana.alDia(); }
    await iguales(casa, [ana, luis]);
    await Promise.all([ana.sinRed(true), luis.sinRed(true)]);
    await ana.hace(deAna);
    await luis.hace(deLuis);
    const [uno, otro] = primero === 'ana' ? [ana, luis] : [luis, ana];
    await uno.sinRed(false);
    await uno.alDia(40000);
    otro.linea.poner(linea);
    await otro.sinRed(false);
    if (linea === 'sorda') {
      for (let i = 0; !otro.linea.perdidas && i < 200; i++) await espera(50);
      que(otro.linea.perdidas, 'no se ha perdido ninguna respuesta');
      otro.linea.poner('bien');
      await otro.js('dispatchEvent(new Event("online"))');
    }
    await iguales(casa, [ana, luis], 40000);
    await espera(500);
    return { uno, otro, casa };
  };
  const avisosDe = (x) => x.js("return [...document.querySelectorAll('dialog[open]')].map((d) => d.querySelector('.texto')?.innerText ?? '')");
  const avisaSolo = async ({ uno, otro }, texto) => {
    que(JSON.stringify(await avisosDe(otro)) === JSON.stringify([texto]), `dice ${JSON.stringify(await avisosDe(otro))}`);
    que(!(await avisosDe(uno)).length, `avisa también el primero: ${JSON.stringify(await avisosDe(uno))}`);
  };
  const GASTADAS = 'Leche: en Congelador pone 5, pero puede que queden 3. Alguien gastó 2 mientras las movías. Míralo y corrígelo si hace falta.';
  prueba('12. llega el gasto y luego el movimiento: avisa hasta tocar «Entendido»', async () => {
    const r = await choque(mueve('p1', 5), `await a.gastarUnidades(${p('p1')}, 2)`, 'luis');
    await avisaSolo(r, GASTADAS);
    await r.otro.foto('31-unidades-de-mas');
    await r.otro.quitarAvisos();
    await espera(300);
    await avisaSolo(r, GASTADAS); // cerrarlo de otra forma no vale
    await r.otro.recarga();
    await r.otro.ve(GASTADAS);
    await r.otro.toca('Entendido');
    await espera(300);
    que(!(await avisosDe(r.otro)).length, 'sigue ahí');
    await r.otro.recarga();
    await r.otro.alDia();
    que(!(await r.otro.texto()).includes('Leche: en'), 'vuelve a salir después de «Entendido»');
  });
  prueba('12b. llega el movimiento, el origen se borra, y luego el gasto', async () => {
    const r = await choque(mueve('p1', 5), `await a.gastarUnidades(${p('p1')}, 2)`, 'ana');
    await avisaSolo(r, 'Leche: en Congelador pone 5, pero puede que queden 3. Gastaste 2 mientras alguien las movía. Míralo y corrígelo si hace falta.');
  });
  prueba('12c. lo mismo si solo se mueve una parte', async () => {
    const r = await choque(mueve('p1', 4), `await a.gastarUnidades(${p('p1')}, 2)`, 'ana');
    await avisaSolo(r, 'Leche: en Congelador pone 4, pero puede que queden 3. Gastaste 1 mientras alguien las movía. Míralo y corrígelo si hace falta.');
  });
  prueba('12d. respuesta perdida: el aviso sale una vez', async () => {
    const r = await choque(mueve('p1', 5), `await a.gastarUnidades(${p('p1')}, 2)`, 'luis', { linea: 'sorda' });
    await avisaSolo(r, GASTADAS);
  });
  prueba('12e. dos gastan la última, aunque antes se moviera alguna: no avisa', async () => {
    const r = await choque(`await a.gastarUnidades(${p('p1')}, 1)`, `await a.gastarUnidades(${p('p1')}, 1)`, 'luis', { cantidad: 3, antes: mueve('p1', 2) });
    que(!(await avisosDe(r.uno)).length && !(await avisosDe(r.otro)).length, `avisa: ${JSON.stringify(await avisosDe(r.otro))}`);
    que((await r.otro.cantidad('p1')) === 0, 'no queda 0');
  });

  prueba('13. wifi sin internet: no dice «Al día», y al abrir no sale «Sin conexión»', async () => {
    const ana = await movil('Ana');
    const casa = await crear(ana);
    await poneProductos(ana, P1('p1', 'Leche', 5));
    await ana.alDia();
    await ana.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('DOMContentLoaded', async () => {
      const s = await import('./js/servicios/sincro.js'); window.dichos = [];
      setInterval(() => { const x = s.comoVa(); if (x !== dichos.at(-1)) dichos.push(x); }, 5); });` });
    await ana.recarga();
    await ana.alDia();
    await espera(2000);
    const dichos = await ana.js('return window.dichos');
    que(!dichos.some((x) => x.includes('Sin conexión')), `al abrir dice ${JSON.stringify(dichos)}`);
    ana.linea.poner('muda');
    const t0 = Date.now();
    await ana.cuando("s.comoVa() === 'Sin conexión. No queda nada por enviar.'", 'no se entera de que no hay internet', 60000);
    que(await ana.js('return navigator.onLine'), 'el navegador ya sabía que no había red: no demuestra nada');
    console.log(`        (al abrir: ${dichos.join(' → ')}; sin internet se nota en ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    await ana.recarga();
    await ana.cuando("s.comoVa().startsWith('Sin conexión')", 'abierta sin internet no lo dice', 40000);
    que((await ana.cantidad('p1')) === 5, 'sin internet se han ido los datos');
    // Vuelve internet: el navegador no avisa, porque el wifi no se ha ido.
    ana.linea.poner('bien');
    await ana.cuando("s.comoVa() === 'Al día'", 'no se entera de que vuelve internet', 60000);
    await iguales(casa, [ana]);
  });

  // ---------- Pasarlas, varias a la vez ----------
  const cola = pruebas.filter(([nombre]) => new RegExp(process.env.SOLO ?? '').test(nombre));
  const total = cola.length;
  const mal = [];
  await Promise.all(Array.from({ length: A_LA_VEZ }, async () => {
    for (let x; (x = cola.shift());) {
      const t0 = Date.now();
      const suyos = [];
      try { await abiertos.run(suyos, x[1]); console.log(`  bien  ${x[0]} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); } catch (e) {
        mal.push(x[0]);
        console.log(`  MAL   ${x[0]}\n        ${e.message}`);
      }
      suyos.forEach((n) => n.cerrar());
    }
  }));
  console.log(`\nDatos: ${total - mal.length} bien, ${mal.length} mal`);
  if (mal.length) process.exit(1);
}
