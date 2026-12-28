#!/usr/bin/env node
// Comprueba un mapa en tres etapas separadas: estructura de los datos, referencias contra git y dibujo en el navegador.
// Uso: node comprobar.cjs <carpeta del mapa> [--repo <repo>] [--capturas <carpeta>] [--modulos <node_modules>] [--sin-dibujo]
// Que todo pase no prueba que las explicaciones sean ciertas. Eso lo revisa quien escribió los datos.
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = require('../herramientas/repo.cjs');
const args = process.argv.slice(2), op = (k) => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1]; };
const repo = op('--repo'), capturas = op('--capturas'), modulos = op('--modulos');
const sinDibujo = args.includes('--sin-dibujo'), sitio = path.resolve(args.filter((a) => !a.startsWith('--'))[0] || '.');
let fallas = 0;
const informe = (t, malas, extra = []) => { fallas += malas.length; console.log(`${t}: ${malas.length ? `${malas.length} para corregir` : 'bien'}`); for (const m of malas) console.log('  ✗ ' + m); for (const e of extra) console.log('  · ' + e); };

(async () => {
  // 1. Estructura
  const origen = path.join(__dirname, 'sitio'), malas = [];
  for (const f of ['index.html', 'contrato.js', 'trazado.js', 'motor.js', 'datos.js']) if (!fs.existsSync(path.join(sitio, f))) malas.push(`falta ${f}`);
  if (malas.length) { informe('Estructura', malas); process.exit(1); }
  for (const f of ['index.html', 'contrato.js', 'trazado.js', 'motor.js']) if (sitio !== origen && fs.readFileSync(path.join(sitio, f), 'utf8') !== fs.readFileSync(path.join(origen, f), 'utf8')) malas.push(`${f} no es igual al del motor instalado. Copialo de ${origen}`);
  const caja = { window: {} };
  try { vm.runInNewContext(fs.readFileSync(path.join(sitio, 'datos.js'), 'utf8'), caja, { timeout: 2000 }); } catch (e) { malas.push('datos.js no se puede leer: ' + e.message); }
  const d = caja.window.PRLENS ? JSON.parse(JSON.stringify(caja.window.PRLENS)) : null;
  const { errores, avisos, modelo: M } = require('./sitio/contrato.js').preparar(d);
  informe('Estructura', [...malas, ...errores], avisos);
  if (fallas) process.exit(1);

  // 2. Referencias
  if (!repo) console.log('Referencias: sin comprobar. Pasá --repo para contrastarlas con git.');
  else referencias(M);

  // 3. Dibujo
  const pw = sinDibujo ? null : R.modulo(repo, 'playwright-core', modulos);
  if (!pw) console.log(`Dibujo: sin comprobar. ${sinDibujo ? 'Se pidió saltearlo.' : 'No encontré playwright-core en el proyecto. Pasalo con --modulos.'}`);
  else {
    const b = await pw.chromium.launch().catch((e) => { console.log('Dibujo: sin comprobar. No se pudo abrir el navegador: ' + e.message.split('\n')[0]); return null; });
    if (b) { const m = await dibujo(b).catch((e) => ['se cortó la comprobación: ' + e.message.split('\n')[0]]); await b.close(); informe('Dibujo', m, !m.length && capturas ? ['capturas en ' + path.resolve(capturas)] : []); }
  }
  console.log('Fidelidad de las explicaciones: no la comprueba esta herramienta.');
  process.exit(fallas ? 1 : 0);
})();

function referencias(M) {
  const base = R.commit(repo, M.pr.base), head = R.commit(repo, M.pr.head), malas = [], mirar = [];
  if (!base || !head) return informe('Referencias', [`no encuentro el commit ${base ? M.pr.head : M.pr.base} en ${repo}`]);
  const ts = R.modulo(repo, 'typescript', modulos), enBase = R.listado(repo, base), enHead = R.listado(repo, head), diff = R.cambios(repo, base, head);
  let bien = 0, total = 0;
  const prueba = (si, t) => { total++; if (si) bien++; else malas.push(t); };
  for (const f of Object.values(M.N[1])) {
    if (f.ext) continue;
    const antes = f.rutaAntes || f.ruta, c = diff.find((x) => x.ruta === f.ruta) || diff.find((x) => x.antes === antes);
    if (f.A) prueba(enBase.has(antes), `${f.id}: ${antes} no existe en la base`);
    if (f.D) prueba(enHead.has(f.ruta), `${f.id}: ${f.ruta} no existe en el head`);
    if (f.e === 'igual') prueba(!c, `${f.id}: figura sin cambios, pero está en el diff`);
    else prueba(!!c, `${f.id}: figura «${f.e}», pero no está en el diff`);
    if (f.e === 'nuevo' && enBase.has(f.ruta)) malas.push(`${f.id}: figura nuevo, pero ya existía en la base`);
    if (f.e === 'eliminado' && enHead.has(f.ruta)) malas.push(`${f.id}: figura eliminado, pero sigue en el head`);
  }
  const memoria = new Map();
  const leer = (sha, ruta) => { const k = sha + ruta; if (!memoria.has(k)) { const t = R.contenido(repo, sha, ruta); memoria.set(k, { lineas: (t || '').split('\n'), sim: R.simbolos(ruta, t, ts) }); } return memoria.get(k); };
  const corto = (n) => (/^[A-Z]+ \//.test(n) ? n.split(' ')[0] : (n.match(/[\p{L}_$][\p{L}\w$]*/gu) || [n]).at(/[.#]/.test(n.split(/[ (]/)[0]) ? n.split(/[ (]/)[0].split(/[.#]/).length - 1 : 0));
  const buscar = (n, v) => {
    const sha = v === 'A' ? base : head, ruta = v === 'A' ? n.rutaAntes || n.ruta : n.ruta, l = v === 'A' ? n.la : n.l;
    if (!l) return null;
    const { lineas, sim } = leer(sha, ruta), nom = corto(v === 'A' && n.nAntes ? n.nAntes : n.n);
    return { ruta, l, nom, cerca: (lineas[l - 1] || '').includes(nom), s: sim.filter((x) => x.ini <= l && x.fin >= l && x.nombre.split('.').pop() === nom).at(-1), otra: sim.find((x) => x.nombre.split('.').pop() === nom), sha };
  };
  for (const n of Object.values(M.N[2])) {
    if (n.ext) continue;
    const r = {};
    for (const v of ['A', 'D']) if (n[v]) {
      const x = (r[v] = buscar(n, v));
      if (!x) { if (v === 'A' && n.e !== 'igual') mirar.push(`${n.id}: no dice en qué línea estaba antes`); continue; }
      prueba(x.cerca || !!x.s, `${n.id}: ${x.nom} no está en ${x.ruta}:${x.l} (${v === 'A' ? 'base' : 'head'})${x.otra ? `. Está en la línea ${x.otra.ini}` : ''}`);
    }
    if (r.D?.s && !n.par) {
      const a = r.A?.s || (n.A && leer(base, n.rutaAntes || n.ruta).sim.find((x) => x.clave === r.D.s.clave));
      if (n.e === 'igual' && a && a.completo !== r.D.s.completo) malas.push(`${n.id}: figura sin cambios, pero su código cambió`);
      if (n.e === 'cambio' && a && a.completo === r.D.s.completo) malas.push(`${n.id}: figura «cambió», pero su código es idéntico`);
      if (n.e === 'nuevo' && leer(base, n.ruta).sim.some((x) => x.clave === r.D.s.clave)) malas.push(`${n.id}: figura nuevo, pero ya existía en la base`);
    }
  }
  // Una llamada se da por apoyada si el cuerpo de quien llama nombra a la otra función.
  let apoyadas = 0, revisables = 0;
  for (const e of M.E[2]) {
    const a = M.N[2][e.a], b = M.N[2][e.b];
    if (a.ext || b.ext || !['llama', 'red', 'lee', 'escribe'].includes(e.tipo) || e.duda) continue;
    const v = e.D ? 'D' : 'A', x = buscar(a, v), y = buscar(b, v);
    if (!x?.s || !y) continue;
    revisables++;
    if (new RegExp(`(?<![\\w$])${y.nom.replace(/\$/g, '\\$')}(?![\\w$])`).test(x.s.completo.slice(x.s.completo.indexOf(x.nom) + x.nom.length))) apoyadas++;
    else mirar.push(`${e.id}: no encontré «${y.nom}» dentro de ${x.nom}. Confirmá la relación o marcala como inferida`);
  }
  informe(`Referencias (${bien} de ${total})`, malas, [...mirar, `${apoyadas} de ${revisables} relaciones entre métodos nombran a su destino en el código. ${ts ? '' : 'Sin typescript, los símbolos de TS y JS no se revisan.'}`.trim()]);
}

async function dibujo(b) {
  const mal = [], url = 'file://' + encodeURI(sitio) + '/index.html';
  const abrir = async (w, h, c) => { const p = await b.newPage({ viewport: { width: w, height: h }, colorScheme: c }); p.on('pageerror', (e) => mal.push('error de JavaScript: ' + e.message)); p.on('request', (r) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) mal.push('pide algo de afuera: ' + r.url()); }); await p.goto(url); await p.waitForTimeout(500); return p; };
  const [p, q] = await Promise.all([abrir(1500, 950, 'light'), abrir(390, 844, 'dark')]);
  if (!(await p.evaluate(() => !!window.PRLENS_APP?.M))) return [...mal, 'el motor no arrancó'];
  mal.push(...(await p.evaluate(() => {
    const X = PRLENS_APP, o = [], S = X.S, vistas = ['antes', 'cambios', 'despues'];
    const niveles = [0, 1, 2].filter((l) => Object.keys(X.M.N[l]).length).map((l) => [l]).concat(Object.keys(X.M.adentro).map((k) => [3, k]));
    const sel = (s) => [...document.querySelectorAll(s)].filter((x) => !x.hidden);
    for (const [l, fn] of niveles) {
      X.nivel(l, fn);
      const fl = l === 3 ? X.M.adentro[fn].flujos : X.M.flujos;
      for (const f of [...fl.map((x) => x.id), '']) {
        X.vista('cambios'); X.flujo(f);
        const t = `nivel ${fn || l}, ${f || 'todo'}: `, G = X.dibujo(), hs = [], lugares = JSON.stringify(G.pos);
        for (const r of G.lineas) for (let i = 1; i < r.p.length; i++) {
          const [a, b] = [r.p[i - 1], r.p[i]];
          if (a[1] === b[1]) hs.push([r, a[1], Math.min(a[0], b[0]), Math.max(a[0], b[0])]);
          for (const [id, c] of Object.entries(G.pos)) if (id !== r.e.a && id !== r.e.b && Math.max(a[0], b[0]) > c.x + 1 && Math.min(a[0], b[0]) < c.x + c.w - 1 && Math.max(a[1], b[1]) > c.y + 1 && Math.min(a[1], b[1]) < c.y + c.h - 1) o.push(t + r.e.id + ' pasa sobre ' + id);
        }
        hs.forEach((z, i) => hs.slice(i + 1).forEach((w) => { if (z[0] !== w[0] && Math.abs(z[1] - w[1]) < 3 && Math.min(z[3], w[3]) - Math.max(z[2], w[2]) > 4) o.push(t + z[0].e.id + ' se superpone con ' + w[0].e.id); }));
        for (const g of document.querySelectorAll('.nd .tg')) g.remove();
        for (const n of document.querySelectorAll('.nd')) if (n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1) o.push(t + 'no entra el texto de ' + n.dataset.n);
        for (const v of vistas) {
          X.vista(v);
          if (JSON.stringify(X.dibujo().pos) !== lugares) o.push(t + 'las cajas se mueven al pasar a ' + v);
          const N = l === 3 ? X.M.adentro[fn].N : X.M.N[l], k = v === 'antes' ? 'A' : 'D';
          if (v !== 'cambios') for (const n of sel('.nd')) if (!N[n.dataset.n][k]) o.push(t + n.dataset.n + ' aparece en ' + v + ' y no existe ahí');
          for (const s of X.dibujo().st || []) { X.irPaso(s.i); if (sel('.nd.cur').length < (s.a === s.b ? 1 : 2)) o.push(`${t}${v}, paso ${s.i + 1}: no se ven las dos cajas`); }
        }
      }
      X.vista('cambios'); X.flujo('');
      for (const n of [...document.querySelectorAll('.nd')].map((x) => x.dataset.n)) { X.irCaja(l, n); if (document.getElementById('nodo').hidden || !document.querySelector('#nodo h3').textContent) o.push(`el panel de ${n} no abre`); }
    }
    let i = 0; while (!document.getElementById('atras').hidden && i++ < 40) X.atras();
    if (i > 35) o.push('Volver no termina nunca');
    return [...new Set(o)];
  })));
  if (capturas) {
    fs.mkdirSync(capturas, { recursive: true });
    const foto = async (n, f) => { await p.evaluate(f); await p.waitForTimeout(450); await p.screenshot({ path: path.join(capturas, n + '.png') }); };
    await p.reload(); await p.waitForTimeout(400);
    await foto('1-sistema', () => PRLENS_APP.nivel(0));
    await foto('2-archivos-cambios', () => { PRLENS_APP.nivel(1); PRLENS_APP.flujo(''); });
    await foto('3-archivos-antes', () => PRLENS_APP.vista('antes'));
    await foto('4-metodos-paso', () => { const X = PRLENS_APP; X.vista('cambios'); X.nivel(2); if (X.M.flujos[0]) { X.flujo(X.M.flujos[0].id); X.irPaso(Math.min(3, X.dibujo().st.length - 1)); } });
    await foto('5-panel', () => { const X = PRLENS_APP, n = Object.values(X.M.N[2]).find((x) => x.e === 'cambio') || Object.values(X.M.N[1]).find((x) => !x.ext); X.irCaja(X.M.N[2][n.id] ? 2 : 1, n.id); });
    if (await p.evaluate(() => Object.keys(PRLENS_APP.M.adentro).length)) await foto('6-adentro', () => PRLENS_APP.nivel(3));
  }
  if (await q.evaluate(() => PRLENS_APP.M.flujos.length)) await q.click('#next');
  await q.waitForTimeout(400);
  if (capturas) { await q.locator('#stage').scrollIntoViewIfNeeded(); await q.screenshot({ path: path.join(capturas, '7-celular.png') }); }
  if (await q.evaluate(() => document.documentElement.scrollWidth > innerWidth)) mal.push('desborda en 390 px');
  return [...new Set(mal)];
}
