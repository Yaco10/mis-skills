// Contrato de datos de PRLens. Lo usan el motor en el navegador y comprobar.cjs en Node.
// Recibe window.PRLENS (datos.js), lo valida y devuelve un modelo listo para dibujar.
// La referencia para escribir datos.js está en referencias/contrato.md.
(function (raiz) {
  const VERSION = 2;

  const ESTADOS = { igual: 'sin cambios', nuevo: 'nuevo', cambio: 'cambió', eliminado: 'se elimina', movido: 'se movió' };

  // clase agrupa el trazo: ejecucion (línea llena), datos, parametro y estatica (punteada).
  const TIPOS = {
    llama: { sale: 'llama a', clase: 'ejecucion', leyenda: 'Llama, según el código' },
    red: { sale: 'pide por red a', clase: 'ejecucion', leyenda: 'Pide por red a otro servicio' },
    evento: { sale: 'avisa a', clase: 'ejecucion', leyenda: 'Dispara un evento' },
    navega: { sale: 'navega a', clase: 'ejecucion', leyenda: 'Navega a otra pantalla' },
    sigue: { sale: 'sigue en', clase: 'ejecucion', leyenda: 'Sigue en' },
    lee: { sale: 'lee de', clase: 'datos', leyenda: 'Lee datos' },
    escribe: { sale: 'escribe en', clase: 'datos', leyenda: 'Escribe datos' },
    recibe: { sale: 'recibe como parámetro', clase: 'parametro', leyenda: 'Recibe la función como parámetro, no la importa' },
    importa: { sale: 'importa', clase: 'estatica', leyenda: 'Importa. No prueba que la llame' },
    implementa: { sale: 'implementa', clase: 'estatica', leyenda: 'Implementa un contrato' },
  };
  // Cuando varias relaciones entre métodos suben a una sola entre archivos, gana la primera de esta lista.
  const PRIORIDAD = ['escribe', 'lee', 'red', 'llama', 'evento', 'navega', 'recibe', 'implementa', 'importa', 'sigue'];

  const NIVELES = ['sistema', 'archivos', 'metodos'];
  const COMUNES = ['id', 'n', 'nAntes', 'sub', 'e', 'que', 'antes', 'despues', 'cambio', 'estable', 'contrato', 'efectos', 'porque', 'conceptos', 'riesgos', 'afectado'];
  const CLAVES = {
    raiz: ['version', 'pr', 'columnas', 'externos', 'sistema', 'archivos', 'metodos', 'relaciones', 'flujos', 'adentro', 'tablas', 'idea', 'riesgos', 'lectura'],
    pr: ['titulo', 'resumen', 'base', 'head', 'repo'],
    externos: [...COMUNES, 'col'],
    sistema: [...COMUNES, 'col'],
    archivos: [...COMUNES, 'col', 'en', 'ruta', 'rutaAntes'],
    metodos: [...COMUNES, 'en', 'enAntes', 'l', 'lAntes'],
    adentro: ['de', 'titulo', 'columnas', 'pasos', 'sigue', 'flujos'],
    pasos: [...COMUNES, 'col', 'l', 'lAntes'],
    flujos: ['id', 't', 'que', 'antes', 'pasos', 'traza'],
    tablas: ['tabla', 'e', 'antes', 'despues', 'para'],
  };

  const RELACION = /^([+-])?([^\s>|]+)>([^\s>|]+)(?:\s+([a-z]+))?\s*(?:\|\s*(\?)?\s*(.*))?$/;
  const SECRETO = /-----BEGIN [A-Z ]*PRIVATE KEY|\beyJ[\w-]{15,}\.[\w-]{10,}|\bsb_secret_\w+|\bsk-[\w-]{20,}|\bgh[pousr]_\w{20,}|\bAKIA[0-9A-Z]{16}\b/;

  const fantasma = (id) => id + '@antes';

  function preparar(d) {
    const errores = [];
    const avisos = [];
    const mal = (t) => errores.push(t);
    if (!d || typeof d !== 'object') return { errores: ['datos.js no define window.PRLENS'], avisos, modelo: null };
    if (d.version !== VERSION)
      return { errores: [`datos.js usa el contrato ${d.version ?? 'sin versión'} y este motor entiende el ${VERSION}`], avisos, modelo: null };

    const lista = (o, k, donde) => {
      const v = o?.[k];
      if (v === undefined) return [];
      if (!Array.isArray(v)) { mal(`${donde}${k}: tiene que ser una lista`); return []; }
      return v;
    };
    const claves = (o, tipo, donde) => {
      for (const k of Object.keys(o)) if (!CLAVES[tipo].includes(k)) mal(`${donde}: no existe el campo «${k}»`);
    };
    claves(d, 'raiz', 'datos.js');
    const pr = d.pr || {};
    claves(pr, 'pr', 'pr');
    if (!pr.titulo) mal('pr: falta titulo');
    for (const k of ['base', 'head']) if (!/^[0-9a-f]{7,40}$/.test(pr[k] || '')) mal(`pr.${k}: tiene que ser el commit, de 7 a 40 caracteres hexadecimales`);
    if (pr.repo && !/^https:\/\/[^\s"<>]+$/.test(pr.repo)) mal('pr.repo: tiene que ser una dirección https');

    // Textos sin completar y secretos, en cualquier parte
    (function mirar(v, donde) {
      if (typeof v === 'string') {
        if (/\{\{.*?\}\}|\bTODO\b|\bCOMPLETAR\b/.test(v)) mal(`${donde}: quedó un texto sin completar`);
        if (SECRETO.test(v)) mal(`${donde}: parece contener un secreto`);
      } else if (v && typeof v === 'object') for (const k in v) mirar(v[k], donde ? `${donde}.${k}` : k);
    })(d, '');

    const N = [{}, {}, {}];
    const usados = new Map();
    const registrar = (o, tipo) => {
      const donde = `${tipo} «${o?.id ?? o?.n ?? '?'}»`;
      if (!o || typeof o !== 'object') { mal(`${tipo}: hay una entrada que no es un objeto`); return null; }
      claves(o, tipo, donde);
      if (!/^[\w.-]+$/.test(o.id || '')) { mal(`${donde}: falta el id, o tiene caracteres que no son letras, números, punto o guion`); return null; }
      if (usados.has(o.id)) { mal(`${donde}: el id ya se usa en ${usados.get(o.id)}`); return null; }
      usados.set(o.id, tipo);
      const e = o.e || 'igual';
      if (!o.n) mal(`${donde}: falta el nombre (n)`);
      if (!ESTADOS[e]) mal(`${donde}: el estado «${e}» no existe`);
      if (o.afectado && e !== 'igual') mal(`${donde}: «afectado» es para lo que no se modifica`);
      if (e === 'igual' ? !(o.que || o.despues) : e === 'nuevo' ? !(o.que || o.despues) : e === 'eliminado' ? !(o.que || o.antes) : !(o.antes && o.despues))
        mal(`${donde}: ${e === 'cambio' || e === 'movido' ? 'necesita «antes» y «despues»' : 'le falta la explicación (que)'}`);
      return { ...o, n: o.n || o.id, e, A: e !== 'nuevo', D: e !== 'eliminado' };
    };
    const columna = (o, l, donde) => {
      const c = Array.isArray(o.col) ? o.col[l] : o.col;
      const cols = d.columnas?.[NIVELES[l]];
      if (!Number.isInteger(c) || !Array.isArray(cols) || cols[c] === undefined) { mal(`${donde}: la columna no existe en columnas.${NIVELES[l]}`); return 0; }
      return c;
    };

    for (const o of lista(d, 'externos', '')) {
      const n = registrar(o, 'externos');
      if (n) for (const l of [0, 1, 2]) if (d.columnas?.[NIVELES[l]]) N[l][n.id] = { ...n, c: columna(o, l, `externos «${n.id}»`), ext: true };
    }
    for (const o of lista(d, 'sistema', '')) {
      const n = registrar(o, 'sistema');
      if (n) N[0][n.id] = { ...n, c: columna(o, 0, `sistema «${n.id}»`) };
    }
    const dentroDe = (n, padre, donde) => {
      if (!padre) return mal(`${donde}: «en» apunta a algo que no existe`);
      if (n.A && !padre.A) mal(`${donde}: existe antes, pero ${padre.n} es nuevo. Usá enAntes, o escribí lAntes como ruta:línea si su versión anterior está en otro archivo`);
      if (n.D && !padre.D) mal(`${donde}: sigue existiendo después, pero ${padre.n} se elimina`);
      if (n.e !== 'igual' && padre.e === 'igual') mal(`${donde}: cambia, pero ${padre.n} figura sin cambios`);
    };
    for (const o of lista(d, 'archivos', '')) {
      const n = registrar(o, 'archivos');
      if (!n) continue;
      const donde = `archivos «${n.id}»`;
      if (!o.ruta) mal(`${donde}: falta la ruta`);
      if (n.e === 'movido' && !o.rutaAntes) mal(`${donde}: se movió, pero falta rutaAntes`);
      const ruta = o.ruta || '';
      N[1][n.id] = { ...n, up: o.en, c: columna(o, 1, donde), ruta, sub: o.sub || ruta.split('/').slice(-3, -1).join('/') };
      if (d.sistema) dentroDe(n, N[0][o.en], donde);
    }
    for (const o of lista(d, 'metodos', '')) {
      const n = registrar(o, 'metodos');
      if (!n) continue;
      const donde = `metodos «${n.id}»`;
      const f = N[1][o.en];
      if (!f || f.ext) { mal(`${donde}: «en» no apunta a un archivo`); continue; }
      if (n.D && !(o.l > 0)) mal(`${donde}: falta la línea (l)`);
      const [antesRuta, antesLinea] = typeof o.lAntes === 'string' ? [o.lAntes.replace(/:\d+$/, ''), +o.lAntes.split(':').pop()] : [null, o.lAntes];
      if (n.e === 'eliminado' && !antesLinea) mal(`${donde}: falta la línea anterior (lAntes)`);
      const base = { ...n, l: o.l, la: antesLinea, ruta: f.ruta, rutaAntes: antesRuta || f.rutaAntes || f.ruta };
      if (o.enAntes) {
        // Un símbolo que cambia de archivo se dibuja dos veces: donde estaba y donde quedó.
        const fa = N[1][o.enAntes];
        if (!fa || fa.ext) { mal(`${donde}: «enAntes» no apunta a un archivo`); continue; }
        if (n.e !== 'movido' && n.e !== 'cambio') mal(`${donde}: con enAntes el estado tiene que ser movido o cambio`);
        if (!fa.A) mal(`${donde}: ${fa.n} no existía antes`);
        if (!f.D) mal(`${donde}: ${f.n} no existe después`);
        const g = fantasma(n.id);
        N[2][g] = { ...base, id: g, n: o.nAntes || n.n, up: fa.id, c: fa.c, A: true, D: false, par: n.id, ruta: fa.ruta, rutaAntes: antesRuta || fa.rutaAntes || fa.ruta };
        N[2][n.id] = { ...base, up: f.id, c: f.c, A: false, D: true, par: g };
      } else {
        N[2][n.id] = { ...base, up: f.id, c: f.c };
        // Una función SQL redefinida en una migración nueva: lAntes dice en qué archivo estaba su versión anterior.
        if (!(antesRuta && !f.A && n.e === 'cambio')) dentroDe(n, f, donde);
      }
    }

    // Relaciones
    const leer = (texto, nodos, tipoBase, donde) => {
      const m = RELACION.exec(String(texto).trim());
      if (!m) { mal(`${donde}: no se entiende «${texto}». Formato: desde>hacia tipo | nota`); return []; }
      const [, signo, a, b, tipo = tipoBase, duda, nota] = m;
      if (!TIPOS[tipo]) { mal(`${donde}: el tipo «${tipo}» no existe, en «${texto}»`); return []; }
      if (!nodos[a] || !nodos[b]) { mal(`${donde}: «${texto}» usa una caja que no existe (${nodos[a] ? b : a})`); return []; }
      const una = (x, y, A, D) => ({ a: x, b: y, id: `${x}>${y}`, tipo, nota: nota || '', duda: !!duda, A, D });
      const antesDe = (id) => (nodos[fantasma(id)] ? fantasma(id) : id);
      const [aa, bb] = [antesDe(a), antesDe(b)];
      const A = signo !== '+' && nodos[aa].A && nodos[bb].A;
      const D = signo !== '-' && nodos[a].D && nodos[b].D;
      if (signo === '+' && !D) mal(`${donde}: «${texto}» se agrega, pero una de las cajas no existe después`);
      if (signo === '-' && !A) mal(`${donde}: «${texto}» se quita, pero una de las cajas no existía antes`);
      if (!signo && !A && !D) mal(`${donde}: «${texto}» une algo que se elimina con algo nuevo`);
      if (aa === a && bb === b) return A || D ? [una(a, b, A, D)] : [];
      return [...(A ? [una(aa, bb, true, false)] : []), ...(D ? [una(a, b, false, true)] : [])];
    };
    const juntar = (textos, nodos, tipoBase, donde) => {
      const m = new Map();
      for (const t of textos) for (const r of leer(t, nodos, tipoBase, donde)) {
        if (m.has(r.id)) mal(`${donde}: la relación ${r.id} está repetida`);
        m.set(r.id, r);
      }
      return m;
    };
    if (d.relaciones) for (const k of Object.keys(d.relaciones)) if (!NIVELES.includes(k)) mal(`relaciones: no existe el nivel «${k}»`);
    const R = NIVELES.map((k, l) => juntar(lista(d.relaciones, k, 'relaciones.'), N[l], 'llama', `relaciones.${k}`));
    // Los niveles de arriba se deducen de los de abajo. Lo escrito a mano completa o corrige el tipo y la nota.
    for (const l of [1, 0]) {
      const sube = new Map();
      for (const r of R[l + 1].values()) {
        const x = N[l][r.a] ? r.a : N[l + 1][r.a].up, y = N[l][r.b] ? r.b : N[l + 1][r.b].up;
        if (x === y || !N[l][x] || !N[l][y]) continue;
        const id = `${x}>${y}`, s = sube.get(id) || { a: x, b: y, id, tipos: new Set(), A: false, D: false, duda: true };
        s.tipos.add(r.tipo); s.A ||= r.A; s.D ||= r.D; s.duda &&= r.duda;
        sube.set(id, s);
      }
      for (const [id, s] of sube) {
        s.A &&= N[l][s.a].A && N[l][s.b].A;
        s.D &&= N[l][s.a].D && N[l][s.b].D;
        if (!s.A && !s.D) continue;
        const tipo = PRIORIDAD.find((t) => s.tipos.has(t)), propia = R[l].get(id);
        if (propia) { propia.A ||= s.A; propia.D ||= s.D; }
        else R[l].set(id, { a: s.a, b: s.b, id, tipo, nota: '', duda: s.duda, A: s.A, D: s.D });
      }
    }
    const E = R.map((m) => [...m.values()]);

    // Flujos
    const subir = (id, l) => {
      if (l === 3 || N[l][id]) return id;
      const f = N[2][id]?.up;
      return l === 1 ? f : N[1][f]?.up;
    };
    const flujo = (f, nodos, donde) => {
      const quien = `${donde} «${f?.id ?? '?'}»`;
      claves(f, 'flujos', quien);
      if (!f.id || !f.t) mal(`${quien}: falta id o t`);
      const pasos = (lst, cual) => {
        if (!Array.isArray(lst) || !lst.length) { mal(`${quien}: «${cual}» no tiene pasos`); return null; }
        return lst.map((p, i) => {
          const [par, etiqueta, texto, op = ''] = Array.isArray(p) ? p : [];
          const q = `${quien}, ${cual}, paso ${i + 1}`;
          let [a, b] = String(par).split('>');
          if (cual === 'antes') [a, b] = [a, b].map((x) => (nodos[fantasma(x)] ? fantasma(x) : x));
          for (const x of [a, b]) {
            if (!nodos[x]) mal(`${q}: no existe la caja «${x}»`);
            else if (!nodos[x][cual === 'antes' ? 'A' : 'D']) mal(`${q}: «${x}» no existe en ese momento`);
          }
          if (!etiqueta || !texto) mal(`${q}: falta la etiqueta o la explicación`);
          const ops = op.split(' ').filter(Boolean);
          for (const o of ops) if (o !== 'r' && o !== 'par') mal(`${q}: la opción «${o}» no existe`);
          return { a, b, k: etiqueta || '', x: texto || '', r: ops.includes('r'), par: ops.includes('par') };
        });
      };
      const D = f.pasos === 'eliminado' ? null : pasos(f.pasos, 'pasos');
      let A = null, sinA = '';
      if (f.antes === 'igual') { if (D) A = pasos(f.pasos, 'antes'); }
      else if (f.antes === 'no-existia') sinA = 'Este flujo no existía antes del PR.';
      else if (f.antes === 'sin-datos') sinA = 'No hay información suficiente para mostrar cómo era antes.';
      else if (Array.isArray(f.antes)) A = pasos(f.antes, 'antes');
      else mal(`${quien}: falta «antes». Puede ser una lista de pasos, igual, no-existia o sin-datos`);
      if (!D && !A) mal(`${quien}: un flujo eliminado necesita sus pasos de antes`);
      return { id: f.id, t: f.t, d: f.que || '', A, D, sinA, igual: f.antes === 'igual', traza: !!f.traza };
    };
    const unicos = (fl, donde) => { const s = new Set(); for (const f of fl) { if (s.has(f.id)) mal(`${donde}: el flujo ${f.id} está repetido`); s.add(f.id); } return fl; };
    const flujos = unicos(lista(d, 'flujos', '').map((f) => flujo(f, N[2], 'flujos')), 'flujos');

    // Adentro de una función
    const adentro = {};
    for (const x of lista(d, 'adentro', '')) {
      const donde = `adentro «${x.de}»`, m = N[2][x.de];
      claves(x, 'adentro', donde);
      if (!m || m.ext) { mal(`${donde}: «de» no apunta a un método`); continue; }
      if (adentro[x.de]) mal(`${donde}: está repetido`);
      const nodos = {};
      for (const o of lista(x, 'pasos', donde + ' ')) {
        const n = registrar(o, 'pasos');
        if (!n) continue;
        if (!x.columnas || x.columnas[o.col] === undefined) mal(`${donde}, «${n.id}»: la columna no existe`);
        nodos[n.id] = { ...n, c: o.col || 0, la: o.lAntes, ruta: m.ruta, rutaAntes: m.rutaAntes };
        if (n.A && !(m.A || m.par)) mal(`${donde}, «${n.id}»: existe antes, pero la función es nueva`);
      }
      const rel = [...juntar(lista(x, 'sigue', donde + ' '), nodos, 'sigue', donde).values()];
      adentro[x.de] = { t: x.titulo || m.n, cols: x.columnas || [], N: nodos, E: rel, flujos: unicos(lista(x, 'flujos', donde + ' ').map((f) => flujo(f, nodos, donde)), donde) };
      if (!adentro[x.de].flujos.length) mal(`${donde}: necesita al menos un flujo`);
    }

    // Cada paso tiene que apoyarse en una relación que exista en ese momento, en todos los niveles
    const buscar = (rel, a, b, v) => rel.find((e) => e.a === a && e.b === b && e[v]) || rel.find((e) => e.a === b && e.b === a && e[v]) || null;
    const revisar = (f, rel, l, donde) => {
      for (const v of ['A', 'D']) for (const [i, p] of (f[v] || []).entries()) {
        const a = subir(p.a, l), b = subir(p.b, l);
        if (a && b && a !== b && !buscar(rel, a, b, v)) mal(`${donde} «${f.id}», ${v === 'A' ? 'antes' : 'después'}, paso ${i + 1}: falta la relación ${a}>${b}`);
      }
    };
    if (!errores.length) {
      for (const f of flujos) for (const l of [0, 1, 2]) if (Object.keys(N[l]).length) revisar(f, E[l], l, `nivel ${NIVELES[l]}, flujo`);
      for (const k in adentro) for (const f of adentro[k].flujos) revisar(f, adentro[k].E, 3, `adentro «${k}», flujo`);
    }
    for (const t of lista(d, 'tablas', '')) {
      claves(t, 'tablas', `tablas «${t.tabla}»`);
      if (!t.tabla || !ESTADOS[t.e]) mal(`tablas «${t.tabla}»: falta el nombre o el estado`);
    }
    for (const l of [0, 1, 2]) for (const n of Object.values(N[l])) if (!n.ext && !E[l].some((e) => e.a === n.id || e.b === n.id)) avisos.push(`${NIVELES[l]} «${n.id}»: quedó suelta, sin ninguna relación`);
    if (!N[0] || !Object.keys(N[1]).length) mal('hacen falta al menos los archivos');

    return {
      errores, avisos,
      modelo: {
        pr, N, E, flujos, adentro, subir, buscar, columnas: NIVELES.map((k) => d.columnas?.[k] || []),
        tablas: d.tablas || [], idea: lista(d, 'idea', ''), riesgos: lista(d, 'riesgos', ''), lectura: lista(d, 'lectura', ''),
      },
    };
  }

  const api = { VERSION, ESTADOS, TIPOS, NIVELES, preparar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.PRLensContrato = api;
})(typeof window === 'undefined' ? globalThis : window);
