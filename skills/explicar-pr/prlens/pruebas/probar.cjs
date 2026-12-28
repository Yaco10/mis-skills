#!/usr/bin/env node
// Pruebas de PRLens. Uso: node probar.cjs [--modulos <node_modules con typescript y playwright-core>] [--capturas <carpeta>]
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const raiz = path.join(__dirname, '..'), { preparar } = require('../sitio/contrato.js'), armar = require('./repo-ejemplo.cjs');
const args = process.argv.slice(2), op = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
const extra = op('--modulos') ? ['--modulos', path.resolve(op('--modulos'))] : [];
const cargar = (f) => { const window = {}; new Function('window', fs.readFileSync(path.join(raiz, f), 'utf8'))(window); return window.PRLENS; };
const correr = (f, ...a) => { const r = spawnSync(process.execPath, [path.join(raiz, f), ...a], { encoding: 'utf8' }); return { ...r, todo: r.stdout + r.stderr }; };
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
prueba('el extractor lee el repositorio del ejemplo', () => {
  const x = correr('extraer.cjs', r.dir, 'HEAD~1', 'HEAD', ...extra);
  assert.strictEqual(x.status, 0, x.todo);
  for (const e of [`base ${r.base}`, /reglas\.ts {2}\[movido, antes src\/util\/reglas\.ts/, /cambio función registrar_prestamo \(línea 3-13, antes base\/001_inicial\.sql:9\)/]) assert(e.test ? e.test(x.stdout) : x.stdout.includes(e), 'falta ' + e);
  if (!/Sin símbolos de TypeScript/.test(x.stdout)) assert(/trasladado función sumarDias \(línea 17-21, vino de src\/util\/fechas\.ts:1 sin cambios\)/.test(x.stdout), x.stdout);
});
prueba('el extractor avisa si el PR ya está integrado', () => { const x = correr('extraer.cjs', r.dir, 'HEAD', 'HEAD~1'); assert(x.status === 1 && /ya está integrado/.test(x.todo)); });
prueba('el ejemplo pasa estructura, referencias y dibujo', () => { const x = correr('comprobar.cjs', sitio(ejemplo, 'ok'), '--repo', r.dir, ...extra, ...(op('--capturas') ? ['--capturas', op('--capturas')] : [])); console.log(x.stdout.replace(/^/gm, '        ').trimEnd()); assert.strictEqual(x.status, 0, x.todo); });
prueba('detecta una línea equivocada', () => { const x = correr('comprobar.cjs', sitio(ejemplo.replace("en: 'f-pantalla', l: 8", "en: 'f-pantalla', l: 2"), 'linea'), '--repo', r.dir, '--sin-dibujo', ...extra); assert(x.status === 1 && /alPrestar no está en src\/pantalla\/prestar\.ts:2/.test(x.stdout), x.todo); });
prueba('detecta un archivo intacto que figura cambiado', () => { const x = correr('comprobar.cjs', sitio(ejemplo.replace("id: 'f-correo', n: 'avisos/correo.ts', col: 3, en: 's-app',", "id: 'f-correo', n: 'avisos/correo.ts', col: 3, en: 's-app', e: 'cambio', antes: 'a', despues: 'b',"), 'estado'), '--repo', r.dir, '--sin-dibujo', ...extra); assert(x.status === 1 && /no está en el diff/.test(x.stdout), x.todo); });
prueba('el gasto se suma sin contar dos veces la misma respuesta', () => {
  const f = path.join(tmp, 'c.jsonl'), g = path.join(tmp, 'x.jsonl'), uso = (id, o) => JSON.stringify({ message: { id, usage: { input_tokens: 1, cache_creation_input_tokens: 10, cache_read_input_tokens: 100, output_tokens: o } } });
  fs.writeFileSync(f, [uso('a', 2), uso('a', 5), uso('b', 7), 'línea rota'].join('\n'));
  assert(/primera vez: 22\n.*caché: 200\nEscrito: 12\n/.test(correr('gasto.cjs', 'claude', f).stdout));
  const t = (i, c, o) => JSON.stringify({ payload: { type: 'token_count', info: { total_token_usage: { input_tokens: i, cached_input_tokens: c, output_tokens: o } } } });
  fs.writeFileSync(g, [t(50, 10, 1), t(90, 60, 4)].join('\n'));
  assert(/primera vez: 30\n.*caché: 60\nEscrito: 4\n/.test(correr('gasto.cjs', 'codex', g).stdout));
  assert.strictEqual(correr('gasto.cjs', 'codex', f).status, 1);
});
r.borrar(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(mal ? `\n${mal} pruebas fallaron` : '\nTodas las pruebas pasaron'); process.exit(mal ? 1 : 0);
