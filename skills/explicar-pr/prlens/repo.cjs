// Lectura determinista del repositorio: qué archivos y símbolos hay en un commit, y qué cambió entre dos.
// La usan extraer.cjs y comprobar.cjs. Solo lee: nunca cambia de rama ni toca archivos.
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');

const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
const intentar = (f, otro = null) => { try { return f(); } catch { return otro; } };
const commit = (repo, ref) => intentar(() => git(repo, 'rev-parse', '--verify', '--quiet', ref + '^{commit}').trim());
const contenido = (repo, sha, ruta) => intentar(() => git(repo, 'show', `${sha}:${ruta}`));
const listado = (repo, sha) => new Set(git(repo, 'ls-tree', '-r', '-z', '--name-only', sha).split('\0').filter(Boolean));

// Estado, ruta anterior y cantidad de líneas de cada archivo del diff.
function cambios(repo, base, head) {
  const est = git(repo, 'diff', '-M', '-z', '--name-status', base, head).split('\0'), r = [];
  for (let i = 0; i < est.length - 1; ) {
    const e = est[i++], mueve = e[0] === 'R' || e[0] === 'C';
    const antes = est[i++], ruta = mueve ? est[i++] : antes;
    r.push({ e: e[0], igualdad: mueve ? +e.slice(1) : null, ruta, antes: e[0] === 'A' ? null : antes });
  }
  const num = new Map(git(repo, 'diff', '-M', '--numstat', base, head, '--').split('\n').filter(Boolean).map((l) => { const [m, n, ...q] = l.split('\t'); return [q.join('\t'), [m, n]]; }));
  for (const c of r) {
    const k = [...num.keys()].find((x) => x === c.ruta || (c.e === 'R' && x.includes('=>') && x.replace(/\{(.*?) => (.*?)\}/, '$2').replace(/^.* => /, '').replace(/\/\//g, '/') === c.ruta));
    [c.mas, c.menos] = num.get(k) || ['?', '?'];
  }
  return r;
}

// Módulos ya instalados en el proyecto (typescript, playwright-core). No se instala nada.
function modulo(repo, nombre, extra) {
  const raices = [extra, repo && path.join(repo, 'node_modules')];
  if (repo) {
    const principal = intentar(() => path.dirname(git(repo, 'rev-parse', '--path-format=absolute', '--git-common-dir').trim()));
    const paquetes = intentar(() => git(repo, 'ls-files', '--', 'package.json', '*/package.json').split('\n').filter(Boolean), []);
    for (const r of [repo, principal]) if (r) for (const p of paquetes) raices.push(path.join(r, path.dirname(p), 'node_modules'));
  }
  for (const r of raices) if (r && fs.existsSync(path.join(r, nombre))) { const m = intentar(() => require(path.resolve(r, nombre))); if (m) return m; }
  return intentar(() => require(nombre));
}

const CODIGO = /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/;
const PRUEBA = /(\.|_)(test|spec)\.\w+$|(^|\/)(tests?|__tests__|e2e)\//;

// Símbolos con nombre: { clave, nombre, tipo, ini, fin, firma, propio, exporta }
function simbolos(ruta, texto, ts) {
  if (texto == null) return [];
  if (/\.sql$/.test(ruta)) return simbolosSql(texto);
  if (CODIGO.test(ruta) && ts) return simbolosTs(ruta, texto, ts);
  return [];
}

const plano = (s) => s.replace(/\/\*[\s\S]*?\*\/|(^|[^:"'`])\/\/.*$/gm, '$1').replace(/\s+/g, ' ').trim();

function simbolosTs(ruta, texto, ts) {
  const K = ts.SyntaxKind, sf = ts.createSourceFile(ruta, texto, ts.ScriptTarget.Latest, true, /x$/.test(ruta) ? ts.ScriptKind.TSX : undefined);
  const res = [], linea = (p) => sf.getLineAndCharacterOfPosition(p).line + 1;
  const esFuncion = (n) => n && (n.kind === K.ArrowFunction || n.kind === K.FunctionExpression);
  const funcionDe = (n) => { while (n && (n.kind === K.AsExpression || n.kind === K.SatisfiesExpression || n.kind === K.ParenthesizedExpression)) n = n.expression; return esFuncion(n) ? n : n?.kind === K.CallExpression ? n.arguments.find(esFuncion) : null; };
  const exporta = (n) => !!(ts.canHaveModifiers(n) && ts.getModifiers(n)?.some((m) => m.kind === K.ExportKeyword));
  const agregar = (nombre, tipo, n, cuerpo, padre, nombreNodo) => {
    const s = { nombre, clave: (padre ? padre.clave + '.' : '') + nombre, tipo, ini: linea((nombreNodo || n).getStart(sf)), fin: linea(n.getEnd()), a: n.getStart(sf), b: n.getEnd(), padre, exporta: padre ? false : exporta(n.kind === K.VariableDeclaration ? n.parent.parent : n) };
    s.firma = plano(texto.slice(s.a, cuerpo ? cuerpo.getStart(sf) : s.b));
    res.push(s);
    return s;
  };
  (function ver(n, padre) {
    let s = padre;
    if (n.kind === K.FunctionDeclaration) s = agregar(n.name?.text || 'default', 'función', n, n.body, padre, n.name);
    else if (n.kind === K.ClassDeclaration) s = agregar(n.name?.text || 'default', 'clase', n, null, padre, n.name);
    else if ((n.kind === K.MethodDeclaration || n.kind === K.Constructor) && padre?.tipo === 'clase') s = agregar(n.name?.getText(sf) || 'constructor', 'método', n, n.body, padre, n.name);
    else if (n.kind === K.InterfaceDeclaration) s = agregar(n.name.text, 'interfaz', n, null, padre, n.name);
    else if (n.kind === K.TypeAliasDeclaration) s = agregar(n.name.text, 'tipo', n, null, padre, n.name);
    else if (n.kind === K.EnumDeclaration) s = agregar(n.name.text, 'enum', n, null, padre, n.name);
    else if (n.kind === K.VariableDeclaration && n.name.kind === K.Identifier) {
      const f = funcionDe(n.initializer);
      if (f) s = agregar(n.name.text, 'función', n, f.body, padre, n.name);
      else if (!padre && n.parent.parent.parent === sf) s = agregar(n.name.text, 'constante', n, null, padre, n.name);
    } else if (n.kind === K.ExportAssignment) { const f = funcionDe(n.expression); if (f) s = agregar('default', 'función', n, f.body, padre); }
    ts.forEachChild(n, (h) => ver(h, s));
  })(sf, null);
  // Texto propio: sin lo que pertenece a otro símbolo de adentro, para no marcar al padre por un cambio del hijo.
  for (const s of res) {
    let t = '', p = s.a;
    for (const h of res.filter((x) => x.padre === s).sort((x, y) => x.a - y.a)) { t += texto.slice(p, h.a) + '§' + h.nombre; p = h.b; }
    s.propio = plano(t + texto.slice(p, s.b));
    s.completo = texto.slice(s.a, s.b);
    if (s.tipo === 'función' && /^use[A-Z]/.test(s.nombre)) s.tipo = 'hook';
    else if (s.tipo === 'función' && /x$/.test(ruta) && /^[A-Z]/.test(s.nombre)) s.tipo = 'componente';
  }
  return res;
}

function simbolosSql(texto) {
  const res = [], n = String.raw`((?:"[^"]+"|[\w]+)(?:\.(?:"[^"]+"|[\w]+))?)`;
  const linea = (p) => texto.slice(0, p).split('\n').length;
  const limpio = texto.replace(/--.*$/gm, (c) => ' '.repeat(c.length));
  const formas = [
    ['función', new RegExp(String.raw`create\s+(?:or\s+replace\s+)?function\s+${n}\s*\(`, 'gi')],
    ['tabla', new RegExp(String.raw`create\s+table\s+(?:if\s+not\s+exists\s+)?${n}`, 'gi')],
    ['cambio de tabla', new RegExp(String.raw`alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${n}`, 'gi')],
    ['cambio de tipo', new RegExp(String.raw`alter\s+type\s+${n}`, 'gi')],
    ['política', new RegExp(String.raw`create\s+policy\s+("[^"]+"|\w+)\s+on\s+${n}`, 'gi')],
    ['trigger', new RegExp(String.raw`create\s+(?:or\s+replace\s+)?(?:constraint\s+)?trigger\s+(\w+)`, 'gi')],
    ['vista', new RegExp(String.raw`create\s+(?:or\s+replace\s+)?(?:materialized\s+)?view\s+${n}`, 'gi')],
    ['tipo', new RegExp(String.raw`create\s+type\s+${n}`, 'gi')],
    ['índice', new RegExp(String.raw`create\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?(\w+)`, 'gi')],
    ['borrado', new RegExp(String.raw`drop\s+(?:function|table|policy|trigger|view|type|index)\s+(?:if\s+exists\s+)?${n}`, 'gi')],
    ['permiso', new RegExp(String.raw`(?:grant|revoke)\s+[\w\s,()]+?\s+on\s+(?:function\s+|table\s+|all\s+\w+\s+in\s+schema\s+)?${n}`, 'gi')],
  ];
  const cuerpos = [];
  for (const [tipo, re] of formas) for (const m of limpio.matchAll(re)) {
    if (cuerpos.some(([a, b]) => m.index > a && m.index < b)) continue;
    let fin;
    if (tipo === 'función') {
      const marca = /\$\w*\$/.exec(limpio.slice(m.index)), abre = marca ? m.index + marca.index : -1, cierra = marca ? limpio.indexOf(marca[0], abre + marca[0].length) : -1;
      fin = cierra > 0 ? limpio.indexOf(';', cierra) : limpio.indexOf(';', m.index);
      if (fin > 0) cuerpos.push([m.index, fin]);
    } else fin = limpio.indexOf(';', m.index);
    if (fin < 0) fin = limpio.length;
    const nombre = m[1].replace(/"/g, '') + (tipo === 'política' ? ' en ' + m[2].replace(/"/g, '') : '');
    const completo = limpio.slice(m.index, fin + 1);
    res.push({ nombre, clave: tipo + ' ' + nombre, tipo, ini: linea(m.index), fin: linea(fin), completo, propio: plano(completo), firma: plano(completo.split(/\$\w*\$/)[0]).replace(/^create or replace /i, 'create '), exporta: true });
  }
  return res.sort((a, b) => a.ini - b.ini);
}

const conFirma = (s) => !['constante', 'clase', 'enum'].includes(s.tipo);

// Compara dos listas de símbolos del mismo archivo.
function comparar(antes, despues) {
  const por = (l) => { const m = new Map(); for (const s of l) { let k = s.clave, i = 2; while (m.has(k)) k = `${s.clave}#${i++}`; m.set(k, s); } return m; };
  const A = por(antes), D = por(despues), r = [];
  for (const [k, d] of D) { const a = A.get(k); r.push({ clave: k, a, d, e: !a ? 'nuevo' : a.propio === d.propio ? 'igual' : 'cambio', firma: !!a && conFirma(d) && a.firma !== d.firma }); }
  for (const [k, a] of A) if (!D.has(k)) r.push({ clave: k, a, d: null, e: 'eliminado', firma: false });
  return r;
}

// En una serie de migraciones, la definición anterior de una función está en otro archivo.
function definicionPrevia(repo, base, sim, omitir) {
  const corto = sim.nombre.split('.').pop();
  const rutas = intentar(() => git(repo, 'grep', '-l', '-i', '-E', `function +(\\w+\\.)?"?${corto}"? *\\(`, base, '--', '*.sql').split('\n').filter(Boolean).map((l) => l.slice(l.indexOf(':') + 1)), []);
  let previa = null;
  for (const ruta of rutas.sort()) {
    if (ruta === omitir) continue;
    const s = simbolosSql(contenido(repo, base, ruta) || '').filter((x) => x.tipo === 'función' && x.nombre.split('.').pop() === corto).at(-1);
    const migra = /migrations?\//.test(ruta);
    if (s && (!previa || migra || !previa.migra)) previa = { ruta, linea: s.ini, s, migra };
  }
  return previa;
}

// Quién importa a quién en un commit. Mapa de archivo a lista de archivos.
function importaciones(repo, sha) {
  const todos = listado(repo, sha), alias = [];
  for (const t of todos) if (/(^|\/)tsconfig\.json$/.test(t)) {
    const crudo = (contenido(repo, sha, t) || '').replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1'), o = intentar(() => JSON.parse(crudo))?.compilerOptions;
    for (const [k, v] of Object.entries(o?.paths || {})) alias.push({ raiz: path.posix.dirname(t), de: k.replace(/\*$/, ''), a: path.posix.join(path.posix.dirname(t), o.baseUrl || '.', v[0].replace(/\*$/, '')) });
  }
  const buscar = (p) => { p = path.posix.normalize(p); const sin = p.replace(/\.(js|jsx|mjs)$/, ''); for (const b of [p, sin]) for (const x of ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.d.ts', '/index.ts', '/index.tsx', '/index.js']) if (todos.has(b + x)) return b + x; return null; };
  const mapa = new Map();
  const salida = intentar(() => git(repo, 'grep', '-n', '-E', String.raw`(from|import|require\()[[:space:]]*\(?["'][^"']+["']`, sha, '--', '*.ts', '*.tsx', '*.js', '*.jsx', '*.mjs', '*.cjs', '*.mts'), '');
  for (const l of salida.split('\n')) {
    const m = /^[^:]+:(.+?):(\d+):(.*)$/.exec(l);
    if (!m) continue;
    for (const q of m[3].matchAll(/(?:from|import|require\()\s*\(?["']([^"']+)["']/g)) {
      const de = q[1];
      let r = de.startsWith('.') ? buscar(path.posix.join(path.posix.dirname(m[1]), de)) : null;
      if (!r) for (const a of alias) if (de.startsWith(a.de) && (a.raiz === '.' || m[1].startsWith(a.raiz + '/'))) { r = buscar(a.a + (a.a.endsWith('/') || a.de === de ? '' : '/') + de.slice(a.de.length)); if (r) break; }
      if (r && r !== m[1]) { if (!mapa.has(m[1])) mapa.set(m[1], new Set()); mapa.get(m[1]).add(r); }
    }
  }
  return mapa;
}

module.exports = { git, intentar, commit, contenido, listado, cambios, modulo, simbolos, comparar, definicionPrevia, importaciones, CODIGO, PRUEBA };
