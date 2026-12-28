#!/usr/bin/env node
// Lo que ya se averiguó de un PR, guardado fuera del repositorio para no investigarlo dos veces.
// Una carpeta por repositorio, base y head. Tres clases de cosas que no se mezclan:
//   hechos.json          lo calculan las herramientas. Se rehace solo si cambian las herramientas o TypeScript
//   interpretacion.md    lo que entendió un agente. También mapa.json, las notas de PRLens
//   externo-<nombre>     copia fechada de algo de afuera: PR, issue, CI. Puede haber cambiado
// Uso: node cuaderno.cjs guardar <carpeta> interpretacion|externo <nombre> [--autor <quién>] < texto
//      node cuaderno.cjs leer <carpeta> [interpretacion|externo-<nombre>|mapa]
const fs = require('fs'), path = require('path'), os = require('os');

const segura = (d) => { try { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); const e = fs.statSync(d); fs.accessSync(d, fs.constants.W_OK); return !process.getuid || e.uid === process.getuid(); } catch { return false; } };
// La caché del usuario. Si el entorno no deja escribir ahí, la carpeta temporal.
function raices() {
  const fijas = process.env.EXPLICAR_PR_CUADERNO ? [process.env.EXPLICAR_PR_CUADERNO] : [path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'explicar-pr'), path.join(os.tmpdir(), `explicar-pr-${process.getuid?.() ?? 'local'}`)];
  return fijas;
}
function carpeta(id, base, head) {
  const dentro = path.join(id, `${base.slice(0, 12)}-${head.slice(0, 12)}`), l = raices();
  for (const r of l) if (fs.existsSync(path.join(r, dentro, 'hechos.json')) && segura(path.join(r, dentro))) return path.join(r, dentro);
  for (const r of l) if (segura(r) && segura(path.join(r, dentro))) {
    // Lo guardado en una carpeta que este entorno puede leer pero no escribir se trae a la que sí.
    const otra = l.map((x) => path.join(x, dentro)).find((x) => { try { return fs.existsSync(path.join(x, 'hechos.json')) && (!process.getuid || fs.statSync(x).uid === process.getuid()); } catch { return false; } });
    if (otra) try { fs.cpSync(otra, path.join(r, dentro), { recursive: true }); } catch { /* se calcula de nuevo */ }
    return path.join(r, dentro);
  }
  return null;
}
const escribir = (f, t) => { const tmp = `${f}.${process.pid}.tmp`; fs.writeFileSync(tmp, t, { mode: 0o600 }); fs.renameSync(tmp, f); };
const json = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const hace = (f) => { const h = (Date.now() - new Date(f)) / 36e5; return h < 1 ? 'hace menos de una hora' : h < 48 ? `hace ${Math.round(h)} h` : `hace ${Math.round(h / 24)} días`; };
const CABEZA = /^<!-- (\{.*\}) -->\n/;
const meta = (f) => { try { return JSON.parse(CABEZA.exec(fs.readFileSync(f, 'utf8'))[1]); } catch { return null; } };

function guardar(dir, clase, nombre, texto, autor) {
  const h = json(path.join(dir, 'hechos.json'));
  if (!h) throw new Error(`${dir} no es un cuaderno. Corré extraer.cjs primero y usá la carpeta que imprime.`);
  if (!texto.trim()) throw new Error('No llegó ningún texto.');
  const f = path.join(dir, (clase === 'externo' ? `externo-${nombre.replace(/[^\w.-]/g, '-')}` : clase) + '.md');
  escribir(f, `<!-- ${JSON.stringify({ clase, base: h.base, head: h.head, fecha: new Date().toISOString(), ...(autor ? { autor } : {}) })} -->\n${texto.trim()}\n`);
  return f;
}
// Qué hay guardado, en líneas para mostrar.
function resumen(dir) {
  const r = [];
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
    if (f.endsWith('.md')) { const m = meta(path.join(dir, f)); if (m) r.push(m.clase === 'externo' ? `${f.slice(8, -3)}, copia de afuera, ${hace(m.fecha)}. Puede haber cambiado` : `interpretación${m.autor ? ` de ${m.autor}` : ''}, ${hace(m.fecha)}`); }
    if (f === 'mapa.json') r.push(`notas de un mapa, ${hace(fs.statSync(path.join(dir, f)).mtime)}`);
  }
  return r;
}

module.exports = { carpeta, escribir, json, guardar, resumen };

if (require.main === module) {
  const args = process.argv.slice(2), i = args.indexOf('--autor'), autor = i < 0 ? '' : args.splice(i, 2)[1], [orden, dir, que, nombre] = args;
  try {
    if (orden === 'guardar' && dir && (que === 'interpretacion' || (que === 'externo' && nombre))) {
      const texto = fs.readFileSync(0, 'utf8'), f = guardar(dir, que, nombre, texto, autor);
      // Lo externo se muestra al guardarlo: así se lee una sola vez.
      if (que === 'externo') process.stdout.write(texto.trim() + '\n');
      else console.log('Guardado en ' + f);
    } else if (orden === 'leer' && dir) {
      if (!que) console.log(resumen(dir).join('\n') || 'No hay nada guardado además de los hechos.');
      else {
        const f = path.join(dir, que === 'mapa' ? 'mapa.json' : que + '.md'), m = meta(f);
        if (!fs.existsSync(f)) throw new Error(`No hay ${que} guardado para estos commits.`);
        if (m) console.log(m.clase === 'externo' ? `Copia de ${hace(m.fecha)}. Volvé a consultar lo que cambia: estado, CI y aprobaciones.` : `Interpretación de un agente, no un hecho comprobado. ${hace(m.fecha)}.`);
        process.stdout.write(fs.readFileSync(f, 'utf8').replace(CABEZA, ''));
      }
    } else throw new Error('Uso: node cuaderno.cjs guardar <carpeta> interpretacion|externo <nombre> [--autor <quién>] < texto\n     node cuaderno.cjs leer <carpeta> [interpretacion|externo-<nombre>|mapa]');
  } catch (e) { console.error(e.message); process.exit(1); }
}
