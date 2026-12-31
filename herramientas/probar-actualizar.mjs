// Pasar de la 1.6, la última sin compartir, a esta, y volver atrás, sin perder nada. La lanza probar-casa.mjs --actualizar.
// La dirección es siempre la misma y lo que cambia es lo que sirve, como en GitHub Pages. Todo inventado.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const PUBLICADA = 'v1.6'; // la última sin compartir. Desde la 1.7 llevan el proyecto definitivo: no poner aquí ninguna de ellas

export async function probarActualizar({ RAIZ, DEMO, servir, carpeta, navegador, prueba, que, espera, poner, confirmarCorreo, enviado, P }) {
  const vieja = join(carpeta, 'publicada');
  mkdirSync(vieja);
  execFileSync('git', ['-C', RAIZ, 'archive', '-o', join(carpeta, 'publicada.tar'), PUBLICADA]);
  execFileSync('tar', ['-xf', 'publicada.tar', '-C', 'publicada'], { cwd: carpeta });

  /** Una web que sirve la publicada, la nueva, la nueva sin Firebase o nada. */
  const web = (puerto, sirve) => {
    const w = { sirve, url: `http://localhost:${puerto}/` };
    servir(RAIZ, puerto, (ruta, x) => {
      if (w.sirve === 'nada' || (w.sirve === 'sin-firebase' && ruta.startsWith('/vendor/firebase/'))) throw new Error('404');
      if (w.sirve === 'publicada') return readFileSync(join(vieja, ruta.endsWith('/') ? `${ruta}index.html` : ruta));
      return ruta === '/js/config.js' ? DEMO : x;
    });
    return w;
  };
  const MODULOS = "const [e, a, m] = await Promise.all(['datos/estado', 'acciones', 'datos/modelo'].map((x) => import('./js/' + x + '.js')));";
  const abrir = async (nombre, w) => {
    const nav = await navegador(nombre);
    const t = await nav.pestana(`${w.url}#opciones`);
    const x = {
      ...t, linea: nav.linea,
      hace: (codigo) => t.js(`${MODULOS} ${codigo}`),
      hasta: async (codigo, porque, ms = 15000) => {
        for (const fin = Date.now() + ms; !(await t.js(codigo).catch(() => false)); await espera(100)) if (Date.now() > fin) throw new Error(`${nombre}: ${porque}`);
      },
      loMio: () => t.js(`const bd = await new Promise((ok, no) => { const p = indexedDB.open('comprapp'); p.onsuccess = () => ok(p.result); p.onerror = no; });
        const tx = bd.transaction([...bd.objectStoreNames]); const r = { version: bd.version };
        for (const s of bd.objectStoreNames) r[s] = await new Promise((ok) => { const p = tx.objectStore(s).getAll(); p.onsuccess = () => ok(p.result); });
        bd.close(); return JSON.stringify(r);`),
      pantalla: () => t.js("return document.querySelector('#app main')?.innerText ?? document.body.innerText"),
      abierta: () => x.hasta("return !!document.querySelector('#app main')?.innerText.includes('Copia de seguridad')", 'no se abre'),
      recarga: async () => { await t.cdp('Page.reload'); await espera(500); await x.abierta(); },
      guardada: () => x.hasta('return !!(await navigator.serviceWorker.getRegistration())?.active', 'no queda guardada para usarla sin conexión'),
      /** Como en el móvil: sale «Hay una versión nueva» y se toca «Actualizar». */
      actualiza: async (aCual) => {
        w.sirve = aCual;
        await t.js('window.antes = true; await (await navigator.serviceWorker.getRegistration()).update();');
        await x.hasta("const b = [...document.querySelectorAll('#mensaje button')].find((y) => y.innerText.trim() === 'Actualizar'); b?.click(); return !!b;", 'no ofrece actualizar');
        await x.hasta('return !window.antes', 'no se recarga');
        await x.abierta();
        const compartir = (await x.pantalla()).includes('Compartir mi casa');
        que(compartir === (aCual === 'nueva'), `tras actualizar a la ${aCual}, no es esa la que se ve`);
      },
    };
    await x.abierta();
    return x;
  };

  const LLENAR = `await e.aplicar([
      e.guardarProducto(m.producto({ id: 'leche', name: 'Leche', quantity: 6, location: 'despensa', category: 'Lácteos', price: 5.4, priceUnits: 6, essential: true, min: 2, ideal: 8, lots: [{ qty: 4, expiry: '2027-02-01' }, { qty: 2, expiry: '2027-03-01', approx: true }], codes: [{ code: '8480000109446' }], aliases: ['LECHE ENT.'], packs: { 'leche ent.': 6 }, image: 'data:image/png;base64,${'A'.repeat(3000)}' })),
      e.guardarProducto(m.producto({ id: 'yogur', name: 'Yogur', quantity: 4, location: 'nevera', category: 'Lácteos', price: 2, priceUnits: 4, typicalDays: 14, typicalFor: 'nevera', openDays: 3, lots: [{ qty: 4, expiry: '2027-01-10' }] })),
      e.guardarProducto(m.producto({ id: 'pan', name: 'Pan de molde', freeText: true, onList: true, listQty: 2 })),
      e.guardarProducto(m.producto({ id: 'arroz', name: 'Arroz', quantity: 1, location: 'despensa', category: 'Pasta', bulk: true, level: 'mitad' })),
      e.guardar('compras', { id: 'c1', date: '2026-12-20', source: 'ticket', name: 'Súper', lines: [{ name: 'Leche', productId: 'leche', qty: 1, price: 5.4, units: 6 }, { name: 'Bolsa', qty: 1, price: 0.15 }, { name: 'Vale', qty: 1, price: -1, discount: true }] }),
      e.guardar('bajas', { id: 'b1', date: '2026-12-21', productId: 'yogur', name: 'Yogur', qty: 1, price: 0.5 }),
    ]);
    await e.ponerAjuste('tema', 'oscuro'); await e.ponerAjuste('ultimaCopia', '2026-12-22');`;
  // Lo de cada día. Con los identificadores contados, dos versiones que hagan lo mismo guardan lo mismo.
  const USAR = `let n = 0; crypto.randomUUID = () => 'id-' + (++n); const p = e.buscarProducto;
    await a.gastarUnidades(p('leche'), 2); await a.sumarUnidades(p('yogur'), 3, { caducidad: '2027-01-20', precio: 1.5 });
    await a.moverUnidades(p('leche'), 'nevera', 1); await a.abrirUnidad(p('yogur')); await a.tirar(p('arroz'));
    await a.apuntar([{ name: 'tomates', qty: 3 }, { name: 'yogur' }]); await a.tachar(p('pan')); await a.tachar(p('yogur'));
    await a.guardarTachados({ fecha: '2026-12-30' }); await a.quitarDeLista(p('leche'));`;
  const OCUPADA = "document.querySelectorAll('dialog[open]').forEach((d) => d.close())";

  const casa = web(P.sinMarca, 'publicada');
  const otra = web(P.sinMarca + 1, 'publicada');
  const rota = web(P.sinMarca + 2, 'sin-firebase');
  const [ana, luis, eva] = await Promise.all([abrir('Ana', casa), abrir('Luis', otra), abrir('Eva', rota)]);
  let antes;

  console.log('\nActualizar y volver atrás');
  await prueba('de la 1.6 a esta: lo guardado sigue idéntico', async () => {
    await ana.guardada();
    await ana.hace(LLENAR);
    await ana.recarga();
    antes = await ana.loMio();
    que(antes.includes('LECHE ENT.') && antes.includes('"b1"') && antes.includes('oscuro'), 'los datos inventados no se han guardado');
    await ana.actualiza('nueva');
    que(await ana.loMio() === antes, 'los datos han cambiado al actualizar');
    que((await ana.pantalla()).includes('3 productos y 1 compra'), 'no se ven los datos');
    const listos = await ana.js("const r = []; for (const c of await caches.keys()) for (const q of await (await caches.open(c)).keys()) r.push(q.url); return r.filter((u) => u.includes('vendor/firebase/')).length + ' en ' + (await caches.keys()).length");
    que(listos === '3 en 1', `Firebase guardado para usar sin conexión: ${listos}`);
  });
  await prueba('sin cuenta: lo de cada día guarda exactamente lo mismo que en la 1.6', async () => {
    await luis.guardada();
    await luis.hace(LLENAR);
    await luis.recarga();
    que(await luis.loMio() === antes, 'los dos no parten de lo mismo');
    await Promise.all([ana, luis].map((x) => x.hace(USAR)));
    const [nueva, publicada] = await Promise.all([ana.loMio(), luis.loMio()]);
    que(nueva !== antes, 'no se ha hecho nada');
    que(nueva === publicada, `no coinciden:\n${nueva.slice(0, 1500)}\n${publicada.slice(0, 1500)}`);
  });
  await prueba('sin cuenta y sin conexión: abre, guarda y sigue ahí al volver a abrir', async () => {
    casa.sirve = 'nada';
    ana.linea.poner('caida');
    await ana.sinRed(true);
    await ana.recarga();
    await ana.hace("await a.sumarUnidades(e.buscarProducto('arroz') ?? e.buscarProducto('leche'), 5)");
    const x = await ana.loMio();
    await ana.recarga();
    que(await ana.loMio() === x, 'lo guardado sin conexión no sigue');
    await ana.sinRed(false);
    ana.linea.poner('bien');
    casa.sirve = 'nueva';
  });
  await prueba('sin cuenta no sale nada hacia Google', () => {
    que(!enviado.length && ![ana, luis, eva].some((x) => x.externos.length), `sale: ${[...enviado.map((x) => x.url), ...ana.externos, ...eva.externos].slice(0, 3)}`);
  });
  await prueba('si Firebase no carga, la app abre y guarda igual', async () => {
    await eva.hace(LLENAR);
    await eva.hace(USAR);
    const x = await eva.loMio();
    await eva.recarga();
    que(await eva.loMio() === x && x.includes('LECHE ENT.'), 'no ha guardado');
    que((await eva.pantalla()).includes('Compartir mi casa'), 'falta el resto de Opciones');
  });
  await prueba('tras compartir, la 1.6 enseña lo de antes de compartir, intacto', async () => {
    await ana.recarga();
    const mio = await ana.loMio();
    const NUBE = "const n = await import('./js/servicios/nube.js'), s = await import('./js/servicios/sincro.js');";
    const nube = (codigo) => ana.hace(`${NUBE} ${codigo}`);
    const hasta = (codigo, porque) => ana.hasta(`${MODULOS} ${NUBE} return ${codigo}`, porque);
    await hasta("n.estadoNube().fase === 'sin-cuenta'", 'Firebase no arranca');
    await nube("await n.crearCuenta('ana@example.com', 'inventada-1')");
    await confirmarCorreo('ana@example.com');
    await poner('puedenCrear/ana@example.com', { si: { booleanValue: true } });
    await nube('await n.yaConfirmado()');
    await hasta("n.estadoNube().fase === 'sin-casa'", 'no confirma el correo');
    await nube("await n.crearCasa('Casa', 'Ana')");
    await hasta('s.hayQueElegir()', 'no pregunta con qué empezar');
    await nube('await s.estrenar(true)');
    await nube("await a.sumarUnidades(e.buscarProducto('leche'), 50); await e.aplicar([e.borrar('productos', 'yogur')]);");
    await hasta("(await s.cuantosQuedan()) === 0 && s.comoVa() === 'Al día'", 'no se envía a la casa');
    que(await ana.hace("return e.buscarProducto('leche').quantity > 50 && !e.buscarProducto('yogur')"), 'no se ha cambiado la casa');
    que(await ana.loMio() === mio, 'compartir ha tocado lo propio');

    await ana.js(OCUPADA);
    await ana.actualiza('publicada');
    que(await ana.loMio() === mio, 'lo propio ha cambiado al volver a la 1.6');
    que(await ana.hace("return e.buscarProducto('leche').quantity < 50 && !!e.buscarProducto('yogur')"), 'la 1.6 no enseña lo propio');
    casa.sirve = 'nada';
    await ana.sinRed(true);
    await ana.recarga();
    que(await ana.loMio() === mio, 'sin conexión, la 1.6 no conserva lo propio');
    await ana.sinRed(false);

    await ana.actualiza('nueva');
    await hasta("e.buscarProducto('leche')?.quantity > 50", 'al actualizar otra vez no vuelve a la casa');
    que(await ana.loMio() === mio, 'ir y volver ha tocado lo propio');
  });
}
