// Reúne en un solo objeto todo lo que se puede saber de un PR sin interpretar, y lo guarda en el cuaderno.
// Lo usan extraer.cjs, para contarlo en texto, y prlens/armar.cjs, para dibujarlo. Lo que solo sirve para dibujar se pide con mapa: true.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const R = require('./repo.cjs'), C = require('./cuaderno.cjs'), { relaciones } = require('./llamadas.cjs');
const ESQUEMA = 1;
// Si cambia cualquiera de estos archivos, lo guardado deja de valer. No hay que acordarse de subir un número.
const HUELLA = crypto.createHash('sha1').update(['repo.cjs', 'llamadas.cjs', 'analisis.cjs'].map((f) => fs.readFileSync(path.join(__dirname, f))).join('\0')).digest('hex').slice(0, 12);

const unico = (l) => [...new Set(l)];
const plancha = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '');

// Commits a comparar. Si el PR ya se integró con un merge, compara contra el destino justo antes de ese merge.
function commits(repo, destino, cabeza) {
  const head = R.commit(repo, cabeza), pedido = R.commit(repo, destino);
  if (!head) throw new Error(`No encuentro el commit «${cabeza}», el head del PR, en ${repo}. Si el PR no está bajado hace falta git fetch.`);
  if (!pedido) {
    const ramas = R.intentar(() => R.git(repo, 'for-each-ref', '--format=%(refname:short)', '--sort=-committerdate', 'refs/remotes', 'refs/heads').split('\n').filter((x) => /\/|^(main|master|develop)$/.test(x)).slice(0, 5), []);
    throw new Error(`No encuentro la rama «${destino}» en ${repo}. Es la rama a la que se integra el PR, no una carpeta de salida: todo sale por la terminal.${ramas.length ? ` Hay, por ejemplo: ${ramas.join(', ')}.` : ''}`);
  }
  let dest = pedido, integrado = null;
  let base = R.intentar(() => R.git(repo, 'merge-base', dest, head).trim());
  if (!base) throw new Error('Los dos commits no tienen historia en común.');
  if (base === head) {
    // El merge que lo trajo es el que tiene al head como segundo padre. Si no hay, el primero de la rama destino que lo contiene.
    const filas = R.git(repo, 'rev-list', '--merges', '--parents', `${head}..${dest}`).split('\n').map((l) => l.split(' '));
    const m = filas.find((f) => f.slice(2).includes(head))?.[0] || R.intentar(() => R.git(repo, 'rev-list', '--first-parent', '--merges', '--ancestry-path', '--reverse', `${head}..${dest}`).split('\n')[0]);
    if (m && R.commit(repo, m + '^1') && R.git(repo, 'merge-base', m + '^1', head).trim() !== head) { integrado = m; dest = R.commit(repo, m + '^1'); base = R.git(repo, 'merge-base', dest, head).trim(); }
    else throw new Error(`${cabeza} ya está integrado en ${destino} y no encontré su merge. Pasá como destino el commit anterior a la integración.`);
  }
  const adelante = +R.git(repo, 'rev-list', '--count', `${base}..${dest}`);
  return { base, head, integrado, adelante, tocan: adelante ? R.git(repo, 'diff', '--name-only', '-z', base, dest).split('\0').filter(Boolean) : [] };
}

function calcular(repo, base, head, ts, mapa) {
  const lista = R.cambios(repo, base, head), rA = R.resolvedor(repo, base), rD = R.resolvedor(repo, head);
  const impA = R.importaciones(repo, base, rA), impD = R.importaciones(repo, head, rD);
  const quien = (m, ruta) => [...m].filter(([, s]) => s.has(ruta)).map(([k]) => k).sort();
  const enDiff = new Set(lista.flatMap((c) => [c.ruta, c.antes]).filter(Boolean));

  for (const c of lista) {
    c.prueba = R.PRUEBA.test(c.ruta);
    const sql = /\.sql$/.test(c.ruta), codigo = R.CODIGO.test(c.ruta) && !!ts;
    if (!sql && !codigo) continue;
    const a = c.antes ? R.contenido(repo, base, c.antes) : null, d = c.e === 'D' ? null : R.contenido(repo, head, c.ruta);
    if (c.prueba) { if (codigo) c.casos = compararCasos(R.casos(c.antes || c.ruta, a, ts), R.casos(c.ruta, d, ts)); continue; }
    c.simbolos = R.comparar(R.simbolos(c.antes || c.ruta, a, ts), R.simbolos(c.ruta, d, ts));
    if (sql) for (const s of c.simbolos) if (s.e === 'nuevo' && s.d.tipo === 'función') { const p = R.definicionPrevia(repo, base, s.d, c.ruta); if (p) { s.a = p.s; s.rutaAntes = p.ruta; s.e = p.s.propio === s.d.propio ? 'igual' : 'cambio'; s.firma = p.s.firma !== s.d.firma; } }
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
  // Quién nombra un símbolo que cambia, fuera del diff. Sirve para tipos y constantes, que no se llaman.
  for (const c of lista) for (const s of c.simbolos || []) {
    if (s.e === 'igual' || s.vino) continue;
    const x = s.d || s.a, sql = /\.sql$/.test(c.ruta);
    if (!x.exporta || ['permiso', 'borrado', 'cambio de tabla', 'cambio de tipo'].includes(x.tipo)) continue;
    const corto = x.nombre.split('.').pop();
    // Desde el código, a algo de la base se lo nombra entre comillas.
    const nombran = R.intentar(() => R.git(repo, 'grep', '-I', '-l', ...(sql ? ['-E', '-e', `["'\`]([a-z_]+\\.)?${corto}["'\`]`] : ['-w', '-F', '-e', corto]), head).split('\n').filter(Boolean).map((l) => l.slice(l.indexOf(':') + 1)), []);
    const importan = new Set([...c.usan, ...c.usanAntes]);
    s.afuera = nombran.filter((r) => !enDiff.has(r) && (sql ? R.CODIGO.test(r) : importan.has(r)));
  }

  const red = ts ? llamadas(repo, ts, lista, { base, head, impA, impD, rA, rD }) : { relaciones: [], dudas: [], paquetes: 0, simbolosDe: () => [] };
  // Las relaciones que no tocan nada del PR solo sirven de contexto en un mapa.
  return dar(lista, mapa ? red : { ...red, relaciones: red.relaciones.filter((r) => !r.lejos) });
}

function compararCasos(a, d) {
  const r = [], quedan = [...a.casos];
  const sacar = (f) => { const i = quedan.findIndex(f); return i < 0 ? null : quedan.splice(i, 1)[0]; };
  const pares = d.casos.map((c) => [c, sacar((x) => x.clave === c.clave)]);
  for (const p of pares) if (!p[1]) { const x = sacar((y) => y.cuerpo === p[0].cuerpo && y.cuerpo.length > 40); if (x) { p[1] = x; p[2] = true; } }
  for (const [c, x, otroNombre] of pares) r.push({ e: !x ? 'nuevo' : otroNombre ? 'renombrado' : x.cuerpo === c.cuerpo ? 'igual' : 'cambio', nombre: c.nombre, grupo: c.grupo, ini: c.ini, fin: c.fin, ...(c.tabla ? { tabla: c.tabla.slice(0, 200) } : {}), ...(x ? { iniAntes: x.ini } : {}), ...(otroNombre ? { nombreAntes: x.grupo.join() === c.grupo.join() ? x.nombre : x.clave } : {}) });
  for (const x of quedan) r.push({ e: 'eliminado', nombre: x.nombre, grupo: x.grupo, iniAntes: x.ini, finAntes: x.fin });
  return { lista: r, ayudas: a.resto !== d.resto && a.casos.length > 0 };
}

function llamadas(repo, ts, lista, { base, head, impA, impD, rA, rD }) {
  // Se recorren los archivos del diff y quienes los importan, también a través de un index que reexporta.
  const raices = (imp, sha, ruta) => {
    const propios = lista.map(ruta).filter((r) => r && R.CODIGO.test(r)), l = new Set(propios);
    const reexporta = new Set(R.intentar(() => R.git(repo, 'grep', '-l', '-E', '^[[:space:]]*export .*from|^export \\{', sha, '--', '*.ts', '*.tsx', '*.js', '*.mjs').split('\n').filter(Boolean).map((x) => x.slice(x.indexOf(':') + 1)), []));
    for (const x of l) if (propios.includes(x) || reexporta.has(x)) for (const [k, s] of imp) if (s.has(x)) l.add(k);
    // A una función de la base no la importa nadie: quien la llama es quien la nombra.
    for (const c of lista) if (/\.sql$/.test(c.ruta)) for (const f of c.simbolos || []) if ((f.d || f.a).tipo === 'función') for (const r of f.afuera || []) l.add(r);
    return l;
  };
  const A = relaciones({ ts, repo, sha: base, raices: raices(impA, base, (c) => c.antes), imp: impA, rs: rA });
  const D = relaciones({ ts, repo, sha: head, raices: raices(impD, head, (c) => (c.e === 'D' ? null : c.ruta)), imp: impD, rs: rD });

  // Los extremos de antes se nombran como quedaron después, para poder comparar.
  const mudado = new Map(), ruta = new Map(), sql = new Map(), estado = new Map();
  for (const c of lista) {
    if (c.antes && c.e !== 'D') ruta.set(c.antes, c.ruta);
    for (const s of c.simbolos || []) {
      const k = `${c.ruta}#${s.clave}`;
      estado.set(k, s.fue ? 'fue' : s.vino ? 'movido' : s.e);
      if (s.vino) mudado.set(`${s.vino}#${s.a.clave}`, { ruta: c.ruta, clave: s.clave });
      if (/\.sql$/.test(c.ruta) && s.d?.tipo === 'función') sql.set(s.d.nombre.split('.').pop(), { ruta: c.ruta, clave: s.clave });
    }
  }
  const enBase = (x) => (x.ruta ? mudado.get(`${x.ruta}#${x.clave}`) || { ruta: ruta.get(x.ruta) || x.ruta, clave: x.clave } : x);
  const deSql = (x) => (x.ruta ? x : sql.get(x.clave.replace(/^función /, '').split('.').pop()) || x);
  const k = (r) => `${r.de.ruta}#${r.de.clave}>${r.a.ruta}#${r.a.clave}`, m = new Map();
  for (const r of A.relaciones) { const x = { ...r, de: enBase(r.de), a: deSql(enBase(r.a)) }; m.set(k(x), { ...x, e: 'eliminado', lineasAntes: x.lineas, lineas: [] }); }
  for (const r of D.relaciones) { const x = { ...r, a: deSql(r.a) }, y = m.get(k(x)); m.set(k(x), { ...x, e: y ? 'igual' : 'nuevo', lineasAntes: y?.lineasAntes || [] }); }

  // Una función de la base que nombra a otra que también cambia. Es por nombre, no por análisis.
  for (const c of lista) if (/\.sql$/.test(c.ruta)) for (const s of c.simbolos || []) if (s.d && ['función', 'trigger', 'política', 'vista'].includes(s.d.tipo)) for (const [n, a] of sql) {
    if (a.clave === s.clave || !new RegExp(`(?<![\\w])${n}\\s*\\(`, 'i').test(s.d.completo.slice(s.d.completo.indexOf('(') + 1))) continue;
    const x = { de: { ruta: c.ruta, clave: s.clave }, a, tipo: 'llama', certeza: 'nombre', lineas: [s.d.ini], lineasAntes: [] };
    const antes = s.a && new RegExp(`(?<![\\w])${n}\\s*\\(`, 'i').test(s.a.completo.slice(s.a.completo.indexOf('(') + 1));
    if (!m.has(k(x))) m.set(k(x), { ...x, e: antes ? 'igual' : 'nuevo' });
  }

  const cambia = (x) => { const e = estado.get(`${x.ruta}#${x.clave}`); return !!e && e !== 'igual'; };
  const propios = new Set(lista.map((c) => c.ruta));
  const sirve = (r) => cambia(r.de) || cambia(r.a) || (r.e !== 'igual' && (propios.has(r.de.ruta) || propios.has(r.a.ruta)));

  // Quién cumple un contrato: las clases que dicen implementarlo, en todo el commit.
  const cumplen = new Map();
  const dudas = D.dudas.filter((d) => cambia(d.de)).map((d) => {
    if (!d.contrato) return d;
    const q = `${d.contrato.ruta}#${d.contrato.nombre}`;
    if (!cumplen.has(q)) cumplen.set(q, R.intentar(() => R.git(repo, 'grep', '-n', '-E', `implements .*\\b${d.contrato.nombre}\\b`, head, '--', '*.ts', '*.tsx').split('\n').filter(Boolean).map((l) => /^[^:]+:(.+?):(\d+):/.exec(l)).filter((x) => x && !R.PRUEBA.test(x[1])).map((x) => ({ ruta: x[1], linea: +x[2] })), []));
    const candidatos = cumplen.get(q).map(({ ruta: r, linea }) => { const l = D.simbolos(r), cl = l.find((s) => s.tipo === 'clase' && s.ini === linea) || l.find((s) => s.tipo === 'clase'), me = cl && l.find((s) => s.padre === cl && s.nombre === d.contrato.miembro); return cl ? { ruta: r, clave: (me || cl).clave } : null; }).filter(Boolean);
    return { ...d, candidatos };
  });
  for (const d of dudas) for (const c of d.candidatos || []) { const x = { de: d.de, a: c, tipo: 'llama', certeza: 'contrato', nota: `a través de ${d.contrato.nombre}`, lineas: [d.linea], lineasAntes: [], e: 'posible' }; if (!m.has(k(x))) m.set(k(x), x); }
  // Las que no tocan nada del PR quedan marcadas: no van al informe, pero un mapa puede necesitarlas de contexto.
  return { relaciones: [...m.values()].filter((r) => sirve(r) || !R.PRUEBA.test(r.de.ruta)).map((r) => (sirve(r) ? r : { ...r, lejos: true })), dudas, paquetes: D.paquetes, simbolosDe: (r, antes) => (antes ? A : D).simbolos(r) };
}

// Le pone a cada archivo y símbolo un nombre corto y único. Es el mismo en el texto, en las notas y en el mapa.
function nombrar(rutas) {
  const id = new Map(), partes = (r) => r.split('/').map(plancha);
  const corto = (r, n) => { const p = partes(r), u = p.pop().replace(/^\d{8,}_/, ''); return [...p.slice(p.length - n), u].join('-'); };
  const n = new Map(rutas.map((r) => [r, 0]));
  for (let i = 0; i < 8; i++) {
    const usos = new Map();
    for (const r of rutas) { const c = corto(r, n.get(r)); usos.set(c, [...(usos.get(c) || []), r]); }
    const rep = [...usos.values()].filter((l) => l.length > 1);
    if (!rep.length) break;
    for (const l of rep) for (const r of l) n.set(r, n.get(r) + 1);
  }
  for (const r of rutas) id.set(r, corto(r, n.get(r)));
  return id;
}

function dar(lista, red) {
  const cerca = red.relaciones.filter((r) => !r.lejos);
  const vecinos = unico([...cerca.flatMap((r) => [r.de.ruta, r.a.ruta]), ...lista.flatMap((c) => (c.simbolos ? [...c.usan, ...c.usanAntes, ...c.importaMas, ...c.importaMenos, ...c.simbolos.flatMap((s) => [...(s.afuera || []), ...(s.rutaAntes ? [s.rutaAntes] : [])])] : []))]).filter((r) => r && !lista.some((c) => c.ruta === r || c.antes === r));
  const lejanos = unico(red.relaciones.flatMap((r) => [r.de.ruta, r.a.ruta])).filter((r) => r && !vecinos.includes(r) && !lista.some((c) => c.ruta === r || c.antes === r));
  // Los nombres no dependen de si se pidió el mapa: lo lejano se nombra después y sin pisar a nadie.
  const ids = nombrar([...lista.map((c) => c.ruta), ...vecinos]), tomados = new Set(ids.values());
  for (const [q, n] of nombrar(lejanos)) { let x = n; for (let i = 2; tomados.has(x); i++) x = `${n}-${i}`; tomados.add(x); ids.set(q, x); }
  const corto = (l) => unico(l.map((r) => ids.get(r) || ids.get(lista.find((c) => c.antes === r)?.ruta))), usados = new Set(ids.values()), idSimbolo = new Map();
  const idDe = (ruta, clave, nombre) => {
    const q = `${ruta}#${clave}`;
    if (idSimbolo.has(q)) return idSimbolo.get(q);
    const f = ids.get(ruta).replace(/\.(tsx?|jsx?|mjs|cjs|mts|sql)$/, ''), limpio = plancha(clave.replace(/^(función|tabla|cambio de tabla|cambio de tipo|política|trigger|vista|tipo|índice|borrado|permiso) /, '').replace(/#(\d+)$/, '-$1')) || plancha(nombre);
    let x = `${f}.${limpio}`;
    for (let i = 2; usados.has(x); i++) x = `${f}.${limpio}-${i}`;
    usados.add(x); idSimbolo.set(q, x);
    return x;
  };
  const archivos = lista.map((c) => ({
    id: ids.get(c.ruta), e: c.e, ruta: c.ruta, ...(c.antes && c.antes !== c.ruta ? { antes: c.antes } : {}), ...(c.e === 'R' ? { igualdad: c.igualdad } : {}), mas: +c.mas || 0, menos: +c.menos || 0, prueba: c.prueba,
    ...(c.casos ? { casos: c.casos } : {}),
    ...(c.simbolos ? {
      usan: corto(c.usan), dejan: corto(c.usanAntes).filter((x) => !corto(c.usan).includes(x)), importaMas: corto(c.importaMas), importaMenos: corto(c.importaMenos),
      simbolos: c.simbolos.map((s) => {
        const x = s.d || s.a, contrato = ['interfaz', 'tipo'].includes(x.tipo) && s.a?.partes && s.d?.partes;
        return {
          id: idDe(c.ruta, s.clave, x.nombre), clave: s.clave, nombre: x.nombre, tipo: x.tipo, e: s.vino || s.fue ? 'movido' : s.e, exporta: x.exporta && !/\.sql$/.test(c.ruta), adentro: !!x.padre,
          ...(s.d ? { ini: s.d.ini, fin: s.d.fin } : {}), ...(s.a ? { iniAntes: s.a.ini, finAntes: s.a.fin } : {}), ...(s.rutaAntes || s.vino ? { rutaAntes: s.rutaAntes || s.vino } : {}),
          ...(s.fue ? { fue: s.fue } : {}), ...(s.vino ? { vino: s.vino, mismo: s.mismo } : {}),
          ...(s.firma ? { firma: contrato ? { sale: s.a.partes.filter((p) => !s.d.partes.includes(p)), entra: s.d.partes.filter((p) => !s.a.partes.includes(p)), cabeza: s.a.firma.split(/[={]/)[0] !== s.d.firma.split(/[={]/)[0] ? [s.a.firma.split(/[={]/)[0].trim(), s.d.firma.split(/[={]/)[0].trim()] : undefined } : { antes: s.a.firma, despues: s.d.firma } } : {}),
          ...(s.afuera?.length ? { nombran: corto(s.afuera) } : {}),
        };
      }),
    } : {}),
  }));
  // Los símbolos vecinos: no cambian, pero llaman a lo que cambia o los llama.
  const conocidos = new Set(archivos.flatMap((f) => (f.simbolos || []).map((s) => `${f.ruta}#${s.clave}`)));
  const contexto = new Map();
  const punta = (x, r) => {
    if (!x.ruta) return x.clave.replace(/^función /, 'base:');
    if (!x.clave) return ids.get(x.ruta);
    const q = `${x.ruta}#${x.clave}`;
    if (!conocidos.has(q)) {
      const s = red.simbolosDe(x.ruta, r.e === 'eliminado').find((y) => y.clave === x.clave), a = red.simbolosDe(x.ruta, true).find((y) => y.clave === x.clave);
      if (!contexto.has(q)) contexto.set(q, { id: idDe(x.ruta, x.clave, s?.nombre || x.clave), archivo: ids.get(x.ruta), ruta: x.ruta, clave: x.clave, nombre: s?.nombre || x.clave, tipo: s?.tipo || '', ini: s?.ini, iniAntes: a?.ini, ...(r.lejos ? { lejos: true } : {}) });
    }
    return idDe(x.ruta, x.clave, x.clave);
  };
  return {
    archivos,
    relaciones: [...cerca, ...red.relaciones.filter((r) => r.lejos)].map((r) => ({ de: punta(r.de, r), a: punta(r.a, r), tipo: r.tipo, certeza: r.certeza, e: r.e, lineas: r.lineas, ...(r.e === 'eliminado' ? { lineasAntes: r.lineasAntes } : {}), ...(r.nota ? { nota: r.nota } : {}), ...(r.lejos ? { lejos: true } : {}) })),
    contexto: [...contexto.values()],
    vecinos: [...vecinos, ...lejanos].map((r) => ({ id: ids.get(r), ruta: r, prueba: R.PRUEBA.test(r) })),
    dudas: red.dudas.map((d) => ({ de: punta(d.de, { e: 'igual' }), texto: d.texto, motivo: d.motivo, linea: d.linea, ...(d.candidatos?.length ? { posibles: d.candidatos.map((c) => punta(c, { e: 'igual' })) } : {}) })),
    paquetes: red.paquetes,
  };
}

// { hechos, dir, deCache }. dir es null si no hay dónde guardar.
function analizar(repo, destino, cabeza, { modulos, fresco, mapa } = {}) {
  const { base, head, integrado, adelante, tocan } = commits(repo, destino, cabeza), ts = R.modulo(repo, 'typescript', modulos);
  const comun = R.git(repo, 'rev-parse', '--path-format=absolute', '--git-common-dir').trim(), nombre = path.basename(comun) === '.git' ? path.basename(path.dirname(comun)) : path.basename(comun, '.git');
  // El primer commit identifica al repositorio aunque haya varias copias o worktrees.
  const primero = R.git(repo, 'rev-list', '--max-parents=0', head).trim().split('\n').pop();
  const dir = C.carpeta(`${plancha(nombre)}-${primero.slice(0, 8)}`, base, head), archivo = dir && path.join(dir, 'hechos.json');
  const sello = { esquema: ESQUEMA, herramientas: HUELLA, typescript: ts?.version || null, base, head };
  const previo = !fresco && archivo ? C.json(archivo) : null;
  const vale = previo && Object.keys(sello).every((k) => previo[k] === sello[k]) && (!mapa || previo.mapa);
  const hechos = vale ? previo : { ...sello, mapa: !!mapa, repo: nombre, calculado: new Date().toISOString(), ...calcular(repo, base, head, ts, mapa) };
  if (!vale && archivo) C.escribir(archivo, JSON.stringify(hechos));
  return { hechos, dir, deCache: !!vale, integrado, adelante, tocan };
}

// Los mismos argumentos para todas las herramientas. El PR se nombra con --head y --rama-destino la primera vez, y después con <base>..<head>.
function pedido(args) {
  const o = { repo: process.cwd(), sueltos: [] }, CON = { '--head': 'head', '--rama-destino': 'destino', '--repo': 'repo', '--modulos': 'modulos' }, SIN = { '--fresco': 'fresco', '--completo': 'completo' };
  for (let i = 0; i < args.length; i++) {
    const a = args[i], r = /^([^\s.][^\s]*?)\.\.\.?([^\s.][^\s]*)$/.exec(a);
    if (CON[a]) { if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`Falta el valor de ${a}.`); o[CON[a]] = args[++i]; }
    else if (SIN[a]) o[SIN[a]] = true;
    else if (a.startsWith('--')) throw new Error(`No existe la opción ${a}. Hay ${[...Object.keys(CON), ...Object.keys(SIN)].join(', ')}.`);
    else if (r && !o.head && !o.rango && !o.sueltos.length) { o.rango = a; o.destino = r[1]; o.head = r[2]; }
    else o.sueltos.push(a);
  }
  if (!R.intentar(() => R.git(o.repo, 'rev-parse', '--git-dir'))) throw new Error(`${path.resolve(o.repo)} no es un repositorio de git. Corré el comando dentro del repositorio del PR o sumá --repo <carpeta del repositorio>.`);
  return o;
}

module.exports = { analizar, commits, pedido, ESQUEMA };
