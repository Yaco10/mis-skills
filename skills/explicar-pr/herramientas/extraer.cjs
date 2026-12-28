#!/usr/bin/env node
// Cuenta en texto corto lo que se puede saber de un PR sin interpretar nada.
// Uso: node extraer.cjs <repo> <rama destino o commit> <head del PR> [opciones]
//   --tests            todos los casos de prueba, sin recortar
//   --ver <id,id>      el código actual de esos símbolos, con las líneas quitadas intercaladas
//   --json             el análisis completo   --fresco  no usa lo guardado   --modulos <node_modules>
const R = require('./repo.cjs'), { analizar } = require('./analisis.cjs'), C = require('./cuaderno.cjs');
const args = process.argv.slice(2), op = (k) => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1]; }, si = (k) => { const i = args.indexOf(k); return i >= 0 && !!args.splice(i, 1); };
const modulos = op('--modulos'), ver = op('--ver'), json = si('--json'), fresco = si('--fresco'), todos = si('--tests');
const [repo, destino, cabeza] = args, salir = (t) => { console.error(t); process.exit(1); }, p = console.log;
if (!repo || !destino || !cabeza || args.length > 3) salir('Uso: node extraer.cjs <repo> <rama destino o commit> <head del PR> [--tests] [--ver <id,id>] [--json] [--fresco] [--modulos <node_modules>]');
let x;
try { x = analizar(repo, destino, cabeza, { modulos, fresco }); } catch (e) { salir(e.message); }
const { hechos: H, dir } = x, varios = (l, n = 8) => l.slice(0, n).join(', ') + (l.length > n ? ` y ${l.length - n} más` : '');
if (json) { p(JSON.stringify(H)); process.exit(0); }

const deId = new Map(H.archivos.flatMap((f) => (f.simbolos || []).map((s) => [s.id, { ...s, archivo: f.id, ruta: f.ruta, rutaVieja: s.rutaAntes || f.antes || f.ruta }])));
const contexto = new Map(H.contexto.map((s) => [s.id, s])), vecino = new Map(H.vecinos.map((v) => [v.id, v]));
// El código nuevo entero, con + en lo agregado y las líneas quitadas en su lugar, con - y su número de antes.
function juntar(x, y, ix, iy) {
  const L = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1)), r = [];
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  for (let i = 0, j = 0; i < x.length || j < y.length; ) {
    if (i < x.length && j < y.length && x[i] === y[j]) { r.push(`${iy + j}\t ${y[j]}`); i++; j++; }
    else if (i < x.length && (j >= y.length || L[i + 1][j] >= L[i][j + 1])) { r.push(`${ix + i}\t-${x[i]}`); i++; }
    else { r.push(`${iy + j}\t+${y[j]}`); j++; }
  }
  return r;
}
if (ver) {
  for (const id of ver.split(',')) {
    const s = deId.get(id) || contexto.get(id);
    if (!s) { p(`No hay ningún símbolo ${id}. Los nombres están en el informe.`); process.exitCode = 1; continue; }
    const tramo = (sha, ruta, a, b) => (R.contenido(repo, sha, ruta) || '').split('\n').slice(a - 1, b);
    const fin = s.fin || (s.ini && R.simbolos(s.ruta, R.contenido(repo, H.head, s.ruta), R.modulo(repo, 'typescript', modulos)).find((y) => y.ini === s.ini && y.nombre === s.nombre)?.fin);
    const x = s.finAntes && s.e !== 'igual' ? tramo(H.base, s.rutaVieja, s.iniAntes, s.finAntes) : null, y = fin ? tramo(H.head, s.ruta, s.ini, fin) : [];
    p(`== ${fin ? `${s.ruta}:${s.ini}-${fin}` : 'eliminado'}${x ? ` (antes ${s.rutaVieja}:${s.iniAntes}-${s.finAntes})` : ''}`);
    p((x ? juntar(x, y, s.iniAntes, s.ini) : y.map((l, i) => `${s.ini + i}\t ${l}`)).join('\n'));
  }
  process.exit();
}

const E = { A: 'nuevo', M: 'cambió', D: 'eliminado', R: 'movido', T: 'cambió de tipo', C: 'copiado' }, SIGNO = { nuevo: '+', cambio: '~', eliminado: '-', movido: '>', igual: '=' };
const corta = (t, n = 260) => (t.length > n ? t.slice(0, n) + '… (completa con --ver)' : t);
// De dos firmas largas muestra solo la parte distinta, con algo de contexto.
const parte = (a, b) => {
  if (a.length + b.length < 400) return [a, b];
  let i = 0, j = 0;
  while (i < a.length && a[i] === b[i]) i++;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const cabeza = a.slice(0, a.indexOf('(') + 1), desde = Math.max(0, i - 50), r = (t) => `${desde > cabeza.length ? cabeza + '… ' : ''}${t.slice(desde > cabeza.length ? desde : 0, t.length - Math.max(0, j - 30))}${j > 30 ? ' …' : ''}`;
  return [r(a), r(b)];
};
const rango = (a, b) => (a === b ? `${a}` : `${a}-${b}`);
p(`base ${H.base}\nhead ${H.head}`);
if (x.integrado) p(`Ya está integrado en ${destino} por ${x.integrado.slice(0, 10)}. Se compara contra el destino justo antes.`);
if (x.adelante) p(`La rama destino tiene ${x.adelante} commits posteriores a la base. Este análisis no los incluye.`);
if (!H.typescript && H.archivos.some((c) => R.CODIGO.test(c.ruta))) p('Sin símbolos, llamadas ni tests de TypeScript o JavaScript: no encontré el paquete typescript en el proyecto. Pasalo con --modulos.');
if (dir) { p(`cuaderno ${dir}`); for (const l of C.resumen(dir)) p('  ya hay ' + l); } else p('Sin cuaderno: no encontré dónde escribir. El análisis no se guarda.');
p('\nSignos: + nuevo, ~ cambió, - eliminado, > movido. En las relaciones, + se agrega y - se quita. El número es la línea. Las rutas de los nombres cortos de afuera están al final.');

const porDe = new Map(), porA = new Map(), poner = (m, k, r) => m.set(k, [...(m.get(k) || []), r]);
for (const r of H.relaciones) if (!r.lejos) { poner(porDe, r.de, r); poner(porA, r.a, r); }
const mostrados = new Set(), archivoDe = (id) => deId.get(id)?.archivo || contexto.get(id)?.archivo || (vecino.has(id) ? id : H.archivos.find((f) => f.id === id)?.id);
const nom = (id, desde) => { const a = archivoDe(id); if (vecino.has(a)) mostrados.add(a); return a && a === desde ? deId.get(id)?.clave.replace(/^función /, '') || id : id; };
const uno = (r, otro, desde) => (r.e === 'nuevo' ? '+' : r.e === 'eliminado' ? '-' : '') + nom(otro, desde) + (r.lineas[0] ? ':' + r.lineas[0] : r.lineasAntes?.[0] ? ':antes ' + r.lineasAntes[0] : '') + (r.tipo === 'llama' ? '' : ` [${r.tipo}]`) + (r.certeza === 'contrato' ? ` [${r.e === 'posible' ? 'posible, ' : ''}${r.nota.startsWith('.') ? 'usa ' + r.nota : r.nota}]` : r.certeza === 'nombre' ? ' [por nombre]' : '');
const esPrueba = (id) => R.PRUEBA.test(H.archivos.find((f) => f.id === archivoDe(id))?.ruta || vecino.get(archivoDe(id))?.ruta || '');
const cambia = (id) => deId.has(id) && deId.get(id).e !== 'igual';

for (const c of H.archivos.filter((f) => f.simbolos)) {
  p(`\n${c.ruta}  [${E[c.e] || c.e}${c.e === 'R' ? `, antes ${c.antes}, ${c.igualdad}% igual` : ''}]  +${c.mas} -${c.menos}  ${c.id}`);
  const usan = c.usan.filter((r) => !esPrueba(r)), lista = (l, n) => varios(l.map((r) => nom(r)), n);
  if (usan.length) p(`  lo importan: ${lista(usan)}`);
  if (c.e !== 'A' && c.dejan.length) p(`  ${c.e === 'D' ? 'lo importaban' : 'dejan de importarlo'}: ${lista(c.dejan)}`);
  if (c.importaMas.length) p(`  ${c.e === 'A' ? 'importa' : 'empieza a importar'}: ${lista(c.importaMas, 12)}`);
  if (c.importaMenos.length && c.e !== 'D') p(`  deja de importar: ${lista(c.importaMenos)}`);
  // Constantes, tipos y permisos internos que solo aparecen o desaparecen van juntos en una línea.
  const menor = (s) => (s.e === 'nuevo' || s.e === 'eliminado') && ((s.tipo === 'constante' && !s.exporta) || s.tipo === 'permiso');
  for (const s of c.simbolos.filter((y) => y.e !== 'igual' && !menor(y))) {
    const hoy = s.ini && !s.fue ? ':' + rango(s.ini, s.fin) : '', antes = s.iniAntes ? `${s.rutaAntes ? s.rutaAntes + ':' : ''}${rango(s.iniAntes, s.finAntes)}` : '';
    const donde = s.fue ? ` se fue a ${s.fue}, estaba en ${antes}` : [hoy, s.vino ? ` vino de ${antes}, ${s.mismo ? 'sin cambios' : 'con cambios'}` : antes ? ` (antes ${antes})` : ''].join('');
    p(`  ${SIGNO[s.e]} ${s.tipo} ${s.clave.replace(/^(función|tabla|cambio de tabla|cambio de tipo|política|trigger|vista|tipo|índice|borrado|permiso) /, '')}${donde}${s.exporta ? ' exportado' : ''}`);
    if (s.firma?.antes) { const [a, b] = parte(s.firma.antes, s.firma.despues); p(`      firma antes:   ${corta(a, 500)}\n      firma después: ${corta(b, 500)}`); }
    else if (s.firma) p(`      contrato: ${corta([...(s.firma.cabeza ? [`${s.firma.cabeza[0]} pasa a ${s.firma.cabeza[1]}`] : []), ...s.firma.sale.map((y) => '- ' + y), ...s.firma.entra.map((y) => '+ ' + y)].join('  ') || 'solo cambia el orden', 900)}`);
    const sale = (porDe.get(s.id) || []).filter((r) => !esPrueba(r.a) && !(r.tipo === 'llama' && (porDe.get(s.id) || []).some((q) => q !== r && q.a.startsWith(r.a + '.'))));
    const distintas = sale.filter((r) => r.e !== 'igual'), iguales = sale.filter((r) => r.e === 'igual');
    if (distintas.length) p(`      usa: ${varios(distintas.map((r) => uno(r, r.a, c.id)), 14)}`);
    if (iguales.length) p(`      sigue usando: ${varios(iguales.map((r) => uno(r, r.a, c.id)), 8)}`);
    // Quien también cambia y está en este archivo ya lo dijo en su propia línea.
    const entra = (porA.get(s.id) || []).filter((r) => !esPrueba(r.de) && !(cambia(r.de) && archivoDe(r.de) === c.id));
    if (entra.length) p(`      lo usan: ${varios(entra.map((r) => uno(r, r.de, c.id) + (archivoDe(r.de) && vecino.has(archivoDe(r.de)) ? ' (fuera del diff)' : '')), 10)}`);
    const vistos = new Set((porA.get(s.id) || []).map((r) => archivoDe(r.de))), nombran = (s.nombran || []).filter((r) => !vistos.has(r) && !esPrueba(r));
    if (nombran.length) p(`      lo nombran fuera del diff: ${lista(nombran)}`);
  }
  const menores = c.simbolos.filter(menor), iguales = c.simbolos.filter((s) => s.e === 'igual' && !s.adentro);
  if (menores.length) p(`  menores: ${varios(menores.map((s) => `${SIGNO[s.e]}${s.nombre}:${s.ini || 'antes ' + s.iniAntes}`), 14)}`);
  if (iguales.length) p(`  sin cambios: ${varios(iguales.map((s) => `${s.nombre}:${s.ini}`), 10)}`);
}

const dudas = H.dudas.filter((d) => !esPrueba(d.de));
if (dudas.length) {
  p('\nLlamadas que no se pueden resolver leyendo');
  for (const d of dudas.slice(0, 25)) p(`  ${nom(d.de)}:${d.linea}  ${d.texto}  ${d.motivo}${d.posibles ? `. Puede ser ${varios(d.posibles.map((y) => nom(y)), 4)}` : ''}`);
  if (dudas.length > 25) p(`  y ${dudas.length - 25} más, en --json`);
}

const pruebas = H.archivos.filter((f) => f.casos);
if (pruebas.length) {
  p('\nTests del PR');
  for (const f of pruebas) {
    const l = f.casos.lista, cuenta = (e) => l.filter((c) => c.e === e).length, otros = l.filter((c) => c.e !== 'igual'), tope = todos ? Infinity : 10;
    p(`  ${f.ruta}  [${E[f.e]}]  ${['nuevo', 'cambio', 'renombrado', 'eliminado', 'igual'].map((e) => [cuenta(e), { nuevo: 'nuevos', cambio: 'cambiados', renombrado: 'renombrados', eliminado: 'eliminados', igual: 'sin cambios' }[e]]).filter(([n]) => n).map((y) => y.join(' ')).join(', ')}${f.casos.ayudas ? '. Cambian datos o ayudas del archivo' : ''}`);
    let grupo = '';
    for (const c of otros.slice(0, tope)) {
      const g = c.grupo.join(' › ');
      if (g !== grupo) { grupo = g; if (g) p(`    ${g}`); }
      p(`    ${c.e === 'renombrado' ? '~' : SIGNO[c.e]} ${c.ini ? ':' + c.ini : 'antes :' + c.iniAntes} ${c.nombre}${c.tabla && /%|\$/.test(c.nombre) ? ` ← ${c.tabla.length > 90 ? c.tabla.slice(0, 90) + '…' : c.tabla}` : ''}${c.nombreAntes ? ` (antes «${c.nombreAntes}»)` : ''}`);
    }
    if (otros.length > tope) p(`    y ${otros.length - tope} más, con --tests`);
  }
}
// Que un test nombre un símbolo no prueba que lo cubra. Que ninguno lo nombre sí es un dato.
const cod = [...deId.values()].filter((s) => ['nuevo', 'cambio', 'movido'].includes(s.e) && !s.fue && s.exporta && !s.adentro && ['función', 'componente', 'hook', 'clase'].includes(s.tipo));
if (cod.length && H.typescript) {
  const con = (s) => [...new Set((porA.get(s.id) || []).concat(...H.relaciones.filter((r) => r.a.startsWith(s.id + '.'))).filter((r) => r.e !== 'eliminado' && esPrueba(r.de)).map((r) => archivoDe(r.de)))];
  const lista = cod.map((s) => [s, con(s)]), sin = lista.filter(([, t]) => !t.length), porTest = new Map();
  for (const [s, t] of lista) for (const f of t) { if (vecino.has(f)) mostrados.add(f); poner(porTest, f, s.id); }
  if (porTest.size) p(`  Qué usa cada test, de lo exportado que cambia: ${[...porTest].map(([f, l]) => `${f} → ${varios(l, 6)}`).join('; ')}`);
  if (sin.length) p(`  Ningún test llama directo a: ${varios(sin.map(([s]) => s.id), 20)}`);
}

const resto = H.archivos.filter((c) => !c.simbolos && !c.casos);
if (resto.length) { p('\nDocumentos y otros archivos sin símbolos'); for (const c of resto) p(`  ${E[c.e] || c.e}  ${c.antes ? c.antes + ' → ' : ''}${c.ruta}  +${c.mas} -${c.menos}`); }
if (mostrados.size) { p('\nArchivos fuera del diff nombrados arriba'); for (const id of [...mostrados].sort()) p(`  ${id}  ${vecino.get(id).ruta}`); }
p(`\nTodo sale de git y del código escrito, no de una ejecución: una llamada de esta lista puede no ocurrir, y el orden no es el de ejecución.${H.paquetes ? ` Las llamadas a paquetes externos no se siguen.` : ''}`);
