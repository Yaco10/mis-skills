#!/usr/bin/env node
// Pruebas del extractor, el cuaderno y el contador. No usan ningún modelo. Uso: node herramientas.cjs [--modulos <node_modules con typescript>]
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const H = path.join(__dirname, '../herramientas'), args = process.argv.slice(2), i = args.indexOf('--modulos'), extra = i < 0 ? [] : ['--modulos', path.resolve(args[i + 1])];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'explicar-pr-prueba-')), repo = path.join(tmp, 'repo'), cuaderno = path.join(tmp, 'cuaderno');
const correr = require('./correr.cjs'), nodo = (f, a, o = {}) => correr(path.join(H, f), a, { input: o.input, env: { EXPLICAR_PR_CUADERNO: cuaderno, ...o.env } });
const env = { ...process.env, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull, GIT_AUTHOR_NAME: 'x', GIT_AUTHOR_EMAIL: 'x@localhost', GIT_COMMITTER_NAME: 'x', GIT_COMMITTER_EMAIL: 'x@localhost' };
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
let mal = 0;
const prueba = (t, f) => { try { f(); console.log('bien  ' + t); } catch (e) { mal++; console.log('MAL   ' + t + '\n      ' + String(e.message).split('\n').slice(0, 16).join('\n      ')); } };
const poner = (archivos, mensaje) => { for (const [f, t] of Object.entries(archivos)) { const p = path.join(repo, f); if (t === null) fs.rmSync(p); else { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); } } git('add', '-A'); git('commit', '-qm', mensaje); return git('rev-parse', 'HEAD'); };

fs.mkdirSync(repo); git('init', '-q', '-b', 'main');
const CONTRATO = (extra) => `export interface Estante {\n  sacar(id: string): Promise<string>;\n${extra}}\n`;
const REGLAS = (a, cuerpo) => `const TOPE = 3;\nexport function puede(${a}): boolean {\n  ${cuerpo}\n}\nexport function vieja() { return TOPE; }\n`;
const TEST = (casos) => `import { describe, expect, it, vi } from 'vitest';\nimport { puede } from './reglas';\nimport { prestar } from './prestar';\n${casos}`;
poner({
  'src/contrato.ts': CONTRATO(''),
  'src/estante-real.ts': "import type { Estante } from './contrato';\nexport class EstanteReal implements Estante {\n  async sacar(id: string) { return id; }\n}\n",
  'src/estante-falso.ts': "import type { Estante } from './contrato';\nexport class EstanteFalso implements Estante {\n  async sacar(_: string) { return 'x'; }\n}\n",
  'src/reglas.ts': REGLAS('libros: number', 'return libros < TOPE;'),
  'src/index.ts': "export { puede } from './reglas';\n",
  'src/prestar.ts': "import { puede } from './reglas';\nimport type { Estante } from './contrato';\nexport async function prestar(e: Estante, id: string) {\n  if (!puede(1)) return null;\n  return e.sacar(id);\n}\n",
  'src/pantalla.ts': "import { puede } from './index';\nexport function pintar(n: number) { return puede(n) ? 'sí' : 'no'; }\n",
  'src/base.ts': "declare const cliente: { rpc(n: string, d?: object): Promise<unknown> };\nexport const anotarEnBase = () => cliente.rpc('anotar', {});\n",
  'src/generado.js': `var a=${'1+'.repeat(2000)}1;function anotar(){}anotar();x.rpc('anotar');\n`,
  'base/001_inicio.sql': 'CREATE FUNCTION anotar() RETURNS void LANGUAGE sql AS $$\n  SELECT 1;\n$$;\n',
  'src/reglas.test.ts': TEST("describe('reglas', () => {\n  it('deja llevar dos', () => { expect(puede(2)).toBe(true); });\n  it('corta en tres libros', () => { const total = 3; expect(puede(total)).toBe(false); });\n  it('se va', () => { expect(puede(9)).toBe(false); });\n  it('sigue igual', () => { expect(1).toBe(1); });\n});\n"),
}, 'antes');
git('checkout', '-q', '-b', 'cambio');
const head = poner({
  'src/contrato.ts': CONTRATO('  devolver(id: string): Promise<void>;\n'),
  'src/reglas.ts': REGLAS('libros: number, vencidos: number', 'return libros < TOPE && vencidos === 0;').replace(/export function vieja.*\n/, 'export function nueva() { return 1; }\n'),
  'src/prestar.ts': "import { puede } from './reglas';\nimport type { Estante } from './contrato';\nconst PASOS: Record<string, () => void> = {};\nexport async function prestar(e: Estante, id: string, avisar: (t: string) => void, paso: string) {\n  if (!puede(1, 0)) return null;\n  avisar(id);\n  PASOS[paso]();\n  await e.devolver(id);\n  return e.sacar(id);\n}\n",
  'src/pantalla.ts': "import { puede } from './index';\nexport function pintar(n: number) { return puede(n, 0) ? 'sí' : 'no'; }\n",
  'base/002_anotar.sql': 'CREATE OR REPLACE FUNCTION anotar() RETURNS void LANGUAGE sql AS $$\n  SELECT 2;\n$$;\n',
  'src/reglas.test.ts': TEST("describe('reglas', () => {\n  it('deja llevar dos', () => { expect(puede(2, 0)).toBe(true); });\n  it('frena al llegar a tres', () => { const total = 3; expect(puede(total)).toBe(false); });\n  it('sigue igual', () => { expect(1).toBe(1); });\n  it.each([[1], [2]])('acepta %s', (n) => { expect(puede(n, 0)).toBe(true); });\n});\nif (process.env.NADA) it.skip('salteado', () => {});\n"),
}, 'después');
const DE = ['--repo', repo, ...extra], PR = ['--head', 'cambio', '--rama-destino', 'main', ...DE], extraer = (...a) => nodo('extraer.cjs', ['informe', ...PR, ...a]);
const texto = extraer('--fresco'), todo = texto.stdout;
if (/Sin símbolos/.test(todo) || texto.status) { console.log(texto.todo.slice(0, 600)); console.log('\nFalta typescript: pasalo con --modulos'); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(1); }
const J = JSON.parse(nodo('extraer.cjs', ['json', ...PR]).stdout), rel = (de, a) => J.relaciones.find((r) => r.de === de && r.a === a), arch = (id) => J.archivos.find((f) => f.id === id), sim = (id) => J.archivos.flatMap((f) => f.simbolos || []).find((s) => s.id === id);
const RANGO = /^PR (\S+\.\.\S+)/.exec(todo)?.[1], consulta = (que, ...a) => nodo('extraer.cjs', [que, RANGO, ...a, ...DE]), ver = (...a) => consulta('ver', ...a);
const relaciones = (...a) => consulta('relaciones', ...a).stdout, losTests = consulta('tests').stdout;
const dice = (t, ...l) => { for (const x of l) assert(x.test ? x.test(t) : t.includes(x), `falta ${x} en\n${t}`); };
const tiene = (...l) => { for (const x of l) assert(x.test ? x.test(todo) : todo.includes(x), `falta ${x} en\n${todo}`); };

prueba('firmas antes y después', () => { assert.deepStrictEqual(sim('reglas.puede').firma, { antes: 'export function puede(libros: number): boolean', despues: 'export function puede(libros: number, vencidos: number): boolean' }); tiene('firma + vencidos: number'); dice(ver('reglas.puede').stdout, '-export function puede(libros: number): boolean {', '+export function puede(libros: number, vencidos: number): boolean {'); });
prueba('contratos: qué miembro entra', () => { const f = sim('contrato.Estante').firma; assert.deepStrictEqual([f.sale, f.entra.length], [[], 1]); tiene(/contrato \+ devolver\(id: string\): Promise<void>/); });
prueba('símbolos nuevos y eliminados', () => { assert.strictEqual(sim('reglas.nueva').e, 'nuevo'); assert.strictEqual(sim('reglas.vieja').e, 'eliminado'); });
prueba('tests nuevos, cambiados, renombrados, eliminados e iguales', () => {
  const e = Object.fromEntries(arch('reglas.test.ts').casos.lista.map((c) => [c.nombre, c.e]));
  assert.deepStrictEqual(e, { 'deja llevar dos': 'cambio', 'frena al llegar a tres': 'renombrado', 'sigue igual': 'igual', 'acepta %s': 'nuevo', salteado: 'nuevo', 'se va': 'eliminado' });
  dice(losTests, 'se va', '(antes «corta en tres libros»)', 'acepta %s ← [[1], [2]]'); tiene('2 nuevos, 1 cambiados, 1 renombrados, 1 eliminados, 1 sin cambios');
});
prueba('llamada resuelta, con su línea', () => { const r = rel('prestar.prestar', 'reglas.puede'); assert(r && r.certeza === 'resuelta' && r.e === 'igual' && r.lineas.includes(5), JSON.stringify(r)); });
prueba('llamada a través de un archivo que reexporta', () => { const r = rel('pantalla.pintar', 'reglas.puede'); assert(r?.certeza === 'resuelta', JSON.stringify(J.relaciones)); });
prueba('llamada a través de una interfaz: no elige una implementación', () => {
  const d = J.dudas.find((x) => /sacar/.test(x.texto)); assert(d && /Estante/.test(d.motivo) && d.posibles.length === 2, JSON.stringify(J.dudas));
  assert(/\.devolver/.test(rel('prestar.prestar', 'contrato.Estante').nota) && /\.sacar/.test(rel('prestar.prestar', 'contrato.Estante').nota), 'no nombra los dos miembros');
  for (const c of d.posibles) assert.strictEqual(rel('prestar.prestar', c).e, 'posible');
});
prueba('función recibida como parámetro queda sin resolver', () => assert(J.dudas.some((d) => d.texto === 'avisar' && /recibida como parámetro/.test(d.motivo)), JSON.stringify(J.dudas)));
prueba('función elegida al ejecutar queda sin resolver', () => assert(J.dudas.some((d) => /PASOS\[/.test(d.texto) && d.motivo), JSON.stringify(J.dudas)));
prueba('función SQL redefinida: definición previa y consumidor fuera del diff', () => {
  const s = sim('002_anotar.anotar'); assert(s.e === 'cambio' && s.rutaAntes === 'base/001_inicio.sql' && s.iniAntes === 1, JSON.stringify(s));
  const r = rel('base.anotarEnBase', '002_anotar.anotar'); assert(r?.tipo === 'red' && r.certeza === 'literal', JSON.stringify(J.relaciones)); tiene(/fuera del diff lo usan base\.anotarEnBase \[red\] \(src\/base\.ts:2\)/); assert(!J.relaciones.some((y) => /generado/.test(y.de)), 'leyó un archivo minificado');
});
prueba('todo archivo y símbolo cambiado aparece en el informe', () => { for (const f of J.archivos) { assert(todo.includes(f.ruta), f.ruta); for (const s of f.simbolos || []) if (s.e !== 'igual') assert(todo.includes(s.nombre), s.id); } });
prueba('cada id del informe se puede ver, antes y después', () => { const x = ver('reglas.puede'); assert(/^3\t-  return libros < TOPE;$/m.test(x.stdout) && /^3\t\+  return libros < TOPE && vencidos === 0;$/m.test(x.stdout) && /^4\t }$/m.test(x.stdout), x.todo); assert(!x.stdout.includes('prestar('), 'mostró de más'); });
prueba('la línea informada es la del símbolo en ese commit', () => { for (const f of J.archivos) for (const s of f.simbolos || []) if (s.ini) { const l = git('show', `${head}:${f.ruta}`).split('\n')[s.ini - 1]; assert(l.includes(s.nombre), `${s.id}:${s.ini} dice «${l}»`); } });

// Lo que falló en una corrida real: el agente no entendió la interfaz, no acertó los nombres y volvió a buscar a mano.
prueba('todo id que imprime el informe se puede pedir tal cual', () => {
  const ids = [...todo.matchAll(/^  [+~>-] (\S+)  /gm)].map((m) => m[1]), archivos = [...todo.matchAll(/  id (\S+)$/gm)].map((m) => m[1]); assert(ids.length >= 7 && archivos.length >= 5, `${ids.length} ${archivos.length}`);
  for (const id of [...ids, ...archivos]) for (const que of ['ver', 'relaciones']) { const x = consulta(que, id); assert(x.status === 0 && !x.stderr && /^(==|#) /.test(x.stdout), `${que} ${id}: ${x.todo.slice(0, 200)}`); }
});
prueba('los comandos que imprime el informe andan copiados y no llevan nada que un permiso no pueda leer', () => {
  const l = [...todo.matchAll(/^  (node .*)$/gm)].map((m) => m[1]); assert.strictEqual(l.length, 3, todo.slice(0, 900));
  for (const c of l) { assert(!/[$;|&<>`(){}*]|\bcd /.test(c), c); const [, f, ...a] = c.split(' '); assert(path.isAbsolute(f), f); const x = correr(f, a, { env: { EXPLICAR_PR_CUADERNO: cuaderno } }); assert(x.status === 0 && x.stdout && !x.stderr, c + '\n' + x.todo.slice(0, 300)); }
});
prueba('una carpeta en lugar de la rama destino: el error dice qué va ahí y qué ramas hay', () => { const x = nodo('extraer.cjs', ['informe', '--head', 'cambio', '--rama-destino', path.join(tmp, 'extraccion'), ...DE]); assert(x.status === 1 && /no una carpeta de salida/.test(x.stderr) && /por ejemplo: .*main/.test(x.stderr) && x.todo.length < 500, x.todo); });
prueba('la forma vieja, o un argumento de más, explica la nueva', () => {
  for (const a of [[repo, 'main', 'cambio'], ['informe', repo, 'main', 'cambio'], ['informe', ...PR, 'salida'], ['informe', '--head', 'cambio', '--repo', repo], ['informe', ...PR, '--ver', 'x'], ['ver', 'reglas.puede', ...DE]]) { const x = nodo('extraer.cjs', a); assert(x.status === 1 && !x.stdout && /--head|--rama-destino|<base>\.\.<head>/.test(x.stderr) && !/\n    at /.test(x.stderr), a.join(' ') + '\n' + x.todo); }
});
prueba('un nombre escrito de otra forma se encuentra igual', () => {
  const bien = ver('reglas.puede').stdout;
  for (const q of ['src/reglas.ts:puede', 'reglas.ts:puede', 'puede', 'src/reglas.ts:puede:2']) assert.strictEqual(ver(q).stdout, bien, q);
  dice(ver('src/prestar.ts:prestar,puede').stdout, '== prestar.prestar', '== reglas.puede');
});
prueba('lo que no existe sugiere, lo ambiguo no elige y lo demás sale igual', () => {
  const x = ver('reglas.pued'); assert(x.status === 1 && /Parecidos: .*reglas\.puede/.test(x.stderr), x.todo);
  const y = ver('anotar'); assert(y.status === 0 || /puede ser/.test(y.stderr), y.todo);
  const z = ver('nada', 'reglas.puede'); assert(z.status === 0 && /«nada»/.test(z.stderr) && z.stdout.includes('== reglas.puede'), z.todo);
});
prueba('con el id de un archivo sale todo lo que cambia en él, como en git', () => {
  for (const f of J.archivos.filter((y) => y.simbolos)) {
    const l = git('diff', '-U0', '-M', 'main...cambio', '--', f.ruta).split('\n').filter((t) => /^[+-](?![+-]{2} )/.test(t) && t.slice(1).trim()), v = ver(f.id).stdout.split('\n').map((t) => t.replace(/^\d+\t/, ''));
    const otra = f.simbolos.some((y) => y.rutaAntes); // se compara contra otra migración: lo que quedó igual va sin signo
    for (const t of l) assert(v.includes(t) || (otra && v.includes(' ' + t.slice(1))), `${f.id}: falta «${t}»`);
  }
});
prueba('ver un archivo no pesa más que el git diff al que reemplaza', () => {
  const largo = (n) => `export function larga(a: number) {\n${Array.from({ length: 90 }, (_, i) => `  a += ${i === 40 ? n : i};`).join('\n')}\n  return a;\n}\n`, d = path.join(tmp, 'peso'), g = (...a) => execFileSync('git', ['-C', d, ...a], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  fs.mkdirSync(d); g('init', '-q', '-b', 'main'); fs.writeFileSync(path.join(d, 'larga.ts'), largo(1)); g('add', '.'); g('commit', '-qm', 'a'); fs.writeFileSync(path.join(d, 'larga.ts'), largo(2)); g('commit', '-qam', 'b');
  const v = (...a) => nodo('extraer.cjs', ['ver', 'HEAD~1..HEAD', ...a, '--repo', d, ...extra], { env: { EXPLICAR_PR_CUADERNO: path.join(tmp, 'peso-cuaderno') } }).stdout; assert(v('larga.ts').length < g('diff', 'HEAD~1', 'HEAD').length, v('larga.ts')); dice(v('larga.ts'), '-  a += 1;', '+  a += 2;', 'igual'); assert(v('larga.ts', '--completo').includes('a += 80;') && v('larga.larga').length > v('larga.ts').length);
});
prueba('un símbolo o un archivo que el PR no toca también se puede pedir', () => { dice(ver('src/estante-real.ts:sacar').stdout, 'sin cambios', 'async sacar(id: string)'); const g = ver('src/generado.js'); dice(g.todo, 'no cambia en este PR', 'git show'); });
prueba('relaciones: quién lo usa, qué usa y qué no se resuelve', () => { dice(relaciones('reglas.puede'), 'lo usan', 'pantalla.pintar  src/pantalla.ts:2', 'prestar.prestar  src/prestar.ts:5'); dice(relaciones('prestar.prestar'), 'usa', 'no se puede resolver leyendo', 'avisar', 'PASOS[paso]'); });
prueba('explicar no calcula ni imprime nada del mapa, y armar uno no cambia el informe', () => {
  const f = () => path.join(path.dirname(execFileSync('find', [cuaderno, '-name', 'hechos.json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()), 'hechos.json'), h = () => JSON.parse(fs.readFileSync(f(), 'utf8'));
  assert(h().mapa === false && !h().relaciones.some((y) => y.lejos)); assert(!/prlens|mapa/i.test(todo), 'habla del mapa');
  const x = correr(path.join(H, '../prlens/armar.cjs'), [path.join(tmp, 'mapa'), RANGO, ...DE], { env: { EXPLICAR_PR_CUADERNO: cuaderno } }); assert.strictEqual(x.status, 0, x.todo); assert(h().mapa === true);
  const sin = (t) => t.replace(/^cuaderno .*$/m, ''); assert.strictEqual(sin(extraer().stdout), sin(todo)); assert(h().mapa === true, 'lo volvió a calcular');
});
prueba('el informe no trae lo que se pide aparte', () => { for (const t of ['deja llevar dos', 'export function puede', 'return ']) assert(!todo.includes(t), t); });

const dir = path.dirname(execFileSync('find', [cuaderno, '-name', 'hechos.json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()), hechos = path.join(dir, 'hechos.json'), marca = () => JSON.parse(fs.readFileSync(hechos, 'utf8')).calculado;
prueba('el segundo uso sale del cuaderno', () => { const a = marca(); extraer(); assert.strictEqual(marca(), a); });
prueba('cambiar de herramienta o de esquema invalida lo guardado', () => { for (const k of ['herramientas', 'esquema', 'typescript']) { const j = JSON.parse(fs.readFileSync(hechos, 'utf8')); j[k] = 'otro'; j.calculado = 'viejo'; fs.writeFileSync(hechos, JSON.stringify(j)); extraer(); assert.notStrictEqual(marca(), 'viejo', k); } });
prueba('un cuaderno roto se rehace', () => { fs.writeFileSync(hechos, '{"a":'); assert.strictEqual(extraer().status, 0); assert(marca()); });
prueba('interpretación y datos externos se guardan aparte, con fecha', () => {
  const g = (a, t) => nodo('cuaderno.cjs', ['guardar', dir, ...a], { input: t }); assert.strictEqual(g(['interpretacion', '--autor', 'prueba'], 'Separa reglas de pantalla.').status, 0); assert.strictEqual(g(['externo', 'pr'], 'CI: pasó').status, 0);
  const t = extraer().stdout; assert(/interpretaci/i.test(t) && /pr/.test(t), t.slice(0, 500));
  const l = nodo('cuaderno.cjs', ['leer', dir, 'interpretacion']).stdout + nodo('cuaderno.cjs', ['leer', dir, 'externo-pr']).stdout; assert(l.includes('Separa reglas') && l.includes('CI: pasó') && /no un hecho comprobado/.test(l) && /Volvé a consultar/.test(l), l);
  assert(!fs.readFileSync(hechos, 'utf8').includes('Separa reglas'));
});
prueba('el cuaderno solo lo lee su dueño', () => { if (process.platform !== 'win32') { assert.strictEqual(fs.statSync(dir).mode & 0o77, 0); assert.strictEqual(fs.statSync(hechos).mode & 0o77, 0); } });
prueba('lo guardado llega a un entorno que no puede escribir en esa carpeta', () => {
  if (process.getuid?.() === 0 || process.platform === 'win32') return;
  const casa = path.join(tmp, 'casa'), otra = path.join(tmp, 'tmp2'), en = { EXPLICAR_PR_CUADERNO: '', XDG_CACHE_HOME: casa, TMPDIR: otra }, corre = () => nodo('extraer.cjs', ['informe', ...PR], { env: en }).stdout; fs.mkdirSync(otra);
  corre(); const d = path.dirname(execFileSync('find', [casa, '-name', 'hechos.json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()); nodo('cuaderno.cjs', ['guardar', d, 'interpretacion', '--autor', 'primero'], { input: 'x', env: en });
  execFileSync('chmod', ['-R', 'a-w', casa], { stdio: 'ignore' }); try { const t = corre(); assert(t.includes(otra) && /interpretación de primero/.test(t), t.slice(0, 500)); } finally { execFileSync('chmod', ['-R', 'u+w', casa], { stdio: 'ignore' }); }
});
prueba('las instrucciones nombran archivos que existen', () => {
  const raiz = path.join(__dirname, '..'), docs = ['SKILL.md', 'README.md', ...fs.readdirSync(path.join(raiz, 'referencias')).map((f) => 'referencias/' + f)]; let n = 0;
  for (const f of docs) { const t = fs.readFileSync(path.join(raiz, f), 'utf8');
    for (const m of t.matchAll(/<skill>\/([\w./-]*\w)/g)) { n++; assert(fs.existsSync(path.join(raiz, m[1])), `${f}: ${m[1]}`); }
    for (const m of t.matchAll(/`((?:herramientas|prlens|pruebas|referencias)\/[\w./-]*)`/g)) { n++; assert(fs.existsSync(path.join(raiz, m[1])), `${f}: ${m[1]}`); }
    for (const m of t.matchAll(/\]\(([\w./-]+\.md)\)/g)) { n++; assert(fs.existsSync(path.join(raiz, path.dirname(f), m[1])), `${f}: ${m[1]}`); }
    for (const m of t.matchAll(/```json\n([\s\S]*?)```/g)) JSON.parse(m[1]); }
  const S = fs.readFileSync(path.join(raiz, 'SKILL.md'), 'utf8'); for (const o of ['informe', 'ver', 'relaciones', 'tests']) assert(S.includes('`' + o), o); assert(!/--ver\b|<repo> <destino>/.test(docs.map((f) => fs.readFileSync(path.join(raiz, f), 'utf8')).join('')), 'queda la interfaz vieja');
  assert(n > 25, 'solo ' + n);
});
prueba('un commit nuevo abre otro cuaderno y no hereda la interpretación', () => { git('checkout', '-q', 'cambio'); poner({ 'src/otro.ts': 'export const uno = 1;\n' }, 'otro'); const t = extraer().stdout; assert(t.includes('otro.ts') && !/ya hay|interpretaci[oó]n guardada/i.test(t), t.slice(0, 500)); });
prueba('no toca el repositorio', () => assert.strictEqual(git('status', '--porcelain'), ''));
prueba('un PR ya integrado se compara contra lo que había antes del merge', () => { git('checkout', '-q', 'main'); poner({ 'LEEME.md': 'x\n' }, 'sigue'); git('merge', '-q', '--no-ff', '-m', 'merge', 'cambio'); poner({ 'LEEME.md': 'y\n' }, 'después del merge'); const x = extraer(); assert(x.status === 0 && x.stdout.includes('src/reglas.ts') && !x.stdout.includes('LEEME'), x.todo.slice(0, 500)); });
prueba('lo que no encuentra lo dice', () => { const x = nodo('extraer.cjs', ['informe', '--head', 'no-existe', '--rama-destino', 'main', ...DE]); assert(x.status === 1 && /no-existe/.test(x.todo) && x.todo.length < 400, x.todo); });
prueba('el gasto se suma sin contar dos veces la misma respuesta', () => {
  const f = path.join(tmp, 'c.jsonl'), g = path.join(tmp, 'x.jsonl'), uso = (id, o) => JSON.stringify({ message: { id, usage: { input_tokens: 1, cache_creation_input_tokens: 10, cache_read_input_tokens: 100, output_tokens: o } } });
  fs.writeFileSync(f, [uso('a', 2), uso('a', 5), uso('b', 7), 'línea rota'].join('\n'));
  assert(/primera vez: 22\n.*caché: 200\nEscrito: 12\n/.test(nodo('gasto.cjs', ['claude', f]).stdout));
  const t = (i, c, o) => JSON.stringify({ payload: { type: 'token_count', info: { total_token_usage: { input_tokens: i, cached_input_tokens: c, output_tokens: o } } } });
  fs.writeFileSync(g, [t(50, 10, 1), t(90, 60, 4)].join('\n'));
  assert(/primera vez: 30\n.*caché: 60\nEscrito: 4\n/.test(nodo('gasto.cjs', ['codex', g]).stdout));
  assert.strictEqual(nodo('gasto.cjs', ['codex', f]).status, 1);
});
fs.rmSync(tmp, { recursive: true, force: true });
console.log(mal ? `\n${mal} pruebas fallaron` : '\nTodas las pruebas pasaron'); process.exit(mal ? 1 : 0);
