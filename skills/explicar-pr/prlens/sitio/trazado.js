// Calcula dónde va cada caja y por dónde pasa cada línea. No toca el DOM ni sabe qué es un PR.
// Entrada: cajas con columna, relaciones entre ellas y el tamaño de pantalla. Salida: posiciones y recorridos.
// Es determinista: las mismas cajas dan siempre las mismas posiciones. De eso depende comparar Antes y Después.
window.PRLensTrazado = function trazar({ nodos, relaciones, agrupar, chico, titulos }) {
  const ANCHO = chico ? 190 : 264, ALTO = chico ? 88 : 104;
  const MARGEN = 14, CABEZA = chico ? 36 : 42, ENTRE_CAJAS = chico ? 44 : 60, ENTRE_METODOS = 58;

  // 1. Repartir en columnas. En el nivel de métodos, cada archivo agrupa los suyos.
  const porColumna = {};
  for (const n of nodos) (porColumna[n.c] ??= []).push(n);
  const indices = Object.keys(porColumna).map(Number).sort((a, b) => a - b);
  const columnas = indices.map((c) => {
    const grupos = [];
    for (const n of porColumna[c]) {
      if (agrupar && n.up) {
        let g = grupos.find((x) => x.f === n.up);
        if (!g) grupos.push((g = { f: n.up, m: [] }));
        g.m.push(n.id);
      } else grupos.push({ m: [n.id] });
    }
    return grupos;
  });
  const alto = (g) => (g.f ? CABEZA + MARGEN + g.m.length * ALTO + (g.m.length - 1) * ENTRE_METODOS : ALTO);
  const colDe = {};
  columnas.forEach((c, i) => c.forEach((g) => g.m.forEach((m) => (colDe[m] = i))));

  // 2. Ordenar cada columna para acortar las líneas, probando intercambios de a dos.
  const ubicar = () => {
    const y = {};
    for (const c of columnas) {
      let t = -(c.reduce((s, g) => s + alto(g), 0) + ENTRE_CAJAS * (c.length - 1)) / 2;
      for (const g of c) {
        g.y = t;
        let q = t + (g.f ? CABEZA : 0);
        for (const m of g.m) { y[m] = q; q += ALTO + ENTRE_METODOS; }
        t += alto(g) + ENTRE_CAJAS;
      }
    }
    return y;
  };
  const costo = () => {
    const y = ubicar();
    let s = 0;
    for (const e of relaciones) {
      const d = Math.abs(y[e.a] - y[e.b]);
      if (colDe[e.a] !== colDe[e.b]) s += d;
      else s += d > ALTO + ENTRE_CAJAS + CABEZA + MARGEN + 5 ? d * 1.6 + 80 : d + (y[e.a] > y[e.b] ? 40 : 0);
    }
    return s;
  };
  let mejor = costo();
  const probar = (arr) => {
    let hubo = false;
    for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) {
      [arr[i], arr[j]] = [arr[j], arr[i]];
      const c = costo();
      if (c < mejor - 0.5) { mejor = c; hubo = true; } else [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return hubo;
  };
  for (let r = 0; r < 12; r++) {
    let hubo = false;
    for (const c of columnas) { hubo = probar(c) || hubo; for (const g of c) hubo = probar(g.m) || hubo; }
    if (!hubo) break;
  }

  // 3. Posiciones finales, con más aire entre columnas donde pasan más líneas.
  const y = ubicar();
  const ancho = columnas.map((c) => (c.some((g) => g.f) ? ANCHO + 2 * MARGEN : ANCHO));
  const uso = columnas.map(() => 0);
  for (const e of relaciones) {
    const a = colDe[e.a], b = colDe[e.b];
    if (a === b) uso[a]++;
    else { uso[Math.min(a, b)]++; if (Math.abs(a - b) > 1) uso[Math.max(a, b) - 1]++; }
  }
  const hueco = uso.map((u, i) => (i === columnas.length - 1 ? (u ? 90 : 0) : Math.min(360, Math.max(chico ? 120 : 172, 60 + 13 * u))));
  const x = [];
  let q0 = 0;
  columnas.forEach((c, i) => { x[i] = q0; q0 += ancho[i] + hueco[i]; });
  const pos = {}, cajas = [];
  columnas.forEach((c, i) => c.forEach((g) => {
    cajas.push({ i, x: x[i], y: g.y, w: ancho[i], h: alto(g), f: g.f, m: g.m });
    g.m.forEach((m) => (pos[m] = { x: x[i] + (ancho[i] - ANCHO) / 2, y: y[m], w: ANCHO, h: ALTO, i }));
  }));

  // 4. Lado de salida y de llegada de cada línea, y reparto de los puntos de contacto.
  const lineas = relaciones.map((e) => {
    const A = pos[e.a], B = pos[e.b], o = { e, A, B };
    if (A.i === B.i) {
      const orden = cajas.filter((b) => b.i === A.i).sort((p, q) => p.y - q.y).flatMap((b) => b.m);
      if (Math.abs(orden.indexOf(e.b) - orden.indexOf(e.a)) === 1) o.vecinas = true;
      else o.sa = o.sb = 'r';
    } else { o.sa = A.i < B.i ? 'r' : 'l'; o.sb = A.i < B.i ? 'l' : 'r'; }
    return o;
  });
  const puntos = {};
  for (const o of lineas) if (!o.vecinas) {
    (puntos[o.e.a + ' ' + o.sa] ??= []).push({ o, k: 'y1', t: o.B.y });
    (puntos[o.e.b + ' ' + o.sb] ??= []).push({ o, k: 'y2', t: o.A.y });
  }
  for (const k in puntos) {
    const l = puntos[k].sort((a, b) => a.t - b.t);
    l.forEach((p, i) => {
      const P = p.k === 'y1' ? p.o.A : p.o.B, lado = p.k === 'y1' ? p.o.sa : p.o.sb;
      p.o[p.k] = P.y + (P.h * (i + 1)) / (l.length + 1) + (l.length > 1 && lado === 'l' ? 7 : 0);
    });
  }

  // 5. Líneas que saltan columnas: buscar una altura libre para no pasar sobre otras cajas.
  const canales = columnas.map(() => []), ocupadas = [];
  for (const o of lineas) {
    if (o.vecinas) continue;
    const a = o.A.i, b = o.B.i;
    if (Math.abs(a - b) < 2) { o.g = [a === b ? a : Math.min(a, b)]; o.Y = []; } else {
      const lo = Math.min(a, b), hi = Math.max(a, b), medio = cajas.filter((q) => q.i > lo && q.i < hi);
      const libre = (Y) => medio.every((q) => Y < q.y - 9 || Y > q.y + q.h + 9) && ocupadas.every((u) => u.hi <= lo || u.lo >= hi || Math.abs(u.Y - Y) > 10);
      const pasos = [14, 26, 38, 50, 62, 74, 86, 98, 110, 122];
      const opciones = [o.y1, o.y2, ...medio.flatMap((q) => [q.y, q.y + q.h].flatMap((v, i) => pasos.map((d) => v + (i ? d : -d))))].filter(libre);
      const peso = (v) => Math.abs(v - o.y1) + Math.abs(v - o.y2) + (lineas.some((r) => r !== o && !r.vecinas && (Math.abs(r.y1 - v) < 7 || Math.abs(r.y2 - v) < 7)) ? 90 : 0);
      let Y = opciones.sort((p, q) => peso(p) - peso(q))[0];
      if (Y === undefined) { Y = Math.min(...cajas.map((q) => q.y)) - 40; while (!libre(Y)) Y -= 12; }
      ocupadas.push({ Y, lo, hi });
      o.g = a < b ? [lo, hi - 1] : [hi - 1, lo];
      o.Y = [Y];
    }
    const ys = [o.y1, ...o.Y, o.y2];
    o.t = o.g.map((g, i) => {
      const s = { lo: Math.min(ys[i], ys[i + 1]), hi: Math.max(ys[i], ys[i + 1]), L: [], R: [] };
      const desde = i === 0 ? (o.sa === 'r' ? 'L' : 'R') : a < b ? 'L' : 'R';
      const hasta = i === o.g.length - 1 ? (o.sb === 'l' ? 'R' : 'L') : a < b ? 'R' : 'L';
      s[desde].push(ys[i]); s[hasta].push(ys[i + 1]);
      canales[g].push(s);
      return s;
    });
  }

  // 6. Repartir los tramos verticales de cada canal en carriles, con la menor cantidad de cruces.
  canales.forEach((l, g) => {
    const carriles = [];
    l.sort((a, b) => a.lo - b.lo);
    for (const s of l) {
      if (s.hi - s.lo < 1) { s.k = 0; continue; }
      let k = carriles.findIndex((fin) => fin < s.lo - 16);
      if (k < 0) k = carriles.length;
      carriles[k] = s.hi; s.k = k;
    }
    const n = Math.max(1, carriles.length), ord = carriles.map((_, i) => i);
    const cruces = () => {
      let c = 0;
      for (const s of l) for (const t of l) {
        if (s === t || ord[s.k] === ord[t.k]) continue;
        const izq = ord[t.k] < ord[s.k];
        for (const v of izq ? s.L : s.R) {
          if ((izq ? t.R : t.L).some((w) => Math.abs(w - v) < 8)) c += 20;
          if (v > t.lo + 1 && v < t.hi - 1) c++;
        }
      }
      return c;
    };
    let q = cruces();
    for (let r = 0; r < 8 && q; r++) {
      const era = q;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < ord.length; j++) {
        [ord[i], ord[j]] = [ord[j], ord[i]];
        const c = cruces();
        if (c < q) q = c; else [ord[i], ord[j]] = [ord[j], ord[i]];
      }
      if (q === era) break;
    }
    l.forEach((s) => (s.x = x[g] + ancho[g] + (hueco[g] * ((ord[s.k] ?? 0) + 1)) / (n + 1)));
  });

  // 7. Recorrido final de cada línea y punto donde apoyar su cartel.
  const recorrer = (o) => {
    if (o.vecinas) {
      const baja = o.A.y < o.B.y, X = o.A.x + o.A.w * (baja ? 0.84 : 0.5);
      o.p = [[X, baja ? o.A.y + o.A.h : o.A.y], [X, baja ? o.B.y : o.B.y + o.B.h]];
      return;
    }
    const ys = [o.y1, ...o.Y, o.y2], p = [[o.sa === 'r' ? o.A.x + o.A.w : o.A.x, o.y1]];
    o.t.forEach((s, i) => p.push([s.x, ys[i]], [s.x, ys[i + 1]]));
    p.push([o.sb === 'r' ? o.B.x + o.B.w : o.B.x, o.y2]);
    o.p = p.filter((q, i) => !i || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > 0.5);
    const g = o.g[0], X = x[g] + ancho[g] + hueco[g] / 2;
    o.c = null;
    for (let i = 1; i < o.p.length && !o.c; i++) {
      const [a, b] = [o.p[i - 1], o.p[i]];
      if (a[1] === b[1] && (a[0] - X) * (b[0] - X) <= 0) o.c = [X, a[1]];
    }
    o.c ??= [X, (o.p[1][1] + (o.p[2] || o.p[1])[1]) / 2];
  };
  lineas.forEach(recorrer);
  // Si dos tramos horizontales quedan uno encima del otro, correr un poco el punto de contacto de una.
  const encimados = () => {
    const hs = [];
    for (const o of lineas) for (let i = 1; i < o.p.length; i++) {
      const [a, b] = [o.p[i - 1], o.p[i]];
      if (a[1] === b[1]) hs.push({ o, y: a[1], a: Math.min(a[0], b[0]), b: Math.max(a[0], b[0]), k: i === 1 ? 'y1' : i === o.p.length - 1 ? 'y2' : null });
    }
    const r = [];
    hs.forEach((z, i) => { for (const w of hs.slice(i + 1)) if (z.o !== w.o && Math.abs(z.y - w.y) < 3 && Math.min(z.b, w.b) - Math.max(z.a, w.a) > 4) r.push([z, w]); });
    return r;
  };
  let choques = encimados();
  for (let vuelta = 0; vuelta < 40 && choques.length; vuelta++) {
    const [z, w] = choques[0];
    let mejora = null;
    for (const h of [w, z]) if (h.k) for (const d of [6, -6, 11, -11, 17, -17]) {
      const o = h.o, P = h.k === 'y1' ? o.A : o.B, era = o[h.k], v = era + d;
      if (v < P.y + 8 || v > P.y + P.h - 8) continue;
      o[h.k] = v; recorrer(o);
      const n = encimados().length;
      if (n < choques.length && (!mejora || n < mejora.n)) mejora = { o, k: h.k, v, n };
      o[h.k] = era; recorrer(o);
    }
    if (!mejora) break;
    mejora.o[mejora.k] = mejora.v; recorrer(mejora.o);
    choques = encimados();
  }
  for (const o of lineas) o.d = redondear(o.p);
  const puestos = [];
  for (const o of lineas) { o.q = lugar(o.p); puestos.push(o.q); }

  function lugar(p) {
    const tramos = [];
    for (let i = 1; i < p.length; i++) tramos.push([p[i - 1], p[i], Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])]);
    tramos.sort((a, b) => b[2] - a[2]);
    for (const [a, b] of tramos) for (const t of [0.5, 0.36, 0.64, 0.24, 0.76]) {
      const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (puestos.every((o) => Math.abs(o[0] - q[0]) > 56 || Math.abs(o[1] - q[1]) > 28)) return q;
    }
    const [a, b] = tramos[0];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }
  function redondear(p) {
    let d = `M${p[0]}`;
    for (let i = 1; i < p.length - 1; i++) {
      const [a, b, c] = [p[i - 1], p[i], p[i + 1]], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(12, l1 / 2, l2 / 2);
      d += `L${b[0] - ((b[0] - a[0]) / l1) * r},${b[1] - ((b[1] - a[1]) / l1) * r}Q${b} ${b[0] + ((c[0] - b[0]) / l2) * r},${b[1] + ((c[1] - b[1]) / l2) * r}`;
    }
    return d + `L${p.at(-1)}`;
  }

  const xs = lineas.flatMap((o) => o.p.map((p) => p[0])), ysTodas = lineas.flatMap((o) => o.p.map((p) => p[1]));
  const arriba = Math.min(...cajas.map((b) => b.y), ...ysTodas) - 58;
  return {
    pos, cajas, lineas,
    titulos: indices.map((c, i) => ({ t: titulos[c] || '', x: x[i], w: ancho[i] })),
    yTitulos: arriba,
    borde: { x: -20, y: arriba - 10, r: Math.max(...xs, ...cajas.map((b) => b.x + b.w)) + 20, b: Math.max(...cajas.map((b) => b.y + b.h), ...ysTodas) + 30 },
  };
};
