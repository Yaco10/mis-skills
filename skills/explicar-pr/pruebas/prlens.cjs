#!/usr/bin/env node
// Pruebas del mapa: contrato, armado, comprobación y dibujo. Uso: node prlens.cjs [--modulos <node_modules con typescript y playwright-core>] [--capturas <carpeta>]
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const raiz = path.join(__dirname, '../prlens'), { preparar } = require('../prlens/sitio/contrato.js'), armar = require('./repo-ejemplo.cjs');
const args = process.argv.slice(2), op = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
const extra = op('--modulos') ? ['--modulos', path.resolve(op('--modulos'))] : [];
const cargar = (f) => { const window = {}; new Function('window', fs.readFileSync(path.join(raiz, f), 'utf8'))(window); return window.PRLENS; };
const nodo = require('./correr.cjs'), correr = (f, ...a) => nodo(path.join(raiz, f), a);
let mal = 0;
const prueba = (t, f) => { try { f(); console.log('bien  ' + t); } catch (e) { mal++; console.log('MAL   ' + t + '\n      ' + String(e.message).split('\n').slice(0, 14).join('\n      ')); } };
const falla = (t, romper, espera) => prueba('detecta ' + t, () => { const d = cargar('ejemplo/datos.js'); romper(d); const { errores } = preparar(d); assert(errores.some((e) => espera.test(e)), 'no apareció ' + espera + ' en:\n' + errores.join('\n')); });
const caja = (d, id) => [...d.externos, ...d.sistema, ...d.archivos, ...d.metodos].find((x) => x.id === id);

prueba('los datos del ejemplo cumplen el contrato', () => { assert.deepStrictEqual(preparar(cargar('ejemplo/datos.js')).errores, []); });
prueba('las relaciones entre archivos se deducen con su antes y su después', () => {
  const { modelo } = preparar(cargar('ejemplo/datos.js')), e = (id) => modelo.E[1].find((x) => x.id === id);
  assert.deepStrictEqual([e('f-pantalla>f-cliente').A, e('f-pantalla>f-cliente').D], [true, false]);
  assert.deepStrictEqual([e('f-pantalla>f-prestar').A, e('f-pantalla>f-prestar').D], [false, true]);
  assert(e('f-pantalla>f-fechas').A && !e('f-pantalla>f-fechas').D);
});
prueba('un símbolo mudado aparece en su archivo viejo antes y en el nuevo después', () => { const { N } = preparar(cargar('ejemplo/datos.js')).modelo; assert(N[2]['m-dias@antes'].up === 'f-fechas' && N[2]['m-dias@antes'].A && !N[2]['m-dias@antes'].D && N[2]['m-dias'].up === 'f-reglas' && !N[2]['m-dias'].A); });
falla('otra versión del contrato', (d) => { d.version = 1; }, /contrato 1/);
falla('ids repetidos', (d) => { d.metodos.push({ ...d.metodos[0] }); }, /ya se usa/);
falla('campos mal escritos', (d) => { d.metodos[0].despúes = 'x'; }, /no existe el campo/);
falla('relaciones a cajas inexistentes', (d) => { d.relaciones.metodos.push('m-al>m-nada'); }, /caja que no existe/);
falla('tipos de relación inventados', (d) => { d.relaciones.metodos.push('m-habil>m-dias invoca'); }, /tipo «invoca»/);
falla('un paso después que usa algo eliminado', (d) => { d.flujos[0].pasos.push(['m-al>m-buscar', 'x', 'x']); }, /falta la relación m-al>m-buscar/);
falla('un paso antes que usa algo nuevo', (d) => { d.flujos[0].antes.push(['m-al>m-prestar', 'x', 'x']); }, /no existe en ese momento/);
falla('un método viejo dentro de un archivo nuevo', (d) => { caja(d, 'm-prestar').e = 'igual'; }, /existe antes, pero/);
falla('un método que sigue en un archivo eliminado', (d) => { delete caja(d, 'm-dias').enAntes; caja(d, 'm-dias').en = 'f-fechas'; }, /se elimina/);
falla('un cambio sin su antes', (d) => { delete caja(d, 'f-pantalla').antes; }, /necesita «antes» y «despues»/);
falla('un flujo que no dice cómo era antes', (d) => { delete d.flujos[1].antes; }, /falta «antes»/);
falla('textos sin completar', (d) => { d.pr.resumen = '{{RESUMEN}}'; }, /sin completar/);
falla('secretos', (d) => { d.riesgos.push('clave ' + 'sk-' + 'a1'.repeat(20)); }, /secreto/);

const r = armar(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prlens-prueba-'));
const sitio = (datos, n) => { const s = path.join(tmp, n); fs.cpSync(path.join(raiz, 'sitio'), s, { recursive: true }); fs.writeFileSync(path.join(s, 'datos.js'), datos); return s; };
const ejemplo = fs.readFileSync(path.join(raiz, 'ejemplo/datos.js'), 'utf8');
prueba('el ejemplo pasa estructura, referencias y dibujo', () => { const x = correr('comprobar.cjs', sitio(ejemplo, 'ok'), '--repo', r.dir, ...extra, ...(op('--capturas') ? ['--capturas', op('--capturas')] : [])); console.log(x.stdout.replace(/^/gm, '        ').trimEnd()); assert.strictEqual(x.status, 0, x.todo); });
prueba('detecta una línea equivocada', () => { const x = correr('comprobar.cjs', sitio(ejemplo.replace("en: 'f-pantalla', l: 8", "en: 'f-pantalla', l: 2"), 'linea'), '--repo', r.dir, '--sin-dibujo', ...extra); assert(x.status === 1 && /alPrestar no está en src\/pantalla\/prestar\.ts:2/.test(x.stdout), x.todo); });
prueba('detecta un archivo intacto que figura cambiado', () => { const x = correr('comprobar.cjs', sitio(ejemplo.replace("id: 'f-correo', n: 'avisos/correo.ts', col: 3, en: 's-app',", "id: 'f-correo', n: 'avisos/correo.ts', col: 3, en: 's-app', e: 'cambio', antes: 'a', despues: 'b',"), 'estado'), '--repo', r.dir, '--sin-dibujo', ...extra); assert(x.status === 1 && /no está en el diff/.test(x.stdout), x.todo); });
// El armador contra el mapa del ejemplo, que está escrito a mano. Las dos versiones tienen que decir lo mismo.
const cuaderno = path.join(tmp, 'cuaderno'), conCuaderno = { env: { EXPLICAR_PR_CUADERNO: cuaderno } }, armarMapa = (...a) => nodo(path.join(raiz, 'armar.cjs'), a, conCuaderno);
const leer = (d) => { const window = {}; new Function('window', fs.readFileSync(path.join(d, 'datos.js'), 'utf8'))(window); return window.PRLENS; };
const hayTs = !/Sin símbolos/.test(nodo(path.join(raiz, '../herramientas/extraer.cjs'), ['informe', '--head', 'HEAD', '--rama-destino', 'HEAD~1', '--repo', r.dir, '--fresco', ...extra], conCuaderno).stdout);
if (!hayTs) console.log('sin comprobar  el armado del mapa: falta typescript, pasalo con --modulos');
else {
  const m = path.join(tmp, 'armado'), notas = JSON.parse(fs.readFileSync(path.join(raiz, 'ejemplo/notas.json'), 'utf8')), con = (f, n) => { const d = path.join(tmp, n), N = structuredClone(notas); f(N); armarMapa(d, '--head', 'HEAD', '--rama-destino', 'HEAD~1', '--repo', r.dir, ...extra); fs.writeFileSync(path.join(d, 'notas.json'), JSON.stringify(N)); return armarMapa(d); };
  prueba('preparar el mapa propone cajas y no inventa flujos', () => { const x = armarMapa(m, '--head', 'HEAD', '--rama-destino', 'HEAD~1', '--repo', r.dir, ...extra); assert.strictEqual(x.status, 0, x.todo); for (const e of ['prestar-libro.prestarLibro (nuevo)', 'prestar.alPrestar (cambio)', 'cliente.registrarEnBase']) assert(x.stdout.includes(e), 'falta ' + e + ' en\n' + x.stdout); assert(!fs.existsSync(path.join(m, 'datos.js'))); });
  prueba('el mapa armado coincide con el escrito a mano: cajas, estados, líneas y relaciones', () => {
    fs.writeFileSync(path.join(m, 'notas.json'), JSON.stringify(notas)); const x = armarMapa(m); assert.strictEqual(x.status, 0, x.todo);
    const A = preparar(leer(m)).modelo, B = preparar(cargar('ejemplo/datos.js')).modelo;
    const cajas = (M, l) => Object.values(M.N[l]).filter((n) => !n.ext).map((n) => [n.n.replace(/^.*\//, ''), n.e, n.ruta, n.l, n.la, n.A, n.D].join(' ')).sort();
    for (const l of [1, 2]) assert.deepStrictEqual(cajas(A, l), cajas(B, l));
    const rel = (M) => M.E[2].map((e) => [M.N[2][e.a].n, M.N[2][e.b].n, e.tipo, e.A, e.D].join(' ')).sort();
    assert.deepStrictEqual(rel(A), rel(B));
    assert.deepStrictEqual(A.flujos.map((f) => f.id), B.flujos.map((f) => f.id));
  });
  prueba('el mapa armado pasa referencias y dibujo', () => { const x = correr('comprobar.cjs', m, '--repo', r.dir, ...extra); assert.strictEqual(x.status, 0, x.todo); });
  prueba('otra carpeta recupera las notas ya escritas para los mismos commits', () => { const d = path.join(tmp, 'otra'), x = armarMapa(d, '--head', 'HEAD', '--rama-destino', 'HEAD~1', '--repo', r.dir, ...extra); assert(/Recuperé las notas/.test(x.stdout) && fs.existsSync(path.join(d, 'datos.js')), x.todo); });
  prueba('una nota no puede cambiar la estructura', () => { const x = con((N) => { N.notas['cliente.buscarSocio'] = { que: 'x', l: 99 }; }, 'n1'); assert(x.status === 1 && /«l» lo pone la estructura/.test(x.todo), x.todo); });
  prueba('avisa si falta la nota de un archivo', () => { const x = con((N) => { delete N.notas['cliente.ts']; }, 'n2'); assert(x.status === 1 && /Falta la nota de estos archivos: cliente\.ts/.test(x.todo), x.todo); });
  prueba('avisa si una nota nombra algo que no existe', () => { const x = con((N) => { N.notas['cliente.nada'] = 'x'; }, 'n3'); assert(x.status === 1 && /cliente\.nada: no está en el análisis/.test(x.todo), x.todo); });
  prueba('dice qué cambia y quedó afuera del mapa', () => { const x = con((N) => { delete N.notas['prestar-libro.Motivo']; N.relaciones = N.relaciones.filter((t) => !t.includes('Motivo')); }, 'n4'); assert(x.status === 0 && /no están en el mapa: .*prestar-libro\.Motivo/.test(x.stdout), x.todo); });
}
r.borrar(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(mal ? `\n${mal} pruebas fallaron` : '\nTodas las pruebas pasaron'); process.exit(mal ? 1 : 0);
