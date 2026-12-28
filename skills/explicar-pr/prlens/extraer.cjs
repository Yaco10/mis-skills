#!/usr/bin/env node
// Lista lo que se puede saber de un PR sin interpretar nada: archivos, símbolos, líneas, importaciones y consumidores.
// Uso: node extraer.cjs <repo> <rama destino o commit> <head del PR> [--json] [--modulos <node_modules>]
const R = require('./repo.cjs');
const args = process.argv.slice(2), op = (k) => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1]; };
const modulos = op('--modulos'), json = args.includes('--json');
const [repo, destino, cabeza] = args.filter((a) => a !== '--json');
const salir = (t) => { console.error(t); process.exit(1); };
if (!repo || !destino || !cabeza) salir('Uso: node extraer.cjs <repo> <rama destino o commit> <head del PR> [--json] [--modulos <node_modules>]');
const head = R.commit(repo, cabeza), dest = R.commit(repo, destino);
if (!head || !dest) salir(`No encuentro el commit ${head ? destino : cabeza} en ${repo}. Puede faltar un git fetch.`);
const base = R.intentar(() => R.git(repo, 'merge-base', dest, head).trim());
if (!base) salir('Los dos commits no tienen historia en común.');
if (base === head) salir(`${cabeza} ya está integrado en ${destino}. Pasá como destino el primer padre del merge: <merge>^1`);

const ts = R.modulo(repo, 'typescript', modulos);
const lista = R.cambios(repo, base, head);
const impA = R.importaciones(repo, base), impD = R.importaciones(repo, head);
const quien = (m, ruta) => [...m].filter(([, s]) => s.has(ruta)).map(([k]) => k).sort();
const enDiff = new Set(lista.flatMap((c) => [c.ruta, c.antes]).filter(Boolean));
const adelante = +R.git(repo, 'rev-list', '--count', `${base}..${dest}`);

for (const c of lista) {
  c.prueba = R.PRUEBA.test(c.ruta);
  c.legible = /\.sql$/.test(c.ruta) || (R.CODIGO.test(c.ruta) && !!ts);
  if (!c.legible || c.prueba) continue;
  const a = c.antes ? R.contenido(repo, base, c.antes) : null, d = c.e === 'D' ? null : R.contenido(repo, head, c.ruta);
  c.simbolos = R.comparar(R.simbolos(c.antes || c.ruta, a, ts), R.simbolos(c.ruta, d, ts));
  if (/\.sql$/.test(c.ruta)) for (const s of c.simbolos) if (s.e === 'nuevo' && s.d.tipo === 'función') { const p = R.definicionPrevia(repo, base, s.d, c.ruta); if (p) { s.previa = `${p.ruta}:${p.linea}`; s.e = p.s.propio === s.d.propio ? 'igual' : 'cambio'; s.firma = p.s.firma !== s.d.firma; } }
  c.usanAntes = c.antes ? quien(impA, c.antes) : [];
  c.usan = c.e === 'D' ? [] : quien(impD, c.ruta);
  const ia = impA.get(c.antes) || new Set(), id = impD.get(c.ruta) || new Set();
  c.importaMas = [...id].filter((x) => !ia.has(x)); c.importaMenos = [...ia].filter((x) => !id.has(x));
}
// Un símbolo que desaparece de un archivo y aparece en otro es un traslado probable.
const deTodos = lista.flatMap((c) => (c.simbolos || []).map((s) => ({ c, s })));
for (const x of deTodos) if (x.s.e === 'eliminado') {
  const y = deTodos.find((z) => z.s.e === 'nuevo' && !z.s.vino && z.c !== x.c && z.s.d.nombre === x.s.a.nombre);
  if (y) { x.s.fue = y.c.ruta; y.s.vino = x.c.antes; y.s.mismo = y.s.d.propio === x.s.a.propio; y.s.firma = y.s.d.firma !== x.s.a.firma; y.s.a = x.s.a; }
}
// Consumidores fuera del diff que nombran un símbolo que cambia. Son candidatos a impacto indirecto.
for (const c of lista) if (c.simbolos) for (const s of c.simbolos) {
  if (s.e === 'igual' || s.vino) continue;
  const x = s.d || s.a;
  if (!x.exporta || ['permiso', 'borrado', 'cambio de tabla', 'cambio de tipo'].includes(x.tipo)) continue;
  const corto = x.nombre.split('.').pop(), sql = /\.sql$/.test(c.ruta);
  const nombran = R.intentar(() => R.git(repo, 'grep', '-l', '-w', '-F', '-e', corto, head).split('\n').filter(Boolean).map((l) => l.slice(l.indexOf(':') + 1)), []);
  const importan = new Set([...c.usan, ...c.usanAntes]);
  s.afuera = nombran.filter((r) => !enDiff.has(r) && !R.PRUEBA.test(r) && (sql ? R.CODIGO.test(r) : importan.has(r)));
}

if (json) { const limpio = (k, v) => (['propio', 'completo', 'padre', 'a_', 'b'].includes(k) ? undefined : v); console.log(JSON.stringify({ base, head, archivos: lista }, limpio, 1)); process.exit(0); }

const E = { A: 'nuevo', M: 'cambió', D: 'eliminado', R: 'movido', T: 'cambió de tipo', C: 'copiado' }, p = console.log;
p(`base ${base}\nhead ${head}`);
if (adelante) p(`La rama destino tiene ${adelante} commits posteriores a la base. Este análisis no los incluye.`);
if (!ts && lista.some((c) => R.CODIGO.test(c.ruta))) p('Sin símbolos de TypeScript o JavaScript: no encontré el paquete typescript en el proyecto. Pasalo con --modulos.');
const rango = (s) => (s.ini === s.fin ? `${s.ini}` : `${s.ini}-${s.fin}`), varios = (l, n = 8) => l.slice(0, n).join(', ') + (l.length > n ? ` y ${l.length - n} más` : '');
const fuente = lista.filter((c) => c.simbolos), resto = lista.filter((c) => !c.simbolos);
for (const c of fuente) {
  p(`\n${c.ruta}  [${E[c.e] || c.e}${c.e === 'R' ? `, antes ${c.antes}, ${c.igualdad}% igual` : ''}]  +${c.mas} -${c.menos}`);
  const u = c.e === 'D' ? c.usanAntes : c.usan, ur = u.filter((x) => !R.PRUEBA.test(x));
  if (ur.length) p(`  lo importan${c.e === 'D' ? ' (antes)' : ''}: ${varios(ur)}`);
  const dejan = c.e === 'M' || c.e === 'R' ? c.usanAntes.filter((x) => !c.usan.includes(x) && !R.PRUEBA.test(x)) : [];
  if (dejan.length) p(`  dejan de importarlo: ${varios(dejan)}`);
  if (c.importaMas.length && c.e !== 'A') p(`  empieza a importar: ${varios(c.importaMas)}`);
  if (c.importaMas.length && c.e === 'A') p(`  importa: ${varios(c.importaMas, 12)}`);
  if (c.importaMenos.length && c.e !== 'D') p(`  deja de importar: ${varios(c.importaMenos)}`);
  // Constantes, tipos y permisos internos que solo aparecen o desaparecen van juntos en una línea.
  const menor = (s) => !s.vino && !s.fue && (s.e === 'nuevo' || s.e === 'eliminado') && (((s.d || s.a).tipo === 'constante' && !(s.d || s.a).exporta) || (s.d || s.a).tipo === 'permiso');
  const menores = c.simbolos.filter(menor), muestra = c.simbolos.filter((s) => s.e !== 'igual' && !menor(s)), iguales = c.simbolos.filter((s) => s.e === 'igual' && !(s.d || s.a).padre);
  for (const s of muestra) {
    const x = s.d || s.a, donde = s.previa ? `línea ${rango(s.d)}, antes ${s.previa}` : s.vino ? `línea ${rango(s.d)}, vino de ${s.vino}:${s.a.ini}${s.mismo ? ' sin cambios' : ' con cambios'}` : s.fue ? `antes línea ${rango(s.a)}, se fue a ${s.fue}` : s.a && s.d ? `línea ${rango(s.d)}, antes ${rango(s.a)}` : s.d ? `línea ${rango(s.d)}` : `antes línea ${rango(s.a)}`;
    p(`  - ${s.vino || s.fue ? 'trasladado' : s.e} ${x.tipo} ${s.clave.replace(/^(función|tabla|cambio de tabla|cambio de tipo|política|trigger|vista|tipo|índice|borrado|permiso) /, '')} (${donde})${s.firma ? (['interfaz', 'tipo', 'tabla'].includes(x.tipo) ? ' CONTRATO DISTINTO' : ' FIRMA DISTINTA') : ''}${x.exporta && !/\.sql$/.test(c.ruta) ? ' exportado' : ''}`);
    if (s.afuera?.length) p(`      lo usan fuera del diff: ${varios(s.afuera)}`);
  }
  if (menores.length) p(`  menores: ${varios(menores.map((s) => `${s.e} ${(s.d || s.a).nombre}:${(s.d || s.a).ini}`), 14)}`);
  if (iguales.length) p(`  sin cambios: ${varios(iguales.map((s) => `${s.d.nombre}:${s.d.ini}`), 14)}`);
}
if (resto.length) {
  p('\nPruebas, documentos y otros archivos sin símbolos');
  for (const c of resto) p(`  ${E[c.e] || c.e}  ${c.e === 'R' ? c.antes + ' → ' : ''}${c.ruta}  +${c.mas} -${c.menos}`);
}
p('\nTodo esto sale de git y del análisis sintáctico. Que un archivo importe a otro no prueba que lo llame, y las llamadas dinámicas no aparecen.');
