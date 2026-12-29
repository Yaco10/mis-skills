#!/usr/bin/env node
// Cuenta en texto corto lo que se puede saber de un PR sin interpretar nada. El informe da la estructura y el detalle se pide por id.
// El PR se nombra con --head y --rama-destino la primera vez. Después, con el <base>..<head> que imprime el informe.
const path = require('path'), R = require('./repo.cjs'), { analizar, pedido } = require('./analisis.cjs'), C = require('./cuaderno.cjs');
const USO = `Uso, dentro del repositorio del PR:
  extraer.cjs informe --head <commit> --rama-destino <rama>   qué archivos y símbolos cambian, con sus ids
  extraer.cjs ver <base>..<head> <id> [<id> ...]              el código, con lo quitado en su lugar
  extraer.cjs relaciones <base>..<head> <id> [<id> ...]       quién lo usa, qué usa y qué no se puede resolver
  extraer.cjs tests <base>..<head> [<id de archivo> ...]      casos agregados, cambiados y eliminados
Opciones: --repo <carpeta>, --modulos <node_modules con typescript>, --completo (con ver, también lo que no cambia), --fresco (rehace el análisis)`;
const p = console.log, salir = (t) => { console.error(t); process.exit(1); };
// Una salida más larga que esto la recorta el agente o la manda a un archivo.
const TOPE = 24000;
const [orden, ...resto] = process.argv.slice(2);
if (!['informe', 'ver', 'relaciones', 'tests', 'json'].includes(orden)) salir(`${orden ? `No existe la orden «${orden}».\n` : ''}${USO}`);
let o, x;
try {
  o = pedido(resto);
  if (!o.head) throw new Error(orden === 'informe' ? `Falta --head, el commit final del PR.\n${USO}` : `Falta <base>..<head>. Es el que imprime el informe en su primera línea.\n${USO}`);
  if (!o.destino) throw new Error(`Falta --rama-destino, la rama a la que se integra el PR. Por ejemplo --rama-destino origin/main`);
  if (orden === 'informe' && o.sueltos.length) throw new Error(`Sobra «${o.sueltos.join(' ')}». El informe sale por la terminal y no lleva carpeta de salida.\n${USO}`);
  if (['ver', 'relaciones'].includes(orden) && !o.sueltos.length) throw new Error(`Falta decir qué ${orden === 'ver' ? 'ver' : 'relacionar'}: uno o más ids del informe, separados por espacios.`);
  x = analizar(o.repo, o.destino, o.head, { modulos: o.modulos, fresco: o.fresco });
} catch (e) { salir(e.message); }
const { hechos: H, dir } = x, repo = o.repo, varios = (l, n = 8) => l.slice(0, n).join(', ') + (l.length > n ? ` y ${l.length - n} más` : '');
if (orden === 'json') { p(JSON.stringify(H)); process.exit(0); }

const RANGO = `${H.base.slice(0, 12)}..${H.head.slice(0, 12)}`, comillas = (t) => (/^[\w@%+=:,./-]+$/.test(t) ? t : `'${t.replace(/'/g, "'\\''")}'`);
// Se copia y se pega: ruta absoluta, sin variables, tuberías ni cd, que es lo que los permisos de los agentes saben leer.
const comando = (que, ids = []) => ['node', comillas(process.argv[1]), que, RANGO, ...ids.map(comillas), ...(path.resolve(repo) === process.cwd() ? [] : ['--repo', comillas(path.resolve(repo))]), ...(o.modulos ? ['--modulos', comillas(path.resolve(o.modulos))] : [])].join(' ');
const E = { A: 'nuevo', M: 'cambió', D: 'eliminado', R: 'movido', T: 'cambió de tipo', C: 'copiado' }, SIGNO = { nuevo: '+', cambio: '~', eliminado: '-', movido: '>', igual: '=' };
const deId = new Map(H.archivos.flatMap((f) => (f.simbolos || []).map((s) => [s.id, { ...s, archivo: f.id, ruta: f.ruta, rutaVieja: s.rutaAntes || f.antes || f.ruta }])));
const contexto = new Map(H.contexto.map((s) => [s.id, s])), vecino = new Map(H.vecinos.map((v) => [v.id, v])), archivo = new Map(H.archivos.map((f) => [f.id, f]));
const archivoDe = (id) => deId.get(id)?.archivo || contexto.get(id)?.archivo || (vecino.has(id) || archivo.has(id) ? id : undefined), rutaDe = (id) => archivo.get(archivoDe(id))?.ruta || vecino.get(archivoDe(id))?.ruta;
const esPrueba = (id) => R.PRUEBA.test(rutaDe(id) || ''), cambia = (id) => deId.has(id) && deId.get(id).e !== 'igual', rango = (a, b) => (a === b ? `${a}` : `${a}-${b}`);
const porDe = new Map(), porA = new Map(), poner = (m, k, r) => m.set(k, [...(m.get(k) || []), r]);
for (const r of H.relaciones) if (!r.lejos) { poner(porDe, r.de, r); poner(porA, r.a, r); }

// Las líneas que cambian, por archivo, tal como las da git.
const tocadas = new Map();
function lineas(f) {
  if (!tocadas.has(f.id)) {
    const l = [];
    for (const t of R.git(repo, 'diff', '-U0', '-M', '--no-color', '--no-ext-diff', H.base, H.head, '--', ...new Set([f.antes || f.ruta, f.ruta])).split('\n')) {
      const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(t);
      if (m) l.push({ a: +m[1], b: +m[3], na: +(m[2] ?? 1), nb: +(m[4] ?? 1), menos: [], mas: [] });
      else if (l.length && t[0] === '-') l.at(-1).menos.push(t.slice(1));
      else if (l.length && t[0] === '+') l.at(-1).mas.push(t.slice(1));
    }
    tocadas.set(f.id, l);
  }
  return tocadas.get(f.id);
}
// En cuántos lugares separados cambia un símbolo. Cada uno suele ser un comportamiento distinto.
function tramos(f, s) {
  if (s.e !== 'cambio' || s.rutaAntes || !s.ini) return [];
  const r = [];
  for (const h of lineas(f)) {
    const a = h.nb ? h.b : h.b + 1, b = h.nb ? h.b + h.nb - 1 : a;
    if (b < s.ini || a > s.fin) continue;
    if (r.length && a - r.at(-1)[1] <= 3) r.at(-1)[1] = b; else r.push([Math.max(a, s.ini), b]);
    r.at(-1)[1] = Math.min(r.at(-1)[1], s.fin);
  }
  return r;
}

// Los símbolos de cualquier archivo en el head. Un archivo generado, con líneas enormes, no se lee.
const simbolosDe = (ruta) => { const t = R.contenido(repo, H.head, ruta) || ''; return /[^\n]{2000}/.test(t) ? [] : R.simbolos(ruta, t, R.modulo(repo, 'typescript', o.modulos)); };

// Encuentra un símbolo o un archivo aunque el nombre no sea exacto. Si hay más de uno no elige.
function buscar(q) {
  if (deId.has(q) || contexto.has(q)) return { s: deId.get(q) || contexto.get(q) };
  const deArchivo = (t) => { const l = [...archivo.values(), ...vecino.values()], e = l.filter((f) => f.id === t || f.ruta === t); return e.length ? e : l.filter((f) => f.ruta.endsWith('/' + t)); };
  const limpio = q.replace(/:\d+(-\d+)?$/, ''), f = deArchivo(limpio);
  if (f.length === 1) return { f: f[0] };
  if (f.length > 1) return { error: `«${q}» puede ser ${f.map((y) => y.id).join(', ')}.` };
  const [, parte, nombre] = /^(?:(.+\.\w+)[:#])?(.+)$/.exec(limpio), todos = [...deId.values(), ...contexto.values()], suyos = parte ? todos.filter((s) => deArchivo(parte).some((y) => y.id === s.archivo)) : todos;
  const son = suyos.filter((s) => s.id === nombre || s.nombre === nombre || s.clave === nombre || s.id.endsWith('.' + nombre)), exactos = son.filter((s) => s.id === nombre), l = exactos.length ? exactos : son;
  if (l.length === 1) return { s: l[0] };
  if (l.length > 1) return { error: `«${q}» puede ser ${varios(l.map((s) => s.id), 8)}.` };
  // Un archivo que no cambió ni está relacionado también se puede leer por símbolo.
  const rutas = [...R.listado(repo, H.head)], r = rutas.filter((y) => y === (parte || limpio) || y.endsWith('/' + (parte || limpio)));
  if (r.length === 1) {
    if (!parte) return { f: { id: limpio, ruta: r[0] } };
    const s = simbolosDe(r[0]).filter((y) => y.nombre === nombre || y.clave === nombre);
    if (s.length === 1) return { s: { id: q, nombre, ruta: r[0], ini: s[0].ini, fin: s[0].fin, e: 'igual' } };
    return { error: `${r[0]} no tiene un símbolo «${nombre}». Leelo con git show ${H.head.slice(0, 12)}:${comillas(r[0])}` };
  }
  const bajo = nombre.toLowerCase().split('.').pop(), cerca = todos.filter((s) => { const n = s.nombre.toLowerCase(); return n.includes(bajo) || (bajo.includes(n) && n.length > 3); });
  return { error: `No hay ningún símbolo ni archivo «${q}» en este análisis.${cerca.length ? ` Parecidos: ${varios(cerca.map((s) => s.id), 6)}.` : ` Los archivos con símbolos son ${varios(H.archivos.filter((y) => y.simbolos).map((y) => y.id), 12)}.`}` };
}
// Resuelve todos y sigue con los que encontró. Falla solo si no encontró ninguno.
function cada(ids, hacer) {
  const l = ids.flatMap((t) => t.split(',')).filter(Boolean).map((q) => [q, buscar(q)]), bien = l.filter(([, y]) => !y.error);
  for (const [, y] of l) if (y.error) console.error(y.error);
  if (!bien.length) process.exitCode = 1;
  let usado = 0;
  for (let i = 0; i < bien.length; i++) {
    let t = hacer(bien[i][1]);
    if (i && usado + t.length > TOPE) { p(`\nFaltan ${bien.length - i} para no cortar la salida. Seguí con:\n  ${comando(orden, bien.slice(i).map(([q]) => q))}${o.completo ? ' --completo' : ''}`); return; }
    if (t.length > TOPE) { const c = t.slice(0, t.lastIndexOf('\n', TOPE)); t = `${c}\n… cortado. Pedí sus símbolos por separado o leé el archivo desde ahí con git show ${H.head.slice(0, 12)}:<ruta>`; }
    p((i ? '\n' : '') + t); usado += t.length;
  }
}

if (orden === 'ver') {
  // El código nuevo entero, con + en lo agregado y las líneas quitadas en su lugar, con - y su número de antes.
  const juntar = (x, y, ix, iy) => {
    const L = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1)), r = [];
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    for (let i = 0, j = 0; i < x.length || j < y.length; ) {
      if (i < x.length && j < y.length && x[i] === y[j]) { r.push(`${iy + j}\t ${y[j]}`); i++; j++; }
      else if (i < x.length && (j >= y.length || L[i + 1][j] >= L[i][j + 1])) { r.push(`${ix + i}\t-${x[i]}`); i++; }
      else { r.push(`${iy + j}\t+${y[j]}`); j++; }
    }
    return r;
  };
  // Lo igual y lejos de un cambio se resume. Un símbolo pedido por su id sale entero hasta 80 líneas. Un archivo, solo alrededor de lo que cambia.
  const resumir = (l, breve) => {
    const toca = (t) => /^\d+\t[+-]/.test(t), margen = breve ? 3 : 8;
    if (o.completo || (!breve && l.length <= 80) || !l.some(toca)) return l;
    const cerca = l.map((_, i) => (!breve && (i < 4 || i >= l.length - 2)) || l.slice(Math.max(0, i - margen), i + margen + 1).some(toca)), r = [];
    for (let i = 0; i < l.length; i++) {
      if (cerca[i]) { r.push(l[i]); continue; }
      let j = i; while (j < l.length && !cerca[j]) j++;
      if (j - i < 3) r.push(...l.slice(i, j)); else r.push(`… ${l[i].split('\t')[0]}-${l[j - 1].split('\t')[0]} igual`);
      i = j - 1;
    }
    return r;
  };
  const textos = new Map(), texto = (sha, ruta) => { const k = sha + ruta; if (!textos.has(k)) textos.set(k, (R.contenido(repo, sha, ruta) || '').split('\n')); return textos.get(k); };
  // El comentario pegado arriba suele tener el porqué.
  const conComentario = (l, ini) => { let i = ini; while (i > 1 && /^\s*(\/\/|\/?\*|--)/.test(l[i - 2])) i--; return i; };
  const simbolo = (s, breve) => {
    const fin = s.fin || (s.ini && simbolosDe(s.ruta).find((y) => y.ini === s.ini && y.nombre === s.nombre)?.fin);
    const viejo = s.finAntes && s.e !== 'igual' ? texto(H.base, s.rutaVieja) : null, nuevo = fin ? texto(H.head, s.ruta) : null;
    const a = viejo && conComentario(viejo, s.iniAntes), b = nuevo && conComentario(nuevo, s.ini), x = viejo ? viejo.slice(a - 1, s.finAntes) : null, y = nuevo ? nuevo.slice(b - 1, fin) : [];
    const antes = x && `${s.rutaVieja === s.ruta ? '' : s.rutaVieja}:${s.iniAntes}-${s.finAntes}`;
    const cabeza = `== ${s.id}  ${fin ? `${breve ? '' : s.ruta}:${s.ini}-${fin}` : 'eliminado'}${x ? ` (antes ${antes})` : fin ? (s.e === 'nuevo' ? ' nuevo' : ' sin cambios') : ''}`;
    return { t: [cabeza, ...(x ? resumir(juntar(x, y, a, b), breve) : y.map((l, i) => `${b + i}\t${s.e === 'nuevo' ? '+' : ' '}${l}`))].join('\n'), viejo: x && [a, s.finAntes], nuevo: fin && [b, fin] };
  };
  cada(o.sueltos, ({ s, f }) => {
    if (s) return simbolo(s).t;
    if (!archivo.has(f.id)) {
      const l = simbolosDe(f.ruta).filter((y) => !y.padre || y.padre.tipo === 'clase').map((y) => y.clave);
      return `== ${f.ruta} no cambia en este PR. Entero: git show ${H.head.slice(0, 12)}:${comillas(f.ruta)}${l.length ? `\nPor símbolo: ${comando('ver', [`${f.ruta}:${l[0]}`])}\nTiene ${varios(l, 30)}` : ''}`;
    }
    const c = archivo.get(f.id), suyos = (c.simbolos || []).filter((y) => y.e !== 'igual' && !y.fue).map((y) => deId.get(y.id));
    const l = suyos.filter((y) => !suyos.some((z) => z !== y && y.adentro && z.ini <= y.ini && z.fin >= y.fin && y.ini)).map((y) => simbolo(y, true)), dentro = (n, k) => l.some((y) => y[k] && n >= y[k][0] && n <= y[k][1]);
    // Lo que cambia y no pertenece a ningún símbolo mostrado: importaciones, comentarios sueltos, código del módulo.
    const otras = lineas(c).flatMap((h) => [...h.menos.map((t, i) => [h.a + i, '-', t]).filter(([n]) => !dentro(n, 'viejo')), ...h.mas.map((t, i) => [h.b + i, '+', t]).filter(([n]) => !dentro(n, 'nuevo'))]).filter(([, , t]) => t.trim());
    return [`# ${c.ruta}`, ...l.map((y) => y.t), ...(otras.length ? [`== ${l.length ? 'fuera de esos símbolos' : 'líneas que cambian'}\n${otras.map(([n, g, t]) => `${n}\t${g}${t}`).join('\n')}`] : [])].join('\n');
  });
  return;
}

const dudas = H.dudas.filter((d) => !esPrueba(d.de));
const estado = (r) => (r.e === 'nuevo' ? '+' : r.e === 'eliminado' ? '-' : ''), linea = (r) => (r.lineas[0] ? ':' + r.lineas[0] : r.lineasAntes?.[0] ? ':antes ' + r.lineasAntes[0] : '');
const clase = (r) => (r.tipo === 'llama' ? '' : ` [${r.tipo}]`) + (r.certeza === 'contrato' ? ` [${r.e === 'posible' ? 'posible, ' : ''}${r.nota.startsWith('.') ? 'usa ' + r.nota : r.nota}]` : r.certeza === 'nombre' ? ' [por nombre]' : '');
// Si llama a un método, nombrar también a su clase no agrega nada.
const usa = (id) => { const l = porDe.get(id) || []; return l.filter((r) => !esPrueba(r.a) && !(r.tipo === 'llama' && l.some((q) => q !== r && q.a.startsWith(r.a + '.')))); };
const nombranAfuera = (s) => { const vistos = new Set((porA.get(s.id) || []).map((r) => archivoDe(r.de))); return (s.nombran || []).filter((r) => !vistos.has(r) && !esPrueba(r)); };

if (orden === 'relaciones') {
  const renglon = (r, otro, donde) => `    ${estado(r)}${otro}${clase(r)}  ${rutaDe(donde) || ''}${linea(r)}`, bloque = (t, l) => (l.length ? [`  ${t}`, ...l.slice(0, 40), ...(l.length > 40 ? [`    y ${l.length - 40} más`] : [])] : []);
  cada(o.sueltos, ({ s, f }) => {
    if (f) {
      const c = archivo.get(f.id);
      if (!c) return `== ${f.ruta} no cambia en este PR. Pedí las relaciones de uno de los símbolos que cambian.`;
      const l = (t, ids) => bloque(t, ids.map((id) => `    ${rutaDe(id)}`));
      return [`== ${c.ruta}`, ...(c.simbolos ? [...l('lo importan', c.usan), ...l('dejan de importarlo', c.dejan), ...l('empieza a importar', c.importaMas), ...l('deja de importar', c.importaMenos)] : ['  sin símbolos'])].join('\n');
    }
    const sale = usa(s.id), entra = porA.get(s.id) || [], d = dudas.filter((y) => y.de === s.id);
    const t = [...bloque('lo usan', entra.map((r) => renglon(r, r.de, r.de))), ...bloque('lo nombran fuera del diff', (deId.has(s.id) ? nombranAfuera(s) : []).map((r) => `    ${rutaDe(r)}`)),
      ...bloque('usa, con la línea donde lo hace', sale.map((r) => `    ${estado(r)}${r.a}${clase(r)}  :${r.lineas[0] || 'antes ' + r.lineasAntes?.[0]}`)),
      ...bloque('no se puede resolver leyendo', d.map((y) => `    :${y.linea}  ${y.texto}  ${y.motivo}${y.posibles ? `. Puede ser ${varios(y.posibles, 6)}` : ''}`))];
    return [`== ${s.id}  ${s.ruta}:${s.ini || 'antes ' + s.iniAntes}`, ...(t.length ? t : ['  sin relaciones conocidas en este análisis'])].join('\n');
  });
  p('\nSale del código escrito, no de una ejecución: + se agrega, - se quita, y el orden no es el de ejecución. Las llamadas a paquetes externos no se siguen.');
  return;
}

const pruebas = H.archivos.filter((f) => f.casos), NOMBRES = { nuevo: 'nuevos', cambio: 'cambiados', renombrado: 'renombrados', eliminado: 'eliminados', igual: 'sin cambios' };
const cuentas = (f) => Object.entries(NOMBRES).map(([e, n]) => [f.casos.lista.filter((c) => c.e === e).length, n]).filter(([n]) => n).map((y) => y.join(' ')).join(', ') || 'sin casos, es de ayuda';
if (orden === 'tests') {
  const pide = o.sueltos.flatMap((t) => t.split(',')), hay = pruebas.filter((f) => !pide.length || pide.some((t) => f.id === t || f.ruta === t || f.ruta.endsWith('/' + t)));
  if (!hay.length) { (pide.length ? salir : p)(pide.length ? `No hay tests de este PR en «${pide.join(' ')}». Hay en ${pruebas.map((f) => f.id).join(', ') || 'ningún archivo'}.` : 'El PR no toca archivos de test.'); return; }
  for (const f of hay) {
    const otros = f.casos.lista.filter((c) => c.e !== 'igual');
    if (!otros.length && !pide.length) continue;
    p(`${f.ruta}  ${cuentas(f)}${f.casos.ayudas ? '. Cambian datos o ayudas del archivo' : ''}`);
    let grupo = '';
    for (const c of otros) {
      const g = c.grupo.join(' › ');
      if (g !== grupo) { grupo = g; if (g) p(`  ${g}`); }
      p(`  ${c.e === 'renombrado' ? '~' : SIGNO[c.e]} ${c.ini ? ':' + c.ini : 'antes :' + c.iniAntes} ${c.nombre}${c.tabla && /%|\$/.test(c.nombre) ? ` ← ${c.tabla.length > 90 ? c.tabla.slice(0, 90) + '…' : c.tabla}` : ''}${c.nombreAntes ? ` (antes «${c.nombreAntes}»)` : ''}`);
    }
  }
  const llaman = new Map();
  for (const r of H.relaciones) if (r.e !== 'eliminado' && esPrueba(r.de) && cambia(r.a)) llaman.set(r.a, new Set([...(llaman.get(r.a) || []), archivoDe(r.de)]));
  if (llaman.size && !pide.length) { p('\nQué test usa cada símbolo que cambia. Usarlo no prueba que lo cubra.'); for (const [s, l] of llaman) p(`  ${s}: ${[...l].join(', ')}`); }
  return;
}

// El informe: lo mínimo para saber qué cambió, dónde está y a quién alcanza.
p(`PR ${RANGO}  (base..head)`);
if (x.integrado) p(`Ya está integrado en ${o.destino} por ${x.integrado.slice(0, 10)}. Se compara contra el destino justo antes.`);
if (x.adelante) { const t = H.archivos.filter((f) => x.tocan.includes(f.ruta) || x.tocan.includes(f.antes)); p(`${o.destino} tiene ${x.adelante} commits posteriores a la base, que este análisis no incluye. ${t.length ? `Tocan de este PR: ${varios(t.map((f) => f.id), 8)}.` : 'No tocan ningún archivo de este PR.'}`); }
if (!H.typescript && H.archivos.some((c) => R.CODIGO.test(c.ruta))) p('Sin símbolos, llamadas ni tests de TypeScript o JavaScript: no encontré el paquete typescript en el proyecto. Pasalo con --modulos.');
if (dir) { p(`cuaderno ${dir}`); for (const l of C.resumen(dir)) p('  ya hay ' + l); } else p('Sin cuaderno: no encontré dónde escribir. El análisis no se guarda.');
const ejemplo = [...deId.values()].find((s) => s.e === 'cambio') || [...deId.values()].find((s) => s.e !== 'igual');
if (ejemplo) p(`\nEl detalle se pide con los ids de abajo, los que hagan falta separados por espacios. Con el id de un archivo sale todo lo que cambia en él.\n  ${comando('ver', [ejemplo.id])}\n  ${comando('relaciones', [ejemplo.id])}${pruebas.length ? `\n  ${comando('tests')}` : ''}`);
p('\n+ nuevo, ~ cambió, - eliminado, > movido. Después de «:», las líneas.');

// De dos textos parecidos, dónde coinciden al empezar y qué sale y entra después.
const partir = (t) => t.match(/[\w$]+|\s+|[^\w\s]/g) || [];
function comparar(x, y) {
  const a = partir(x), b = partir(y), tope = Math.min(a.length, b.length);
  let i = 0, j = 0;
  while (i < tope && a[i] === b[i]) i++;
  while (j < tope - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  // Un signo suelto no se entiende: se muestra con la palabra que lo lleva, como en «fecha?».
  const palabra = (l) => l.slice(i, l.length - j).some((z) => /[\w$]/.test(z));
  if (!palabra(a) && !palabra(b)) while (i > 0 && !palabra(a)) i--;
  const t = (l) => l.slice(i, l.length - j).join('').replace(/^[\s,;]+|[\s,;]+$/g, '');
  return { comun: a.slice(0, i).filter((z) => z.trim()).length, sale: t(a), entra: t(b) };
}
const mostrar = (sale, entra) => [...sale.filter(Boolean).map((y) => '- ' + y), ...entra.filter(Boolean).map((y) => '+ ' + y)].join('  ');
// De una firma o un contrato, solo lo que entra y lo que sale. Si no es corto, el código lo muestra mejor.
function firma(f) {
  if (!f) return '';
  const corto = (que, t) => `${que} ${t && t.length <= 240 ? t : 'distinto, está en ver'}`;
  if (f.antes) { const c = comparar(f.antes, f.despues); return corto('firma', mostrar([c.sale], [c.entra])); }
  // Un miembro que cambia sale y entra: se junta con su versión anterior para no repetirlo entero.
  const entra = [...(f.cabeza ? [f.cabeza[1]] : []), ...f.entra], partes = [];
  for (const y of [...(f.cabeza ? [f.cabeza[0]] : []), ...f.sale]) {
    const mejor = entra.map((z) => [z, comparar(y, z)]).filter(([, c]) => c.comun >= 2).sort((m, n) => n[1].comun - m[1].comun)[0];
    if (!mejor) { partes.push('- ' + y); continue; }
    entra.splice(entra.indexOf(mejor[0]), 1);
    const nombre = /^\{.*?[;,}]/.exec(y)?.[0].replace(/[;,}]$/, ' …}') || /^[\w$?]+/.exec(y)?.[0] || y.slice(0, 40);
    partes.push(`en ${nombre}: ${mostrar([mejor[1].sale], [mejor[1].entra])}`);
  }
  return corto('contrato', [...partes, ...entra.map((y) => '+ ' + y)].join('  ') || 'solo cambia el orden');
}
for (const c of H.archivos.filter((f) => f.simbolos)) {
  p(`\n${c.ruta}  ${c.e === 'M' ? '' : `[${E[c.e] || c.e}${c.e === 'R' ? `, antes ${c.antes}, ${c.igualdad}% igual` : ''}]  `}+${c.mas} -${c.menos}  id ${c.id}`);
  // Constantes, tipos y permisos internos que solo aparecen o desaparecen van juntos en una línea.
  const menor = (s) => (s.e === 'nuevo' || s.e === 'eliminado') && ((s.tipo === 'constante' && !s.exporta) || s.tipo === 'permiso');
  for (const s of c.simbolos.filter((y) => y.e !== 'igual' && !menor(y))) {
    const hoy = s.ini && !s.fue ? `:${rango(s.ini, s.fin)}` : '', antes = s.iniAntes ? `${s.rutaAntes ? s.rutaAntes + ':' : ''}${rango(s.iniAntes, s.finAntes)}` : '';
    const donde = s.fue ? `se fue a ${s.fue}, estaba en ${antes}` : s.vino ? `${hoy} vino de ${antes}, ${s.mismo ? 'sin cambios' : 'con cambios'}` : s.rutaAntes ? `${hoy} (antes ${antes})` : hoy || `antes :${antes}`;
    const t = tramos(c, s);
    p(`  ${SIGNO[s.e]} ${s.id}  ${s.tipo} ${donde}${t.length > 1 ? `, cambia en ${t.length} lugares: ${varios(t.map(([a, b]) => rango(a, b)), 8)}` : ''}${s.exporta ? '  exporta' : ''}`);
    const l = [firma(s.fue ? null : s.firma)], mueve = usa(s.id).filter((r) => ['nuevo', 'eliminado'].includes(r.e)), fuera = (porA.get(s.id) || []).filter((r) => !esPrueba(r.de) && vecino.has(archivoDe(r.de)) && r.e !== 'posible'), n = nombranAfuera(s).length;
    // En lo nuevo o eliminado todo lo que usa es nuevo o eliminado: no informa.
    if (s.e === 'cambio' && mueve.length) l.push(`usa ${varios(mueve.map((r) => estado(r) + r.a + clase(r)), 6)}`);
    if (fuera.length) l.push(`fuera del diff lo usan ${varios(fuera.map((r) => `${estado(r)}${r.de}${clase(r)} (${rutaDe(r.de)}${linea(r)})`), 4)}`);
    if (n) l.push(`${n > 1 ? `lo nombran ${n} archivos` : 'lo nombra 1 archivo'} fuera del diff`);
    for (const y of l.filter(Boolean)) p(`      ${y}`);
  }
  const menores = c.simbolos.filter(menor);
  if (menores.length) p(`  menores: ${varios(menores.map((s) => `${SIGNO[s.e]}${s.id}:${s.ini || 'antes ' + s.iniAntes}`), 14)}`);
  if (c.simbolos.every((s) => s.e === 'igual')) p('  ningún símbolo cambia: son importaciones, comentarios o código suelto');
}
if (dudas.length) p(`\nTienen llamadas que no se pueden resolver leyendo, con el detalle en relaciones: ${varios([...new Set(dudas.map((d) => d.de))], 12)}`);
if (pruebas.length) { p('\nTests'); for (const f of pruebas) p(`  ${f.ruta}  ${f.e === 'M' ? '' : `[${E[f.e]}]  `}${cuentas(f)}`); }
// Que un test nombre un símbolo no prueba que lo cubra. Que ninguno lo nombre sí es un dato.
const sin = !H.typescript ? [] : [...deId.values()].filter((s) => ['nuevo', 'cambio', 'movido'].includes(s.e) && !s.fue && s.exporta && !s.adentro && ['función', 'componente', 'hook', 'clase'].includes(s.tipo) && !H.relaciones.some((r) => (r.a === s.id || r.a.startsWith(s.id + '.')) && r.e !== 'eliminado' && esPrueba(r.de)));
if (sin.length) p(`  Ningún test llama directo a: ${varios(sin.map((s) => s.id), 20)}`);
const otros = H.archivos.filter((c) => !c.simbolos && !c.casos);
if (otros.length) { p('\nDocumentos y otros archivos sin símbolos'); for (const c of otros) p(`  ${c.antes ? c.antes + ' → ' : ''}${c.ruta}  ${c.e === 'M' ? '' : `[${E[c.e] || c.e}]  `}+${c.mas} -${c.menos}`); }
