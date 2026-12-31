// Prueba «Compartir mi casa» de punta a punta con los simuladores de Firebase y personas inventadas.
// No toca el proyecto real: Chrome cree hablar con Google, pero sus direcciones apuntan aquí y todo lo demás está cortado.
// Hace falta: Node 22+, Java 21 en el PATH, Chrome, openssl (viene con Git) y ../comprapp-prueba/reglas.
// Uso: node herramientas/probar-casa.mjs           la cuenta, la casa y las invitaciones
//      node herramientas/probar-casa.mjs --datos   compartir los datos: probar-datos.mjs
//      node herramientas/probar-casa.mjs --actualizar   pasar de la versión publicada a esta y volver: probar-actualizar.mjs
// Una detrás de otra: a la vez, los simuladores de cuentas se estorban. (Guarda capturas y registros en la carpeta que imprime)
import { spawn, execFileSync } from 'node:child_process';
import { createServer, request } from 'node:http';
import { createServer as conTls } from 'node:https';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { probarDatos } from './probar-datos.mjs';
import { probarActualizar } from './probar-actualizar.mjs';

const RAIZ = dirname(dirname(fileURLToPath(import.meta.url)));
const REGLAS = join(RAIZ, '../comprapp-prueba/reglas/firestore.rules');
const [PROYECTO, MAS] = process.argv.includes('--datos') ? ['demo-comprapp-datos', 1000] : process.argv.includes('--actualizar') ? ['demo-comprapp-actualizar', 2000] : ['demo-comprapp', 0];
// La configuración definitiva de js/config.js no llega nunca a estos navegadores: se sirve esta o ninguna.
const DEMO = `export const firebaseConfig = { apiKey: 'demo', authDomain: 'demo.invalid', projectId: '${PROYECTO}', appId: 'demo' };\n`;
const P = { auth: 9199 + MAS, firestore: 8185 + MAS, tls: 9443 + MAS, web: 8190 + MAS, app: 8191 + MAS, sinMarca: 8192 + MAS };
const GOOGLE = ['identitytoolkit.googleapis.com', 'securetoken.googleapis.com', 'firestore.googleapis.com'];
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((x) => x && existsSync(x));

// ---------- Primera vuelta: preparar y relanzarse dentro de los simuladores ----------
if (!process.env.CARPETA_PRUEBA) {
  const carpeta = mkdtempSync(join(tmpdir(), 'comprapp-casa-'));
  copyFileSync(REGLAS, join(carpeta, 'firestore.rules'));
  writeFileSync(join(carpeta, 'firebase.json'), JSON.stringify({
    firestore: { rules: 'firestore.rules' },
    emulators: { auth: { port: P.auth, host: '127.0.0.1' }, firestore: { port: P.firestore, host: '127.0.0.1', websocketPort: 9150 + MAS }, ui: { enabled: false } },
  }));
  writeFileSync(join(carpeta, 'config.js'), DEMO);
  execFileSync('powershell', ['-ExecutionPolicy', 'Bypass', '-File', join(RAIZ, 'herramientas/web-de-prueba.ps1'),
    '-destino', join(carpeta, 'web'), '-configuracion', join(carpeta, 'config.js')], { stdio: 'inherit' });
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=prueba', '-keyout', join(carpeta, 'k.pem'), '-out', join(carpeta, 'c.pem')],
    { stdio: 'ignore', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  const yo = fileURLToPath(import.meta.url);
  const hijo = spawn(`npx --yes firebase-tools@13.35.1 emulators:exec --only auth,firestore --project ${PROYECTO} "node \\"${yo}\\" ${process.argv.slice(2).join(' ')}"`,
    { shell: true, cwd: carpeta, stdio: 'inherit', env: { ...process.env, CARPETA_PRUEBA: carpeta } });
  hijo.on('exit', (c) => { console.log('Capturas y registros:', carpeta); process.exit(c ?? 1); });
} else {
  await principal(process.env.CARPETA_PRUEBA).catch((e) => { console.error(e); process.exit(1); });
}

async function principal(carpeta) {
  const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const cierres = [];

  // ---------- Servir archivos y hacer de Google ----------
  const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
  const servir = (raiz, puerto, cambiar = (_, x) => x) => {
    const pedidos = [];
    const s = createServer((q, r) => {
      const ruta = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      pedidos.push(ruta);
      try {
        const f = join(raiz, ruta.endsWith('/') ? `${ruta}index.html` : ruta);
        const contenido = cambiar(ruta, readFileSync(f));
        r.writeHead(200, { 'content-type': TIPOS[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(contenido);
      } catch { r.writeHead(404).end(); }
    }).listen(puerto, '127.0.0.1');
    cierres.push(() => s.close());
    return pedidos;
  };
  servir(join(carpeta, 'web'), P.web);
  // La app sin compartir: sin configuración y, como hace entonces preparar.ps1, sin Firebase en la lista.
  const pedidosApp = servir(RAIZ, P.app, (ruta, x) => {
    if (ruta === '/js/config.js') return 'export const firebaseConfig = null;';
    return ruta === '/sw-archivos.js' ? x.toString().replace(/.*vendor\/firebase\/.*\n/g, '') : x;
  });

  const lineas = {};
  const enviado = []; // todo lo que sale hacia «Google», entero
  let red = 'bien'; // la de todos: bien, caida o muda
  const contadas = []; // { nombre, metodo, cuerpo } de lo que responde Firestore, para contar lecturas y escrituras
  /** Cada navegador tiene su Google, para poder cortar solo el suyo. linea.red: además, sorda (guarda lo enviado pero no contesta). */
  const googleDe = (nombre) => {
  const linea = { red: 'bien', perdidas: 0 };
  const puerto = P.tls + Object.keys(lineas).length;
  lineas[nombre] = linea;
  const google = conTls({ key: readFileSync(join(carpeta, 'k.pem')), cert: readFileSync(join(carpeta, 'c.pem')) }, (q, r) => {
    const trozos = [];
    q.on('data', (t) => trozos.push(t));
    q.on('end', () => {
      const cuerpo = Buffer.concat(trozos);
      const host = q.headers.host.split(':')[0];
      enviado.push({ host, url: decodeURIComponent(q.url), cuerpo: decodeURIComponent(cuerpo.toString().replaceAll('+', ' ').replace(/%(?![0-9a-f]{2})/gi, '%25')) });
      if (red === 'caida' || linea.red === 'caida') return q.socket.destroy();
      if (red === 'muda' || linea.red === 'muda') return undefined;
      const guarda = q.method === 'POST' && q.url.includes(':commit');
      if (guarda && linea.red === 'agotada') return r.writeHead(429, { 'content-type': 'application/json', 'access-control-allow-origin': q.headers.origin ?? '*', 'access-control-allow-credentials': 'true' }).end('{"error":{"code":429,"message":"Quota exceeded.","status":"RESOURCE_EXHAUSTED"}}');
      const fs = host.startsWith('firestore');
      const alla = request({ host: '127.0.0.1', port: fs ? P.firestore : P.auth, method: q.method, path: fs ? q.url : `/${host}${q.url}`, headers: { ...q.headers, host: `127.0.0.1:${fs ? P.firestore : P.auth}` } },
        (x) => {
          if (linea.red === 'sorda' && guarda) { x.resume(); x.on('end', () => { linea.perdidas++; q.socket.destroy(); }); return; }
          const vuelta = [];
          if (!fs && x.statusCode >= 400) x.on('end', () => writeFileSync(join(carpeta, 'cuentas.txt'), `${nombre} ${q.url} ${x.statusCode} ${Buffer.concat(vuelta)}\n`, { flag: 'a' }));
          x.on('data', (t) => vuelta.push(t));
          if (fs && q.method !== 'OPTIONS') contadas.push({ nombre, url: q.url, envio: cuerpo.toString(), respuesta: () => Buffer.concat(vuelta).toString() });
          r.writeHead(x.statusCode, x.headers); r.flushHeaders(); x.pipe(r);
        });
      alla.on('error', () => r.destroy());
      r.on('close', () => alla.destroy());
      return alla.end(cuerpo);
    });
  }).listen(puerto, '127.0.0.1');
  cierres.push(() => { google.closeAllConnections(); google.close(); });
  linea.puerto = puerto;
  /** Cambia la red de este navegador y corta lo que tuviera abierto. */
  linea.poner = (cual) => { linea.red = cual; google.closeAllConnections(); };
  return linea;
  };
  const cortarTodo = () => Object.values(lineas).forEach((l) => l.poner(l.red));

  // ---------- Los simuladores, como quien manda ----------
  const BD = `http://127.0.0.1:${P.firestore}/v1/projects/${PROYECTO}/databases/(default)/documents`;
  const duenio = { authorization: 'Bearer owner', 'content-type': 'application/json' };
  const poner = (ruta, fields) => fetch(`${BD}/${ruta}`, { method: 'PATCH', headers: duenio, body: JSON.stringify({ fields }) }).then((r) => { if (!r.ok) throw new Error(`poner ${ruta}: ${r.status}`); });
  const listar = async (ruta) => (await (await fetch(`${BD}/${ruta}`, { headers: duenio })).json()).documents ?? [];
  const confirmarCorreo = async (correo) => {
    const { oobCodes } = await (await fetch(`http://127.0.0.1:${P.auth}/emulator/v1/projects/${PROYECTO}/oobCodes`)).json();
    const c = oobCodes.filter((x) => x.email === correo && x.requestType === 'VERIFY_EMAIL').at(-1);
    await fetch(c.oobLink);
  };

  // ---------- Un navegador ----------
  async function navegador(nombre) {
    const perfil = join(carpeta, `chrome-${nombre}`);
    const linea = googleDe(nombre);
    mkdirSync(perfil);
    const mapa = [...GOOGLE.map((g) => `MAP ${g}:443 127.0.0.1:${linea.puerto}`), 'MAP * ~NOTFOUND', 'EXCLUDE localhost', 'EXCLUDE 127.0.0.1'].join(', ');
    const proceso = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--ignore-certificate-errors', `--host-resolver-rules=${mapa}`, '--window-size=412,900', 'about:blank'], { stdio: 'ignore' });
    cierres.push(() => proceso.kill());
    const archivo = join(perfil, 'DevToolsActivePort');
    for (let i = 0; !existsSync(archivo) && i < 300; i++) await espera(100);
    await espera(200);
    const puerto = readFileSync(archivo, 'utf8').split('\n')[0];
    const pestana = async (url) => {
      const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${puerto}/json/new?about:blank`, { method: 'PUT' })).json();
      const ws = new WebSocket(webSocketDebuggerUrl);
      await new Promise((r) => { ws.onopen = r; });
      let n = 0;
      const pendientes = new Map();
      const externos = [];
      const consola = [];
      ws.onmessage = ({ data }) => {
        const m = JSON.parse(data);
        if (m.id) { pendientes.get(m.id)?.(m); pendientes.delete(m.id); }
        if (m.method === 'Network.requestWillBeSent' && !/^(data|blob):|localhost/.test(m.params.request.url)) externos.push(m.params.request.url);
        if (m.method === 'Runtime.exceptionThrown') consola.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
        if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') consola.push(m.params.entry.text);
      };
      const cdp = (method, params = {}) => new Promise((r) => { const id = ++n; pendientes.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
      for (const d of ['Page', 'Network', 'Runtime', 'Log']) await cdp(`${d}.enable`);
      await cdp('Emulation.setDeviceMetricsOverride', { width: 412, height: 900, deviceScaleFactor: 1, mobile: true });
      const js = async (codigo) => {
        const { result } = await cdp('Runtime.evaluate', { expression: `(async () => { ${codigo} })()`, awaitPromise: true, returnByValue: true, userGesture: true });
        if (result.exceptionDetails) throw new Error(`${nombre}: ${result.exceptionDetails.exception?.description}`);
        return result.result.value;
      };
      const t = {
        externos, consola, js, cdp,
        ir: async (u) => { await cdp('Page.navigate', { url: u }); await espera(400); },
        texto: () => js("return [...document.querySelectorAll('#app main .casa, dialog[open], main:not(#app main)')].map((x) => x.innerText).join('\\n')"),
        /** Espera a que se vea (o deje de verse) un texto. */
        ve: async (que, { ms = 8000, no = false } = {}) => {
          const fin = Date.now() + ms;
          for (;;) {
            const visto = (await t.texto()).toLowerCase().includes(que.toLowerCase());
            if (visto !== no) return true;
            if (Date.now() > fin) throw new Error(`${nombre} ${no ? 'sigue viendo' : 'no ve'} «${que}». Ve: ${(await t.texto()).slice(0, 700)}`);
            await espera(80);
          }
        },
        toca: async (que) => {
          const fin = Date.now() + 8000;
          while (!(await js(`
            const donde = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('#app main .casa') ?? document;
            const b = [...donde.querySelectorAll('button, a')].find((x) => (x.innerText.trim() === ${JSON.stringify(que)} || x.getAttribute('aria-label') === ${JSON.stringify(que)}) && x.checkVisibility() && !x.disabled && !x.closest('[inert]'));
            b?.click(); return !!b;`))) {
            if (Date.now() > fin) throw new Error(`${nombre} no encuentra el botón «${que}». Ve: ${(await t.texto()).slice(0, 500)}`);
            await espera(80);
          }
        },
        escribe: async (...valores) => { try { await js(`
          const donde = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('#app main .casa') ?? document;
          const campos = [...donde.querySelectorAll('input')].filter((x) => x.checkVisibility() && x.type !== 'search');
          ${JSON.stringify(valores)}.forEach((v, i) => { campos[i].value = v; campos[i].dispatchEvent(new Event('input', { bubbles: true })); });`); } catch { throw new Error(`${nombre} no puede escribir ${valores}. Ve: ${(await t.texto()).slice(0, 500)}`); } },
        foto: async (como) => { await cdp('Page.bringToFront'); writeFileSync(join(carpeta, `${como}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })).result.data, 'base64')); },
        sinRed: (si) => cdp('Network.emulateNetworkConditions', { offline: si, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }),
      };
      if (url) await t.ir(url);
      return t;
    };
    return { pestana, linea, cerrar: () => proceso.kill() };
  }

  // ---------- Marcador ----------
  let bien = 0;
  async function prueba(nombre, fn) {
    const t0 = Date.now();
    try { await fn(); bien++; console.log(`  bien  ${nombre} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); } catch (e) {
      // Cada paso parte del anterior: tras un fallo, lo demás no diría nada.
      console.log(`  MAL   ${nombre}\n        ${e.message}\n\n${bien} bien; se para aquí`);
      cierres.forEach((c) => c());
      process.exit(1);
    }
  }
  const que = (si, porque) => { if (!si) throw new Error(porque); };

  const WEB = `http://localhost:${P.web}/`;
  const terminar = () => {
    console.log(`\n${bien} bien, 0 mal`);
    cierres.forEach((c) => c());
    process.exit(0);
  };
  const sinDefinitivo = () => que(!enviado.some((x) => `${x.url}${x.cuerpo}`.includes('comprapp-compartida')), 'algo iba al proyecto definitivo');
  const paraDatos = { WEB, servir, carpeta, navegador, prueba, que, espera, poner, listar, confirmarCorreo, contadas, P, BD, duenio };
  if (process.argv.includes('--datos')) {
    await probarDatos(paraDatos);
    sinDefinitivo();
    terminar();
  }
  if (process.argv.includes('--actualizar')) {
    await probarActualizar({ ...paraDatos, RAIZ, DEMO, enviado });
    sinDefinitivo();
    terminar();
  }
  const SECRETO = 'ZZINVENTADO';
  await Promise.all(['ana', 'eva'].map((x) => poner(`puedenCrear/${x}@example.com`, { si: { booleanValue: true } })));
  const [nAna, nLuis, nEva] = await Promise.all(['Ana', 'Luis', 'Eva'].map(navegador));
  const [ana, luis, eva] = await Promise.all([nAna, nLuis, nEva].map((n) => n.pestana(`${WEB}#opciones`)));
  const todas = [ana, luis, eva];

  const entrarEnOpciones = async (x) => {
    await x.ve('Compartir mi casa', { ms: 15000 });
    await x.js("document.querySelectorAll('dialog[open]').forEach((d) => d.close())");
  };
  const casaDe = async () => (await listar('casas'));
  const elCodigo = async (x) => (await x.js("return document.querySelector('.invitacion b')?.innerText ?? ''"));

  console.log('\n1. Las pruebas de siempre');
  await prueba('las de la app', async () => {
    const x = await nLuis.pestana(`http://localhost:${P.app}/pruebas/`);
    let r = '';
    for (let i = 0; i < 100 && !/pasan|fallan/.test(r); i++) { await espera(100); r = await x.js("return document.querySelector('#resumen').textContent"); }
    que(r.includes('pasan'), r);
    console.log(`        (${r})`);
  });

  console.log('\n2. Sin configuración');
  await prueba('no aparece el apartado, no se pide Firebase y no se conecta a Google', async () => {
    const x = await nEva.pestana(`http://localhost:${P.app}/#opciones`);
    await espera(2500);
    const visto = await x.js("return document.querySelector('#app main').innerText");
    que(visto.includes('Copia de seguridad') && !visto.includes('Compartir mi casa'), 'el apartado aparece');
    que(!pedidosApp.some((p) => p.includes('firebase')), `ha pedido ${pedidosApp.filter((p) => p.includes('firebase'))}`);
    que(pedidosApp.some((p) => p === '/sw-archivos.js') && pedidosApp.length > 50, 'no ha llegado a guardarse para usarla sin conexión');
    que(!x.externos.length, `se conecta a ${x.externos}`);
    const bases = await x.js("return (await indexedDB.databases()).map((b) => b.name).join()");
    que(bases === 'comprapp', `bases: ${bases}`);
  });

  console.log('\n3. Recorrido completo');
  await prueba('productos inventados en la app de cada uno', async () => {
    for (const x of todas) {
      await entrarEnOpciones(x);
      await x.js(`const e = await import('./js/datos/estado.js');
        await e.aplicar([
          e.guardarProducto({ id: 'zz1', name: '${SECRETO} leche', quantity: 3, location: 'nevera', category: 'Otros', lots: [], opened: [], aliases: ['${SECRETO} alias'], codes: [], price: 1.23, image: 'data:image/png;base64,${SECRETO}' }),
          e.guardar('compras', { id: 'zz2', date: '2026-12-30', source: 'lista', lines: [{ name: '${SECRETO} pan', qty: 1, price: 2 }] }),
        ]);`);
    }
    que((await ana.js("return document.querySelector('#app main').innerText")).includes('1 producto y 1 compra'), 'no se han guardado');
  });
  await prueba('crear cuenta con contraseña corta avisa', async () => {
    await ana.foto('01-sin-cuenta');
    await ana.toca('Crear una cuenta');
    await ana.ve('de al menos 10 letras');
    await ana.escribe('ana@example.com', '123456789');
    await ana.toca('Crear cuenta');
    await ana.ve('demasiado corta. Pon al menos 10 letras');
  });
  await prueba('crear las tres cuentas y confirmar el correo', async () => {
    await Promise.all([[ana, 'ana'], [luis, 'luis'], [eva, 'eva']].map(async ([x, n]) => {
      if (x !== ana) await x.toca('Crear una cuenta');
      await x.escribe(`${n}@example.com`, 'inventada-1');
      await x.toca('Crear cuenta');
      await x.ve('Te hemos enviado un correo a');
      await x.toca('Ya lo he confirmado');
      await x.ve('Todavía no consta');
      if (x === ana) await x.foto('02-sin-confirmar');
      await x.toca('Reenviar el correo');
      await x.ve('Correo enviado otra vez');
      await confirmarCorreo(`${n}@example.com`);
      await x.toca('Ya lo he confirmado');
      await x.ve('Todavía no estás en ninguna casa');
    }));
  });
  await prueba('contraseña equivocada, olvidada y volver a entrar', async () => {
    await ana.toca('Cerrar sesión');
    await ana.toca('Ya tengo cuenta');
    await ana.escribe('ana@example.com', 'otra-cosa');
    await ana.toca('Entrar');
    await ana.ve('no son correctos');
    await ana.toca('He olvidado la contraseña');
    await ana.escribe('nadie@example.com');
    await ana.toca('Enviarme un correo');
    await ana.ve('Si hay una cuenta con ese correo');
    await ana.toca('Volver');
    await ana.escribe('ana@example.com', 'inventada-1');
    await ana.toca('Entrar');
    await ana.ve('Todavía no estás en ninguna casa');
  });
  await prueba('sin autorización no se crea, y lo dice', async () => {
    await luis.toca('Crear una casa');
    await luis.escribe('Casa de Luis', 'Luis');
    await luis.toca('Crear la casa');
    await luis.ve('no está autorizado');
    await luis.ve('ya no estás', { no: true });
    await luis.foto('03-no-autorizado');
    await luis.toca('Volver');
  });
  let idCasa;
  await prueba('Ana crea su casa', async () => {
    await ana.toca('Crear una casa');
    await ana.escribe('Casa de Ana', 'Ana');
    await ana.toca('Crear la casa');
    await ana.ve('La casa está vacía');
    await ana.foto('03b-por-estrenar');
    await ana.toca('Empezar de cero');
    await ana.ve('Administra la casa');
    idCasa = (await casaDe())[0].name.split('/').at(-1);
  });
  let codigo;
  const invitar = async () => {
    const antes = await elCodigo(ana);
    await ana.toca('Invitar a alguien');
    await ana.ve('Invitación lista');
    for (let i = 0; i < 50 && ((codigo = await elCodigo(ana)) === antes || !codigo); i++) await espera(80);
    que(/^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/.test(codigo), `código raro: ${codigo}`);
  };
  const usar = async (x, c, n) => {
    await x.toca('Tengo un código');
    await x.escribe(c, n);
    await x.toca('Entrar en la casa');
  };
  await prueba('Ana invita; la lista de pendientes se ve y dura 23 horas', async () => {
    await invitar();
    await ana.foto('04-invitacion');
    const [i] = await listar('invitaciones');
    const horas = (new Date(i.fields.caduca.timestampValue) - Date.now()) / 3600000;
    que(horas > 22.9 && horas < 23.01, `dura ${horas} horas`);
  });
  await prueba('Luis entra escribiéndolo en minúsculas y con espacios; se ven los dos', async () => {
    await usar(luis, ` ${codigo.toLowerCase().replace('-', ' - ')} `, 'Luis');
    await luis.ve('Salir de la casa');
    await luis.ve('Ana');
    await ana.ve('Luis');
    que(!(await listar('invitaciones')).length, 'la invitación sigue');
    await ana.foto('05-casa-admin');
    await luis.foto('06-casa-miembro');
    for (const no of ['Invitar a alguien', 'Quitar', 'Borrar la casa']) que(!(await luis.texto()).includes(no), `Luis ve «${no}»`);
  });
  const usado = codigo;
  await prueba('Luis cambia su nombre y Ana el de la casa', async () => {
    await luis.toca('Cambiar mi nombre');
    await luis.escribe('Luisito');
    await luis.toca('Guardar');
    await ana.ve('Luisito');
    await ana.toca('Cambiar el nombre de la casa');
    await ana.escribe('Casa del pueblo');
    await ana.toca('Guardar');
    await luis.ve('Casa del pueblo');
  });

  console.log('\n4. Códigos que no valen');
  const noVale = async (x, c) => {
    await usar(x, c, 'Eva');
    await x.ve('Ese código no vale. Pide otro');
    await x.toca('Volver');
  };
  await prueba('usado', () => noVale(eva, usado));
  await prueba('caducado', async () => {
    await poner('invitaciones/ABCDEFGHJK', { casa: { stringValue: idCasa }, caduca: { timestampValue: new Date(Date.now() - 60000).toISOString() } });
    await noVale(eva, 'ABCDEFGHJK');
  });
  await prueba('inventado, corto y con letras que no existen', async () => {
    for (const c of ['ZZZZZ-ZZZZZ', 'ABC', 'O0O0O-IIIII']) await noVale(eva, c);
  });
  await prueba('anulado', async () => {
    await invitar();
    await ana.toca('Anular');
    await ana.ve('Invitación anulada');
    await noVale(eva, codigo);
  });
  await prueba('una invitación caducada no se enseña y se limpia al invitar otra vez', async () => {
    que(!(await ana.texto()).includes('ABCDE-FGHJK'), 'se enseña');
    await invitar();
    que((await listar('invitaciones')).length === 1, 'no se ha limpiado');
  });

  console.log('\n5 y 6. Quitar con la app abierta y comprobar.html');
  const cLuis = await nLuis.pestana(`${WEB}comprobar.html`);
  const cAna = await nAna.pestana(`${WEB}comprobar.html`);
  const probar = async (x) => {
    await x.js(`document.querySelector('#probar input').value = ${JSON.stringify(idCasa)}`);
    await x.toca('Probar');
    await x.ve('Prueba terminada', { ms: 45000 });
    return x.js("return { filas: [...document.querySelectorAll('#resultados li')].map((l) => [l.firstChild.textContent, l.querySelector('b').textContent]), veredicto: document.querySelector('#veredicto').textContent }");
  };
  const todo = (r, x) => { que(r.filas.length === 27, `${r.filas.length} filas`); const otros = r.filas.filter(([, y]) => y !== x); que(!otros.length, `no son «${x}»: ${JSON.stringify(otros)}`); };
  await prueba('comprobar.html muestra el identificador y prepara la casa', async () => {
    await cAna.ve(idCasa);
    await cAna.toca('Preparar mi casa');
    await cAna.ve('Tu casa está preparada');
    for (const z of ['productos', 'fotos', 'compras', 'bajas']) que((await listar(`casas/${idCasa}/${z}`)).length === 1, `falta ${z}`);
  });
  await prueba('desde dentro: todo «Permitido» y «Sí puede»', async () => {
    await cLuis.ve(idCasa);
    const r = await probar(cLuis);
    todo(r, 'Permitido');
    que(r.veredicto === 'Sí puede', r.veredicto);
    que(!(await listar(`casas/${idCasa}/ajustes`)).length, 'ha dejado ajustes que no había');
    await ana.ve('Luisito'); // comprobarlo no le cambia el nombre
    await cLuis.foto('07-permitido');
  });
  await prueba('«Escuchar cambios» avisa de algo nuevo', async () => {
    await cLuis.toca('Escuchar cambios');
    await cLuis.ve('Escuchando');
    await cAna.toca('Limpiar');
    await cLuis.ve('producto borrado');
    await cAna.toca('Preparar mi casa');
    await cLuis.ve('producto nuevo');
  });
  await prueba('Ana quita a Luis: a él le desaparece y se lo dice', async () => {
    await ana.toca('Quitar a Luisito');
    await ana.foto('08-quitar');
    await ana.toca('Quitar');
    const t0 = Date.now();
    await luis.ve('Ya no estás en esta casa');
    console.log(`        (lo nota en ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    await luis.foto('09-quitado');
    await luis.toca('Entendido');
    await luis.ve('Todavía no estás en ninguna casa');
    que((await luis.js("return document.querySelector('#app main').innerText")).includes('1 producto y 1 compra'), 'faltan datos en el móvil');
    que(!(await ana.js("return document.querySelector('.gente').innerText")).includes('Luisito'), 'Ana lo sigue viendo');
  });
  await prueba('la escucha que Luis tenía abierta se corta sin que le llegue el cambio, y no puede volver a escuchar', async () => {
    const lineas = () => cLuis.js("return [...document.querySelectorAll('#cambios li')].map((l) => l.innerText)");
    const antes = (await lineas()).length;
    await cAna.toca('Limpiar');
    await cAna.ve('Datos inventados borrados');
    await cAna.toca('Preparar mi casa');
    await cAna.ve('Tu casa está preparada');
    await cLuis.ve('Permiso cortado');
    await espera(1000);
    const nuevas = (await lineas()).slice(0, -antes);
    que(nuevas.length === 1, `le ha llegado: ${JSON.stringify(nuevas)}`);
    await cLuis.toca('Escuchar cambios');
    await espera(1500);
    const total = (await lineas()).filter((x) => x.includes('Permiso cortado')).length;
    que(total === 2, 'ha podido volver a escuchar');
  });
  await prueba('a Luis, ya fuera: todo «Bloqueado»', async () => {
    const r = await probar(cLuis);
    todo(r, 'Bloqueado');
    que(r.veredicto === 'No puede ver ni tocar esta casa', r.veredicto);
    await cLuis.foto('10-bloqueado');
  });
  const cEva = await nEva.pestana(`${WEB}comprobar.html`);
  await prueba('Eva, que nunca ha entrado: todo «Bloqueado»', async () => {
    await cEva.ve('Ahora no estás en ninguna casa');
    todo(await probar(cEva), 'Bloqueado');
    for (const z of ['productos', 'fotos', 'compras', 'bajas']) que((await listar(`casas/${idCasa}/${z}`)).length === 1, `Eva ha tocado ${z}`);
  });
  // Tarda unos 20 segundos y no depende de lo que sigue: va a la vez.
  const sinComprobar =   prueba('sin conexión: todo «Sin comprobar» y «Repite la prueba»', async () => {
    await cEva.sinRed(true);
    const r = await probar(cEva);
    todo(r, 'Sin comprobar');
    que(r.veredicto === 'Repite la prueba', r.veredicto);
    await cEva.foto('11-sin-comprobar');
    await cEva.sinRed(false);
  });

  console.log('\n3 y 4 (sigue). Volver a entrar, dos a la vez, cargo, salir y borrar');
  await prueba('dos personas con el mismo código a la vez: entra solo una', async () => {
    // Las dos a punto de tocar el botón, y se toca en ambas a la vez.
    await Promise.all([[luis, 'Luis'], [eva, 'Eva']].map(async ([x, n]) => { await x.toca('Tengo un código'); await x.escribe(codigo, n); }));
    await Promise.all([luis, eva].map((x) => x.toca('Entrar en la casa')));
    const r = await Promise.all([luis, eva].map((x) => Promise.any([x.ve('Salir de la casa').then(() => 'dentro'), x.ve('Ese código no vale').then(() => 'fuera')])));
    que([...r].sort().join() === 'dentro,fuera', `han quedado ${r}`);
    que((await casaDe())[0].fields.miembros.arrayValue.values.length === 2, 'no son dos en la casa');
    console.log(`        (Luis ${r[0]}, Eva ${r[1]})`);
    // La que se ha quedado fuera entra con otro código.
    const fuera = r[0] === 'fuera' ? [luis, 'Luis'] : [eva, 'Eva'];
    await fuera[0].toca('Volver');
    await invitar();
    await usar(fuera[0], codigo, fuera[1]);
    await fuera[0].ve('Salir de la casa');
    await ana.ve('Eva'); await ana.ve('Luis');
  });
  await prueba('quien está en una casa no puede borrar su cuenta ni entrar en otra', async () => {
    que(!(await eva.texto()).includes('Borrar mi cuenta') && !(await eva.texto()).includes('Tengo un código'), 'se le ofrece');
  });
  await prueba('sin conexión: lo dice, no cierra la sesión y conserva la app', async () => {
    await eva.sinRed(true);
    await eva.ve('hace falta internet');
    await eva.foto('12-sin-conexion');
    await eva.js("location.hash = 'nevera'");
    await espera(300);
    que((await eva.js("return document.querySelector('#app main').innerText")).includes('todavía') || await eva.js("return (await import('./js/datos/estado.js')).casaActual()") === idCasa, 'no se abre lo de la casa');
    // Abrirla de nuevo sin conexión, desde cero.
    await eva.js("location.hash = 'opciones'");
    await eva.cdp('Page.reload');
    await espera(1000);
    await eva.ve('hace falta internet');
    await eva.sinRed(false);
    await eva.ve('Salir de la casa');
  });
  await sinComprobar; // lo siguiente corta la red de todos
  await prueba('si no contesta, avisa a los 15 segundos y deja reintentar', async () => {
    red = 'muda';
    cortarTodo();
    const t0 = Date.now();
    await ana.toca('Invitar a alguien');
    await ana.ve('Está tardando demasiado', { ms: 20000 });
    const s = (Date.now() - t0) / 1000;
    que(s > 14 && s < 18, `ha tardado ${s} s`);
    await ana.ve('Reintentar', { ms: 1000 });
    await ana.foto('13-tarda');
    red = 'bien';
    cortarTodo();
    await ana.toca('Reintentar');
    await ana.ve('Administra la casa', { ms: 15000 });
    await espera(1500);
    que(!(await listar('invitaciones')).length, 'la invitación abandonada se ha creado después');
  });
  await prueba('Ana pasa el cargo a Eva y sale', async () => {
    que(!(await ana.texto()).includes('Salir de la casa'), 'Ana puede salir administrando');
    await ana.toca('Pasar el cargo a otra persona');
    await ana.toca('Eva');
    await ana.ve('Salir de la casa');
    await eva.ve('Borrar la casa');
    await ana.toca('Salir de la casa');
    await ana.toca('Salir');
    await ana.ve('Todavía no estás en ninguna casa');
    await ana.ve('Ya no estás en esta casa', { no: true });
  });
  await prueba('Eva borra la casa escribiendo su nombre; no queda nada', async () => {
    await eva.toca('Borrar la casa');
    await eva.escribe('otra cosa');
    await eva.toca('Borrar');
    await espera(300);
    que((await casaDe()).length === 1, 'se ha borrado con otro nombre');
    await eva.foto('14-borrar');
    await eva.escribe('casa del pueblo');
    // Se corta a medias: la casa tiene que seguir y poderse repetir.
    red = 'caida';
    cortarTodo();
    await eva.toca('Borrar');
    await eva.ve('Comprueba internet', { ms: 20000 });
    que((await casaDe()).length === 1, 'la casa se ha borrado sin red');
    red = 'bien';
    cortarTodo();
    if ((await eva.texto()).includes('Reintentar')) await eva.toca('Reintentar');
    await eva.toca('Borrar la casa');
    await eva.escribe('casa del pueblo');
    await eva.toca('Borrar');
    await eva.ve('Todavía no estás en ninguna casa', { ms: 20000 });
    const t0 = Date.now();
    await luis.ve('Ya no estás en esta casa', { ms: 60000 });
    console.log(`        (Luis lo nota en ${((Date.now() - t0) / 1000).toFixed(1)} s, con la red recién vuelta)`);
    await luis.toca('Entendido');
    que(!(await casaDe()).length, 'la casa sigue');
    for (const z of ['productos', 'fotos', 'compras', 'bajas', 'ajustes']) que(!(await listar(`casas/${idCasa}/${z}`)).length, `queda ${z}`);
  });
  await prueba('borrar la cuenta', async () => {
    await eva.toca('Borrar mi cuenta');
    await eva.toca('Borrar la cuenta');
    await eva.ve('Crear una cuenta');
  });

  console.log('\n7. Nada de lo guardado sale');
  await prueba('ningún producto, compra ni foto en todo lo enviado', () => {
    const texto = enviado.map((x) => x.url + x.cuerpo).join('\n');
    que(texto.includes('Casa del pueblo') && texto.includes('Producto inventado'), 'el registro no recoge lo que se envía');
    que(!texto.includes(SECRETO), 'ha salido algo');
    console.log(`        (${enviado.length} envíos revisados)`);
  });
  await prueba('solo se habla con las tres direcciones permitidas', () => {
    const fuera = [...todas, cAna, cLuis, cEva].flatMap((x) => x.externos).filter((x) => !GOOGLE.includes(new URL(x).host));
    // Al fallar la red, Firebase pide esta imagen vacía para saber si hay internet. Viene de fábrica y no lleva datos.
    const raras = fuera.filter((x) => !/^https:\/\/www\.google\.com\/images\/cleardot\.gif(\?zx=\w+)?$/.test(x));
    que(!raras.length, raras.join());
    sinDefinitivo();
    console.log(`        (y ${fuera.length} veces la imagen vacía de Google, solo con la red cortada)`);
  });

  writeFileSync(join(carpeta, 'enviado.json'), JSON.stringify(enviado, null, 1));
  const errores = [...new Set([...todas, cAna, cLuis, cEva].flatMap((x) => x.consola))].filter((x) => !/Failed to load resource/.test(x));
  if (errores.length) console.log('Errores en la consola:', errores.slice(0, 5));
  terminar();
}
