#!/usr/bin/env node
// Arma un mapa: la estructura sale del análisis y las explicaciones, de notas.json. Nunca mezcla las dos fuentes.
// Uso: node armar.cjs <carpeta> <base>..<head>   prepara la carpeta y propone cajas. El rango es el que imprime extraer.cjs informe
//      node armar.cjs <carpeta>                  junta notas.json con la estructura y escribe datos.js
// Sin informe previo, en vez del rango van --head <commit> --rama-destino <rama>. También --repo y --modulos.
// El formato de notas.json está en referencias/prlens.md. El de datos.js, en referencias/contrato.md.
const fs = require('fs'), path = require('path');
const { analizar, pedido } = require('../herramientas/analisis.cjs'), C = require('../herramientas/cuaderno.cjs'), { preparar } = require('./sitio/contrato.js');
const TOPE = 45;
const FIJOS = ['id', 'e', 'l', 'lAntes', 'ruta', 'rutaAntes', 'en', 'enAntes'];
const ESTADO = { A: 'nuevo', M: 'cambio', D: 'eliminado', R: 'movido', T: 'cambio', C: 'nuevo' };
const RELACION = /^([+-])?([^\s>|]+)>([^\s>|]+)(?:\s+([a-z]+))?\s*(?:\|\s*(.*))?$/;

// Todo lo que se puede dibujar de un análisis, por id.
function estructura(H) {
  const archivos = new Map(), simbolos = new Map(), porClave = new Map();
  for (const f of H.archivos) archivos.set(f.id, { id: f.id, n: f.ruta.split('/').pop(), ruta: f.ruta, ...(f.antes ? { rutaAntes: f.antes } : {}), e: ESTADO[f.e] || 'cambio' });
  for (const v of H.vecinos) archivos.set(v.id, { id: v.id, n: v.ruta.split('/').pop(), ruta: v.ruta });
  const veces = new Map();
  for (const f of archivos.values()) veces.set(f.n, (veces.get(f.n) || 0) + 1);
  for (const f of archivos.values()) if (veces.get(f.n) > 1) f.n = f.ruta.split('/').slice(-2).join('/');
  const idArchivo = new Map([...archivos.values()].flatMap((f) => [[f.ruta, f.id], ...(f.rutaAntes ? [[f.rutaAntes, f.id]] : [])]));
  const sumar = (s, en, ruta) => { simbolos.set(s.id, s); porClave.set(`${en}#${s.clave}`, s.id); s.en = en; s.ruta = ruta; };
  for (const f of H.archivos) for (const s of f.simbolos || []) {
    const sql = /\.sql$/.test(f.ruta), otroArchivo = s.rutaAntes && !s.vino; // función redefinida en otra migración
    sumar({
      id: s.id, clave: s.clave, tipo: s.tipo, n: s.nombre + (sql && s.tipo === 'función' ? '()' : ''), e: s.vino ? (s.mismo ? 'movido' : 'cambio') : s.e,
      l: s.ini, lAntes: otroArchivo ? `${s.rutaAntes}:${s.iniAntes}` : s.iniAntes, ...(s.vino ? { enAntes: idArchivo.get(s.vino) } : {}), ...(s.fue ? { fue: s.fue } : {}), ...(otroArchivo ? { previa: { en: idArchivo.get(s.rutaAntes), l: s.iniAntes } } : {}),
      firma: !!s.firma, exporta: s.exporta, adentro: s.adentro,
    }, f.id, f.ruta);
  }
  for (const s of H.contexto) sumar({ id: s.id, clave: s.clave, tipo: s.tipo, n: s.nombre + (/\.sql$/.test(s.ruta) && s.tipo === 'función' ? '()' : ''), e: 'igual', l: s.ini, lAntes: s.iniAntes, contexto: !s.lejos }, s.archivo, s.ruta);
  return { archivos, simbolos, porClave };
}

// Las cajas que conviene considerar primero. Es una propuesta: decide quien escribe las notas.
function proponer(H, X, tope = 28) {
  const grado = new Map(), prueba = new Set([...H.archivos, ...H.vecinos].filter((f) => f.prueba).map((f) => f.id));
  for (const r of H.relaciones) if (!r.lejos && !prueba.has(X.simbolos.get(r.de)?.en || r.de)) for (const id of [r.de, r.a]) grado.set(id, (grado.get(id) || 0) + (r.e === 'igual' ? 0.5 : 1));
  return [...X.simbolos.values()].filter((s) => !s.fue && !prueba.has(s.en) && grado.get(s.id) && (s.e !== 'igual' || s.contexto))
    .map((s) => [s, Math.min(4, grado.get(s.id)) + (s.firma ? 2 : 0) + (s.exporta ? 1 : 0) - (s.adentro ? 1 : 0) - (s.contexto ? 2 : 0)])
    .filter(([s, v]) => !s.contexto || v >= 0).sort((a, b) => b[1] - a[1]).slice(0, tope).map(([s]) => s);
}

// Una nota puede ser un texto, dos textos (antes y después) o un objeto con los campos del contrato.
const nota = (v) => (typeof v === 'string' ? { que: v } : Array.isArray(v) ? { antes: v[0], despues: v[1] } : v && typeof v === 'object' ? v : {});

function armar(H, N) {
  const X = estructura(H), errores = [], avisos = [], mal = (t) => errores.push(t);
  const RAIZ = ['titulo', 'resumen', 'repo', 'columnas', 'sistema', 'externos', 'notas', 'relaciones', 'quitar', 'agregar', 'flujos', 'adentro', 'tablas', 'idea', 'riesgos', 'lectura'];
  for (const k of Object.keys(N)) if (!RAIZ.includes(k)) mal(`notas.json: no existe el campo «${k}»`);
  const extra = N.agregar || {}, notas = N.notas || {};
  const propias = (id) => { const o = nota(notas[id]); for (const k of FIJOS) if (k in o) mal(`${id}: «${k}» lo pone la estructura. Sacalo de la nota`); return o; };

  // Cajas: entra lo que tiene nota. El archivo de un símbolo entra con él.
  const elegidos = [], deArchivo = new Set();
  // Si la migración anterior tiene nota, se dibuja y la función aparece en las dos. Si no, queda solo la referencia.
  for (const s of X.simbolos.values()) if (s.previa && notas[s.previa.en] && notas[s.id]) Object.assign(s, { enAntes: s.previa.en, lAntes: s.previa.l });
  for (const id of Object.keys(notas)) {
    if (X.archivos.has(id)) { deArchivo.add(id); continue; }
    const s = X.simbolos.get(id);
    if (!s) mal(`${id}: no está en el análisis. Los nombres salen de extraer.cjs. Si falta de verdad, va en «agregar»`);
    else if (s.fue) mal(`${id}: se mudó a ${s.fue}. La nota va en ${[...X.simbolos.values()].find((y) => y.clave === s.clave && y.ruta === s.fue)?.id}`);
    else if (s.e === 'igual' && typeof s.lAntes === 'string') mal(`${id}: se vuelve a crear igual que en ${s.lAntes}. No cambia, así que no va en el mapa`);
    else { elegidos.push(s); deArchivo.add(s.en); if (s.enAntes) deArchivo.add(s.enAntes); }
  }
  for (const m of extra.metodos || []) if (X.archivos.has(m.en)) deArchivo.add(m.en);
  const sinNota = [...deArchivo].filter((id) => !notas[id]);
  if (sinNota.length) mal(`Falta la nota de estos archivos: ${sinNota.join(', ')}`);
  const cajaArchivo = [...deArchivo].map((id) => X.archivos.get(id)), esta = new Set(elegidos.map((s) => s.id));

  // Relaciones: las del análisis entre cajas que están. Si quien llama es una función interna sin caja, cuenta como de la que la contiene.
  // Del otro lado solo sube un método a su clase: llamar a una función interna no es llamar a la de afuera.
  const padre = (s) => { const c = s.clave.split('.'); return c.length > 1 ? X.simbolos.get(X.porClave.get(`${s.en}#${c.slice(0, -1).join('.')}`)) : null; };
  const subir = (id, destino) => { let s = X.simbolos.get(id); while (s && !esta.has(s.id)) { const q = padre(s); s = destino && q?.tipo !== 'clase' ? null : q; } return s?.id || null; };
  const rel = new Map(), prioridad = ['llama', 'red', 'evento', 'recibe', 'implementa'];
  for (const r of H.relaciones) {
    const de = subir(r.de), a = subir(r.a, true);
    if (!de || !a || de === a) continue;
    const k = `${de}>${a}`, y = rel.get(k), A = r.e === 'igual' || r.e === 'eliminado', D = r.e !== 'eliminado', duda = r.certeza === 'contrato' || r.certeza === 'nombre';
    const texto = r.certeza === 'nombre' ? 'por nombre' : r.certeza === 'contrato' ? (r.nota?.startsWith('.') ? 'usa ' + r.nota : r.nota) : r.nota || (de !== r.de ? `en ${X.simbolos.get(r.de).n}` : '');
    if (!y) rel.set(k, { tipo: r.tipo, A, D, posible: r.e === 'posible', duda, nota: texto });
    else { y.A ||= A; y.D ||= D; y.posible &&= r.e === 'posible'; if (y.duda && !duda) Object.assign(y, { duda, nota: texto }); if (prioridad.indexOf(r.tipo) < prioridad.indexOf(y.tipo)) Object.assign(y, { tipo: r.tipo, nota: texto }); }
  }
  for (const k of N.quitar || []) if (!rel.delete(k)) mal(`quitar: no hay ninguna relación ${k}`);
  for (const t of N.relaciones || []) {
    const m = RELACION.exec(t);
    if (!m) { mal(`relaciones: no se entiende «${t}». Formato: desde>hacia tipo | nota`); continue; }
    const [, signo, de, a, tipo, txt] = m, k = `${de}>${a}`, y = rel.get(k), duda = /^\?/.test(txt || '');
    const limpio = (txt || '').replace(/^\?\s*/, '');
    if (y) { if (signo) { y.A = signo === '-'; y.D = signo === '+'; } Object.assign(y, { tipo: tipo || y.tipo, nota: limpio || y.nota, duda: txt ? duda : y.duda, posible: false }); }
    else rel.set(k, { tipo: tipo || 'llama', A: signo !== '+', D: signo !== '-', nota: limpio, duda });
  }
  const textoRel = ([k, r]) => `${r.posible || r.A === r.D ? '' : r.D ? '+' : '-'}${k}${r.tipo === 'llama' ? '' : ' ' + r.tipo}${r.nota || r.duda ? ` |${r.duda ? '?' : ''} ${r.nota || ''}`.trimEnd() : ''}`;

  // Importaciones entre archivos que no se explican por una llamada.
  const cubierto = new Set([...rel.keys()].map((k) => k.split('>').map((id) => X.simbolos.get(id)?.en).join('>'))), importa = [];
  for (const f of H.archivos) if (deArchivo.has(f.id) && f.simbolos) {
    const de = new Map(H.archivos.map((y) => [y.id, y]));
    for (const [l, signo] of [[f.usan, ''], [f.dejan, '-']]) for (const u of l) if (deArchivo.has(u) && u !== f.id && !cubierto.has(`${u}>${f.id}`)) importa.push(`${signo || (de.get(u)?.importaMas?.includes(f.id) ? '+' : '')}${u}>${f.id} importa`);
  }

  // Columnas: las escritas, o una por carpeta en el orden en que se usan.
  const ext = N.externos || [], izq = ext.some((o) => o.lado === 'izquierda'), der = ext.some((o) => o.col === undefined && o.lado !== 'izquierda');
  const bajo = (ruta, l) => l.findIndex((c) => (c.rutas || []).some((r) => ruta === r || ruta.startsWith(r.replace(/\/?$/, '/'))));
  let cols = N.columnas;
  if (!cols) {
    const carpeta = (r, n) => r.split('/').slice(0, -1).slice(0, n).join('/') || '.';
    let n = 9, grupos;
    do grupos = [...new Set(cajaArchivo.map((f) => carpeta(f.ruta, n)))]; while (grupos.length > 5 && --n > 1);
    const g = (id) => carpeta(X.archivos.get(X.simbolos.get(id)?.en || id).ruta, n), flecha = new Map(grupos.map((x) => [x, 0]));
    for (const k of rel.keys()) { const [a, b] = k.split('>'); if (!X.simbolos.has(a) || !X.simbolos.has(b)) continue; if (g(a) !== g(b)) { flecha.set(g(a), flecha.get(g(a)) - 1); flecha.set(g(b), flecha.get(g(b)) + 1); } }
    cols = grupos.sort((a, b) => flecha.get(a) - flecha.get(b)).map((r) => ({ t: r.split('/').slice(-2).join('/'), rutas: [r] }));
    // Una carpeta contenida en otra gana por ser más precisa.
    cols.precisa = true;
  }
  const corre = izq ? 1 : 0, titulos = (l) => [...(izq ? ['Quién lo usa'] : []), ...l, ...(der ? ['Afuera'] : [])];
  const columnaDe = (ruta) => { let i = bajo(ruta, cols); if (cols.precisa) { const l = cols.map((c, j) => [j, c.rutas[0]]).filter(([, r]) => r === '.' || ruta.startsWith(r + '/')).sort((a, b) => b[1].length - a[1].length); i = l[0]?.[0] ?? -1; } if (i < 0) mal(`${ruta}: no entra en ninguna columna. Sumá su carpeta a «rutas»`); return Math.max(0, i) + corre; };

  // Sistema: cada parte dice qué carpetas abarca.
  const partes = (N.sistema || []).map((o, i) => ({ ...o, id: o.id || `s-${i + 1}` })), dentro = (ruta) => { const i = bajo(ruta, partes); if (partes.length && i < 0) mal(`${ruta}: ninguna parte de «sistema» la incluye`); return partes[i]?.id; };
  const cambiaron = new Set();
  const archivos = cajaArchivo.map((f) => { const o = { ...f }; if (o.e === 'igual') delete o.e; const en = dentro(f.ruta); if (en && o.e) cambiaron.add(en); return { ...o, col: columnaDe(f.ruta), ...(en ? { en } : {}), ...propias(f.id) }; });
  const metodos = elegidos.map((s) => ({ id: s.id, n: s.n, en: s.en, ...(s.enAntes ? { enAntes: s.enAntes } : {}), ...(s.l ? { l: s.l } : {}), ...(s.lAntes ? { lAntes: s.lAntes } : {}), ...(s.e !== 'igual' ? { e: s.e } : {}), ...propias(s.id) }));
  const sacar = ({ lado, rutas, t, ...o }) => o;
  const d = {
    version: 2, pr: { titulo: N.titulo, resumen: N.resumen, base: H.base, head: H.head, ...(N.repo ? { repo: N.repo } : {}) },
    columnas: { ...(partes.length ? { sistema: titulos(partes.map((o) => o.t || ' ')) } : {}), archivos: titulos(cols.map((c) => c.t)), metodos: titulos(cols.map((c) => c.t)) },
    externos: ext.map((o) => ({ col: o.lado === 'izquierda' ? 0 : [partes.length + corre, cols.length + corre, cols.length + corre], ...sacar(o) })),
    ...(partes.length ? { sistema: partes.map((o, i) => ({ ...(cambiaron.has(o.id) ? { e: 'cambio' } : {}), col: i + corre, ...sacar(o) })) } : {}),
    archivos: [...archivos, ...(extra.archivos || []).map((f) => ({ ...(partes.length ? { en: dentro(f.ruta || '') } : {}), col: columnaDe(f.ruta || ''), ...f }))], metodos: [...metodos, ...(extra.metodos || [])],
    relaciones: { metodos: [...rel].map(textoRel), ...(importa.length ? { archivos: importa } : {}) },
    flujos: N.flujos || [], ...(N.adentro ? { adentro: N.adentro } : {}), ...(N.tablas ? { tablas: N.tablas } : {}), ...(N.idea ? { idea: N.idea } : {}), ...(N.riesgos ? { riesgos: N.riesgos } : {}), ...(N.lectura ? { lectura: N.lectura } : {}),
  };
  if (metodos.length > TOPE) avisos.push(`Hay ${metodos.length} métodos. Con más de ${TOPE} se lee mal: sacá notas o dividí por flujo.`);
  const tapado = (s) => esta.has(padre(s)?.id);
  const afuera = [...X.simbolos.values()].filter((s) => s.e !== 'igual' && !s.fue && !esta.has(s.id) && !tapado(s) && !['permiso', 'borrado', 'constante'].includes(s.tipo));
  if (afuera.length) avisos.push(`Cambian y no están en el mapa: ${afuera.map((s) => s.id).join(', ')}`);
  return { d, errores, avisos };
}

module.exports = { estructura, proponer, armar };

if (require.main === module) {
  const [sitio, ...resto] = process.argv.slice(2), p = console.log, salir = (t) => { console.error(t); process.exit(1); };
  const USO = 'Uso: node armar.cjs <carpeta del mapa> <base>..<head>\n     node armar.cjs <carpeta del mapa>\nSin informe previo: node armar.cjs <carpeta del mapa> --head <commit> --rama-destino <rama>';
  if (!sitio || sitio.startsWith('--') || /[^.\/]\.\.\.?[^.\/]/.test(sitio)) salir(`Falta la carpeta del mapa, que va primero.\n${USO}`);
  const de = path.join(sitio, 'origen.json'), fn = path.join(sitio, 'notas.json');
  let O, x;
  try {
    if (resto.length) {
      const o = pedido(resto);
      if (o.sueltos.length || !o.head || !o.destino) throw new Error(`${o.sueltos.length ? `No entiendo «${o.sueltos.join(' ')}»` : 'Falta decir qué PR'}.\n${USO}`);
      O = { repo: path.resolve(o.repo), destino: o.destino, cabeza: o.head, modulos: o.modulos && path.resolve(o.modulos) };
    } else if (!(O = C.json(de))) throw new Error(`${sitio} no está preparada. Falta el primer paso.\n${USO}`);
    x = analizar(O.repo, O.destino, O.cabeza, { modulos: O.modulos, mapa: true });
  } catch (e) { salir(e.message); }
  const repo = resto.length > 0;
  if (repo) { fs.mkdirSync(sitio, { recursive: true }); fs.cpSync(path.join(__dirname, 'sitio'), sitio, { recursive: true }); }
  // Los commits quedan fijos: si la rama avanza, este mapa sigue hablando de los mismos.
  if (repo) fs.writeFileSync(de, JSON.stringify({ ...O, destino: x.hechos.base, cabeza: x.hechos.head }));
  const guardadas = x.dir && C.json(path.join(x.dir, 'mapa.json')), otras = fs.existsSync(fn) && C.json(fn);
  if (repo && !fs.existsSync(fn) && guardadas) { fs.writeFileSync(fn, JSON.stringify(guardadas.notas, null, 1)); p(`Recuperé las notas de un mapa anterior de estos mismos commits en ${fn}. Son interpretación de un agente: revisalas antes de darlas por buenas.`); }
  else if (repo && !otras) {
    const X = estructura(x.hechos), l = proponer(x.hechos, X), porArchivo = new Map();
    for (const s of l) porArchivo.set(s.en, [...(porArchivo.get(s.en) || []), s]);
    p(`Carpeta lista. Falta ${fn}.\nCajas propuestas, ${l.length} de ${[...X.simbolos.values()].filter((s) => s.e !== 'igual' || s.contexto).length}. El estado, la línea y las relaciones ya están resueltos.`);
    for (const [f, ss] of porArchivo) p(`  ${f} [${X.archivos.get(f).e || 'contexto'}]: ${ss.map((s) => `${s.id}${s.e === 'igual' ? '' : ` (${s.e})`}`).join(', ')}`);
  }
  if (fs.existsSync(fn)) {
    const N = C.json(fn);
    if (!N) salir(`${fn} no es JSON válido.`);
    const { d, errores, avisos } = armar(x.hechos, N), r = errores.length ? { errores: [], avisos: [] } : preparar(d), malas = [...errores, ...r.errores];
    if (malas.length) { p(`${malas.length} para corregir en notas.json`); for (const m of malas) p('  ✗ ' + m); process.exit(1); }
    fs.writeFileSync(path.join(sitio, 'datos.js'), `// Generado por armar.cjs. Para cambiarlo editá notas.json y volvé a armar.\nwindow.PRLENS = ${JSON.stringify(d, null, 1)};\n`);
    if (x.dir) C.escribir(path.join(x.dir, 'mapa.json'), JSON.stringify({ base: d.pr.base, head: d.pr.head, fecha: new Date().toISOString(), notas: N }));
    p(`datos.js listo: ${d.archivos.length} archivos, ${d.metodos.length} métodos, ${d.relaciones.metodos.length} relaciones, ${d.flujos.length} flujos.`);
    for (const a of [...avisos, ...r.avisos]) p('  · ' + a);
  }
}
