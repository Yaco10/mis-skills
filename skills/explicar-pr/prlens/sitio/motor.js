// Motor de PRLens. Dibuja el modelo que arma contrato.js y maneja la navegación.
// No contiene nada propio de un PR. Todo lo específico está en datos.js.
(() => {
  const { ESTADOS, TIPOS, preparar } = window.PRLensContrato;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const texto = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  const partir = (s) => esc(s).replace(/([/_.-])/g, '$1<wbr>').replace(/([a-z])([A-Z])/g, '$1<wbr>$2');

  const { errores, avisos, modelo: M } = preparar(window.PRLENS);
  if (errores.length) {
    $('falla').hidden = false;
    $('falla').innerHTML = `<h2>datos.js tiene errores</h2><ul>${errores.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`;
    $('cuerpo').hidden = true;
    window.PRLENS_APP = { errores };
    return;
  }

  const VISTAS = { antes: 'Antes', cambios: 'Cambios', despues: 'Después' };
  const NIVEL = ['Sistema', 'Archivos', 'Métodos', 'Adentro'];
  const funciones = Object.keys(M.adentro);
  const hay = [0, 1, 2].map((l) => Object.keys(M.N[l]).length > 0).concat(funciones.length > 0);

  const S = { l: hay[0] ? 0 : 1, fn: funciones[0] || null, v: 'cambios', f: M.flujos[0]?.id || null, ar: null, arT: '', paso: -1, sel: null, resto: false, soloCambios: false, sinTipo: new Set() };
  const pila = [];
  let flujoDeArriba = S.f, G = null, cam = { x: 0, y: 0, k: 1 }, reloj = 0;
  const lienzo = $('stage'), mundo = $('world');
  const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;

  // Lectura del modelo según nivel y vista
  const nodos = (l = S.l) => (l === 3 ? M.adentro[S.fn].N : M.N[l]);
  const rels = (l = S.l) => (l === 3 ? M.adentro[S.fn].E : M.E[l]);
  const flujosDe = (l = S.l) => (l === 3 ? M.adentro[S.fn].flujos : M.flujos);
  const visible = (o) => (S.v === 'antes' ? o.A : S.v === 'despues' ? o.D : true);
  const estadoRel = (e) => (e.A && e.D ? 'igual' : e.D ? 'nuevo' : 'eliminado');
  const nombre = (n) => (S.v === 'antes' && n.nAntes ? n.nAntes : n.n);
  const linea = (n) => (S.v === 'antes' || !n.D ? n.la : n.l);
  const bajada = (n, l) => (l >= 2 && !n.ext ? (linea(n) ? 'línea ' + linea(n) + (S.v === 'antes' && n.rutaAntes.split('/').pop() !== n.ruta.split('/').pop() && !n.par ? ' de ' + n.rutaAntes.split('/').pop() : '') : n.sub || '') : n.sub || '');
  const etiqueta = (n) => (n.afectado ? '¿afectado?' : n.par ? (n.e === 'cambio' && n.D ? 'se mudó y cambió' : 'se mudó') : n.e === 'igual' ? '' : ESTADOS[n.e]);
  const enPalabras = (n) => (n.afectado ? 'no cambia, pero puede verse afectado' : n.par ? (n.D ? 'vino de otro archivo' + (n.e === 'cambio' ? ' y cambió' : '') : 'se fue a otro archivo') : n.e === 'igual' ? 'contexto, sin cambios' : ESTADOS[n.e]);

  const momento = () => (S.v === 'antes' ? 'A' : 'D');
  const pasosCrudos = (f) => (S.v === 'cambios' ? f.D || f.A : f[momento()]);
  const cualesPasos = (f) => (S.v === 'antes' || (S.v === 'cambios' && !f.D) ? 'A' : 'D');
  const limpio = (id) => id.replace('@antes', '');
  function subirPasos(f, lista, v, l) {
    const eran = f.A && f.D && !f.igual ? new Set(f.A.map((p) => limpio(p.a) + '>' + limpio(p.b))) : null;
    return lista.map((p, i) => {
      const a = M.subir(p.a, l), b = M.subir(p.b, l);
      return { ...p, i, a, b, e: a === b ? null : M.buscar(rels(l), a, b, v), nuevo: v === 'D' && !!eran && !eran.has(limpio(p.a) + '>' + limpio(p.b)) };
    });
  }

  // Qué cajas y relaciones entran en el dibujo. Siempre junta el antes y el después,
  // para que las posiciones no se muevan al cambiar de vista.
  function alcance() {
    const todas = rels().filter((e) => !S.sinTipo.has(e.tipo)), f = flujosDe().find((x) => x.id === S.f);
    if (f) {
      const ids = new Set(), ed = new Set();
      for (const v of ['A', 'D']) if (f[v]) for (const p of subirPasos(f, f[v], v, S.l)) { ids.add(p.a); ids.add(p.b); if (p.e) ed.add(p.e); }
      const crudos = pasosCrudos(f);
      return { f, ids, ed, st: crudos ? subirPasos(f, crudos, cualesPasos(f), S.l) : [] };
    }
    if (S.ar) {
      const ids = new Set(S.ar), ed = new Set(todas.filter((e) => S.ar.includes(e.a) || S.ar.includes(e.b)));
      ed.forEach((e) => { ids.add(e.a); ids.add(e.b); });
      return { ids, ed };
    }
    let ids = Object.values(nodos());
    if (S.soloCambios) {
      const cambian = new Set(ids.filter((n) => n.e !== 'igual' || n.afectado).map((n) => n.id));
      for (const e of todas) if (estadoRel(e) !== 'igual') { cambian.add(e.a); cambian.add(e.b); }
      ids = ids.filter((n) => cambian.has(n.id));
    }
    ids = new Set(ids.map((n) => n.id));
    return { ids, ed: new Set(todas.filter((e) => ids.has(e.a) && ids.has(e.b))) };
  }

  function dibujar(encuadrar = true) {
    const sc = alcance(), N = nodos();
    const ids = S.resto ? Object.keys(N) : [...sc.ids];
    const orden = Object.keys(N).filter((id) => ids.includes(id));
    G = { ...sc, ...window.PRLensTrazado({ nodos: orden.map((id) => N[id]), relaciones: [...sc.ed], agrupar: S.l === 2, chico: lienzo.clientWidth < 560, titulos: S.l === 3 ? M.adentro[S.fn].cols : M.columnas[S.l] }) };
    for (const o of G.lineas) o.n = sc.st ? sc.st.filter((s) => s.e === o.e).map((s) => s.i + 1) : [];
    const marcas = ['ink', 'blue', 'far', 'nuevo', 'eliminado'].flatMap((c) => ['flecha', 'dato'].map((f) => `<marker id="k-${c}-${f}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="${c === 'blue' ? 13 : 11}" markerHeight="${c === 'blue' ? 13 : 11}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path class="mk ${c}" d="${f === 'dato' ? 'M0 5L5 0L10 5L5 10z' : 'M0 0L10 5L0 10z'}"/></marker>`)).join('');
    const conCartel = !!(sc.st || S.ar || G.lineas.length <= 12);
    mundo.innerHTML =
      G.cajas.filter((b) => b.f).map((b) => { const f = M.N[1][b.f]; return `<div class="box e-${f.e}" data-f="${b.f}" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px"><span>${esc(nombre(f))}</span></div>`; }).join('') +
      `<svg width="1" height="1" aria-hidden="true"><defs>${marcas}</defs><g id="ls"></g></svg>` +
      G.titulos.map((h) => `<div class="col" style="left:${h.x}px;top:${G.yTitulos}px;width:${h.w}px">${esc(h.t)}</div>`).join('') +
      Object.entries(G.pos).map(([id, p]) => {
        const n = N[id], t = etiqueta(n);
        return `<button type="button" class="nd e-${n.par ? 'movido' : n.e}${n.ext ? ' ext' : ''}${n.afectado ? ' afectado' : ''}" data-n="${esc(id)}" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px"><b>${partir(nombre(n))}</b><small>${esc(bajada(n, S.l))}</small>${t ? `<i class="tg">${t}</i>` : ''}</button>`;
      }).join('') +
      G.lineas.map((o) => {
        const tipo = o.e.tipo === 'llama' || o.e.tipo === 'sigue' ? '' : o.e.tipo, nota = S.l === 3 ? o.e.nota : '';
        const cartel = conCartel ? [tipo + (o.e.duda ? ' ?' : ''), nota].filter((x) => x.trim()).join(' ') : '';
        if (!o.n.length && !cartel) return '';
        const num = o.n.length > 3 ? o.n[0] + ' · … · ' + o.n.at(-1) : o.n.join(' · ');
        const pos = `style="left:${o.q[0]}px;top:${o.q[1]}px" data-e="${esc(o.e.id)}"`;
        return o.n.length ? `<button type="button" class="bd" data-s="${o.n[0] - 1}" aria-label="Ir al paso ${o.n[0]}" ${pos}>${num}${cartel ? ` <em>${esc(cartel)}</em>` : ''}</button>` : `<span class="ct" ${pos}>${esc(cartel)}</span>`;
      }).join('') + '<div id="pill" hidden></div>';
    controles();
    pintar(encuadrar);
  }

  function pintar(encuadrar) {
    const st = G.st?.[S.paso], sel = S.sel && G.pos[S.sel] ? S.sel : null, N = nodos();
    const vistos = new Set(), pasados = new Set();
    if (st) for (const s of G.st) if (s.i <= S.paso) { vistos.add(s.a); vistos.add(s.b); pasados.add(s.e); }
    const cerca = new Set([sel]);
    if (sel) for (const o of G.lineas) if (visible(o.e)) { if (o.e.a === sel) cerca.add(o.e.b); if (o.e.b === sel) cerca.add(o.e.a); }
    mundo.className = 'v-' + S.v;

    for (const b of mundo.querySelectorAll('.nd')) {
      const id = b.dataset.n, actual = st && !sel && (st.a === id || st.b === id);
      b.hidden = !visible(N[id]);
      b.classList.toggle('cur', !!actual || sel === id);
      b.classList.toggle('dim', !G.ids.has(id) || (sel ? !cerca.has(id) : !!st && !vistos.has(id)));
    }
    for (const b of mundo.querySelectorAll('.box')) {
      const f = b.dataset.f, m = G.cajas.find((x) => x.f === f).m;
      b.hidden = !visible(M.N[1][f]) || !m.some((x) => visible(N[x]));
      b.classList.toggle('dim', !m.some((x) => G.ids.has(x) && (!sel || cerca.has(x))));
    }
    let abajo = '', arriba = '';
    for (const o of G.lineas) {
      if (!visible(o.e)) continue;
      const est = estadoRel(o.e), base = S.v === 'cambios' && est !== 'igual' ? est : 'ink';
      const c = sel ? (o.e.a === sel || o.e.b === sel ? 'blue' : 'far') : st ? (st.e === o.e ? 'blue' : pasados.has(o.e) ? base : 'far') : base;
      const clase = TIPOS[o.e.tipo].clase, m = `url(#k-${c}-${clase === 'datos' ? 'dato' : 'flecha'})`;
      const alReves = c === 'blue' && !sel && st.a !== o.e.a;
      const p = `<path class="ln ${c} t-${clase}${o.e.duda ? ' duda' : ''}" d="${o.d}" marker-${alReves ? 'start' : 'end'}="${m}"/>`;
      if (c !== 'blue') { abajo += p; continue; }
      arriba += p + (sel || quieto ? '' : `<circle class="dot" r="7"><animateMotion dur="1.5s" repeatCount="indefinite" calcMode="linear" keyTimes="0;1" keyPoints="${alReves ? '1;0' : '0;1'}" path="${o.d}"/></circle>`);
    }
    $('ls').innerHTML = abajo + arriba;
    for (const b of mundo.querySelectorAll('.bd,.ct')) {
      const o = G.lineas.find((x) => x.e.id === b.dataset.e);
      b.classList.toggle('dim', sel ? !(o.e.a === sel || o.e.b === sel) : !!st && !pasados.has(o.e));
      b.hidden = !visible(o.e) || (!!st && !sel && st.e === o.e);
    }
    const pill = $('pill');
    pill.hidden = !st || !!sel;
    if (st && !sel) {
      pill.textContent = `${S.paso + 1}. ${st.k}`;
      const o = G.lineas.find((x) => x.e === st.e), P = G.pos[st.a], q = o ? o.c || o.q : [P.x + P.w / 2, P.y + P.h + 4];
      pill.style.left = q[0] + 'px'; pill.style.top = q[1] + 'px';
    }
    panel();
    encuadre(encuadrar, sel ? [...cerca] : st ? [st.a, st.b] : null);
  }

  // Cámara
  const escala = (b, m = 40) => Math.min((lienzo.clientWidth - m) / (b.r - b.x), (lienzo.clientHeight - m) / (b.b - b.y));
  function encuadre(entero, ids) {
    let b = G.borde, k = Math.min(1.1, escala(b));
    if (ids && k < 0.6) {
      const P = ids.map((i) => G.pos[i]);
      b = { x: Math.min(...P.map((p) => p.x)), y: Math.min(...P.map((p) => p.y)), r: Math.max(...P.map((p) => p.x + p.w)), b: Math.max(...P.map((p) => p.y + p.h)) };
      k = Math.max(k, Math.min(0.8, escala(b, 90)));
    } else if (!ids && !entero) return;
    cam = { k, x: lienzo.clientWidth / 2 - (k * (b.x + b.r)) / 2, y: lienzo.clientHeight / 2 - (k * (b.y + b.b)) / 2 };
    mover();
  }
  const mover = () => { mundo.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.k})`; };
  function acercar(f, cx = lienzo.clientWidth / 2, cy = lienzo.clientHeight / 2) {
    const k = Math.min(2, Math.max(0.15, cam.k * f));
    cam = { k, x: cx - ((cx - cam.x) * k) / cam.k, y: cy - ((cy - cam.y) * k) / cam.k };
    mover();
  }

  // Barra, leyenda y panel lateral
  function controles() {
    document.querySelectorAll('#lv button').forEach((b, i) => { b.ariaPressed = i === S.l; b.hidden = !hay[i]; });
    document.querySelectorAll('#vt button').forEach((b) => (b.ariaPressed = b.dataset.v === S.v));
    $('fnL').hidden = S.l !== 3 || funciones.length < 2;
    $('fn').value = S.fn;
    $('fl').innerHTML = flujosDe().map((f) => `<button type="button" data-f="${esc(f.id)}" aria-pressed="${f.id === S.f}">${esc(f.t)}</button>`).join('') +
      `<button type="button" data-f="" aria-pressed="${!S.f && !S.ar}">Ver todo junto</button>` +
      (S.ar ? `<button type="button" aria-pressed="true" data-x="1">Alrededor de ${esc(S.arT)}</button>` : '');
    $('rest').checked = S.resto; $('restL').hidden = !S.f && !S.ar;
    $('solo').checked = S.soloCambios; $('soloL').hidden = !!(S.f || S.ar);
    $('atras').hidden = !pila.length;
    if (pila.length) $('atras').textContent = '← Volver a ' + NIVEL[pila.at(-1).l];
    $('steps').innerHTML = G.st ? G.st.map((s) => `<li><button type="button" data-s="${s.i}">${s.i + 1}. ${esc(s.k)}${s.nuevo && S.v === 'cambios' ? ' <i class="tg nuevo">nuevo</i>' : ''}</button></li>`).join('') : '';

    const tipos = [...new Set(rels().map((e) => e.tipo))], N = Object.values(nodos()), filtra = !S.f && !S.ar && tipos.length > 1;
    const estados = Object.keys(ESTADOS).filter((e) => N.some((n) => (n.par ? 'movido' : n.e) === e));
    $('key').innerHTML = estados.map((e) => `<span><i class="e-${e}"></i>${e === 'igual' ? 'Contexto, sin cambios' : ESTADOS[e][0].toUpperCase() + ESTADOS[e].slice(1)}</span>`).join('') +
      (N.some((n) => n.afectado) ? '<span><i class="e-igual afectado"></i>No cambia, pero puede verse afectado</span>' : '') +
      tipos.map((t) => { const x = `<svg width="34" height="10" aria-hidden="true"><path class="ln ink t-${TIPOS[t].clase}" d="M1 5H33"/></svg>${TIPOS[t].leyenda}`; return filtra ? `<label><input type="checkbox" data-t="${t}" ${S.sinTipo.has(t) ? '' : 'checked'}>${x}</label>` : `<span>${x}</span>`; }).join('') +
      (rels().some((e) => e.duda) ? '<span>El signo ? marca una relación inferida</span>' : '');
  }
  const enlace = (l, id, extra = '') => `<button type="button" class="lk" data-go="${esc(id)}" data-l="${l}">${esc(nombre((l === 3 ? nodos(3) : M.N[l])[id]))}</button>${extra}`;
  const lista = (v) => (Array.isArray(v) ? `<ul>${v.map((x) => `<li>${texto(x)}</li>`).join('')}</ul>` : `<p>${texto(v)}</p>`);
  function codigo(ruta, l, sha, que) {
    if (!ruta) return '';
    const t = ruta + (l ? ':' + l : ''), c = `<code>${partir(t)}</code>`;
    return `<p class="ref">${que} ${M.pr.repo ? `<a href="${esc(`${M.pr.repo}/blob/${sha}/${encodeURI(ruta)}${l ? '#L' + l : ''}`)}" target="_blank" rel="noopener">${c}</a>` : c}</p>`;
  }

  function panel() {
    $('soltar').hidden = !S.sel && S.paso < 0 && !S.ar;
    const n = S.sel && nodos()[S.sel];
    $('nodo').hidden = !n; $('flujo').hidden = !!n;
    if (n) return panelDeCaja(n);
    const f = G.f, st = G.st?.[S.paso];
    $('ft').textContent = f ? f.t : S.ar ? 'Alrededor de ' + S.arT : 'Todo junto';
    $('fd').innerHTML = f ? texto(f.d) : S.ar ? 'Lo elegido y todo lo que se conecta con eso. Tocá una caja para seguir.' : 'Todas las relaciones de este nivel. Es la estructura, no un orden de ejecución. Tocá una caja para ver solo las suyas, o elegí un flujo.';
    $('ctl').hidden = !G.st?.length; $('now').hidden = !f;
    if (!f) return;
    if (!G.st.length) {
      $('cnt').textContent = VISTAS[S.v]; $('who').innerHTML = '';
      $('txt').textContent = S.v === 'antes' ? f.sinA : 'Este flujo deja de existir con el PR. Miralo en Antes.';
      return;
    }
    $('cnt').textContent = st ? `Paso ${S.paso + 1} de ${G.st.length}. ${st.k}` : `${G.st.length} pasos${S.v === 'cambios' ? (f.D ? '' : ', como eran antes') : ', ' + VISTAS[S.v].toLowerCase() + ' del PR'}`;
    $('txt').innerHTML = st ? texto(st.x) : 'Tocá Siguiente para recorrerlo, o un número del mapa.' + (S.v === 'cambios' && f.igual ? ' El recorrido es el mismo que antes.' : '');
    const notas = !st ? (f.traza ? 'Orden observado al ejecutar.' : 'Orden leído en el código, no medido al ejecutar.')
      : [S.l < 3 ? (st.a === st.b ? `Pasa adentro de ${enlace(S.l, st.a)}` : `${enlace(S.l, st.a)} ${st.r ? 'le responde a' : '→'} ${enlace(S.l, st.b)}`) : '', st.par ? 'Corre en paralelo: el orden con los pasos vecinos no está garantizado.' : '', st.e?.nota ? texto(st.e.nota) : '', st.e?.tipo === 'recibe' && !st.r ? 'La recibe como parámetro, no la importa.' : '', st.e?.duda ? 'Relación inferida.' : ''].filter(Boolean).join('. ').replace(/\.\. /g, '. ');
    $('who').innerHTML = notas;
    $('prev').disabled = S.paso < 0; $('next').disabled = S.paso >= G.st.length - 1;
    document.querySelectorAll('#steps button').forEach((b, i) => {
      if (i !== S.paso) return b.removeAttribute('aria-current');
      b.setAttribute('aria-current', 'step');
      const l = $('steps'); l.scrollTop = b.offsetTop - l.offsetTop - l.clientHeight / 2 + 20;
    });
  }

  function panelDeCaja(n) {
    const l = S.l, e = rels().filter(visible), entran = e.filter((r) => r.b === n.id), salen = e.filter((r) => r.a === n.id);
    const fl = flujosDe().filter((f) => pasosCrudos(f) && subirPasos(f, pasosCrudos(f), cualesPasos(f), l).some((s) => s.a === n.id || s.b === n.id));
    const rel = (r, otro) => `<li>${enlace(l, r[otro])} <span class="mut">${[r.tipo === 'sigue' ? '' : r.tipo, S.v === 'cambios' && estadoRel(r) !== 'igual' ? ESTADOS[estadoRel(r)] : '', r.duda ? 'inferida' : '', texto(r.nota)].filter(Boolean).join(', ')}</span></li>`;
    const par = n.par && M.N[2][n.par], cambia = n.e === 'cambio' || n.e === 'movido';
    const resp = cambia
      ? (S.v !== 'despues' ? `<h4>Antes</h4>${lista(n.antes)}` : '') + (S.v !== 'antes' ? `<h4>Después</h4>${lista(n.despues)}` : '') + (S.v === 'cambios' && n.cambio ? `<h4>Qué cambia</h4>${lista(n.cambio)}` : '')
      : lista(n.que || n.despues || n.antes) + (n.que && n.antes && n.e === 'eliminado' ? `<h4>Antes</h4>${lista(n.antes)}` : '') + (n.cambio ? `<h4>Qué pasa con eso</h4>${lista(n.cambio)}` : '');
    const mas = [['Qué se mantiene', n.estable], ['Contrato', n.contrato], ['Efectos', n.efectos], ['Por qué', n.porque], ['Conceptos', n.conceptos], ['Riesgos', n.riesgos]].filter(([, v]) => v && v.length);
    const adentro = l === 2 && (M.adentro[n.id] || M.adentro[n.par]);
    $('nodo').innerHTML = `<button type="button" id="back">Volver ${G.f ? 'al flujo' : 'al mapa'}</button><h3>${partir(nombre(n))}</h3>` +
      `<p><span class="tag e-${n.par ? 'movido' : n.e}">${enPalabras(n)}</span></p>` +
      (n.afectado ? `<h4>Por qué puede verse afectado</h4>${lista(n.afectado)}` : '') + resp +
      (par ? `<p>${n.D ? 'Vino de' : 'Ahora está en'} ${enlace(2, par.id, ` <span class="mut">en ${esc(M.N[1][par.up].n)}</span>`)}</p>` : '') +
      (l < 2 && !n.ext && Object.values(M.N[l + 1]).some((k) => k.up === n.id) ? `<button type="button" class="go" id="in">Acercar: ver ${l ? 'sus métodos' : 'sus archivos'}</button>` : adentro ? '<button type="button" class="go" id="in">Acercar: ver los pasos adentro</button>' : '') +
      mas.map(([k, v]) => `<details><summary>${k}</summary>${lista(v)}</details>`).join('') +
      (entran.length ? `<h4>${l === 3 ? 'Viene de' : 'Lo usa'}</h4><ul class="lks">${entran.map((r) => rel(r, 'a')).join('')}</ul>` : '') +
      (salen.length ? `<h4>${l === 3 ? 'Sigue en' : 'Usa a'}</h4><ul class="lks">${salen.map((r) => rel(r, 'b')).join('')}</ul>` : '') +
      (fl.length ? `<h4>Aparece en</h4><ul class="lks">${fl.map((f) => `<li><button type="button" class="lk" data-f="${esc(f.id)}">${esc(f.t)}</button></li>`).join('')}</ul>` : '') +
      (l > 0 && !n.ext ? '<h4>Código</h4>' + (n.D && S.v !== 'antes' ? codigo(n.ruta, n.l, M.pr.head, 'Después') : '') + (n.A && S.v !== 'despues' ? codigo(n.rutaAntes || n.ruta, n.la, M.pr.base, 'Antes') : '') : '');
  }

  // Acciones
  const parar = () => { clearInterval(reloj); reloj = 0; $('play').textContent = 'Reproducir'; };
  const recordar = () => { const { l, fn, v, f, ar, arT, paso, sel } = S; pila.push({ l, fn, v, f, ar, arT, paso, sel }); if (pila.length > 30) pila.shift(); };
  function atras() { const p = pila.pop(); if (!p) return; parar(); Object.assign(S, p); if (S.l < 3) flujoDeArriba = S.f || flujoDeArriba; dibujar(); }
  function irPaso(i) { S.sel = null; S.paso = i; pintar(i < 0); }
  function siguiente() { if (S.paso < G.st.length - 1) irPaso(S.paso + 1); if (S.paso >= G.st.length - 1) parar(); }
  function flujo(id) { parar(); Object.assign(S, { f: id || null, ar: null, paso: -1, sel: null }); if (S.l < 3) flujoDeArriba = S.f; dibujar(); }
  function vista(v) {
    if (v === S.v) return;
    parar();
    const p = G.st?.[S.paso];
    S.v = v;
    if (S.sel && !visible(nodos()[S.sel])) { const o = nodos()[S.sel].par; S.sel = o && visible(nodos()[o]) ? o : null; }
    if (p) { const f = flujosDe().find((x) => x.id === S.f), st = pasosCrudos(f) ? subirPasos(f, pasosCrudos(f), cualesPasos(f), S.l) : []; S.paso = st.findIndex((s) => limpio(s.a) === limpio(p.a) && limpio(s.b) === limpio(p.b) && s.k === p.k); }
    const era = cam; dibujar(false); if (S.paso < 0 && !S.sel) { cam = era; mover(); }
  }
  function nivel(l, fn) {
    parar();
    if ((l === S.l && (!fn || fn === S.fn)) || !hay[l]) return;
    recordar();
    const era = S.l, conPaso = era < 3 && l < 3 && S.f;
    S.sel = null; S.ar = null;
    if (fn) S.fn = fn;
    if (l === 3) { S.f = M.adentro[S.fn].flujos[0].id; S.paso = -1; } else if (!conPaso) { S.f = flujoDeArriba; S.paso = -1; }
    S.l = l; dibujar();
  }
  function alrededor(l, ids, t) { parar(); recordar(); Object.assign(S, { l, f: null, ar: ids, arT: t, paso: -1, sel: null, resto: false }); dibujar(); }
  function irCaja(l, id) {
    const n = (l === 3 ? nodos(3) : M.N[l])[id];
    if (!visible(n)) S.v = 'cambios';
    if (S.l === l && G.pos[id] && G.ids.has(id)) { S.sel = id; parar(); dibujar(false); } else { alrededor(l, [id], nombre(n)); S.sel = id; pintar(true); }
  }
  function soltar() { parar(); if (S.ar) return flujo(''); if (!S.sel && S.paso < 0) return; S.sel = null; S.paso = -1; pintar(true); }
  function entrar() {
    const n = nodos()[S.sel];
    if (S.l === 2) return nivel(3, M.adentro[n.id] ? n.id : n.par);
    if (S.l === 0 && S.f) return nivel(1);
    alrededor(S.l + 1, Object.values(M.N[S.l + 1]).filter((k) => k.up === n.id).map((k) => k.id), nombre(n));
  }

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) { if (ev.target.closest('#stage') && !movio) soltar(); return; }
    const d = b.dataset;
    if (d.lv) nivel(+d.lv);
    else if (d.v) vista(d.v);
    else if (d.x || b.id === 'soltar') soltar();
    else if (d.f !== undefined) flujo(b.closest('#fl') && d.f === S.f ? '' : d.f);
    else if (d.s) { parar(); irPaso(+d.s); }
    else if (d.go) { irCaja(+d.l, d.go); if (b.closest('table')) $('mapa').scrollIntoView(); }
    else if (d.n) { if (movio) return; parar(); S.sel = S.sel === d.n ? null : d.n; pintar(); }
    else if (b.id === 'back') { S.sel = null; pintar(S.paso < 0); }
    else if (b.id === 'in') entrar();
    else if (b.id === 'atras') atras();
    else if (b.id === 'prev') { parar(); irPaso(S.paso - 1); }
    else if (b.id === 'next') { parar(); siguiente(); }
    else if (b.id === 'play') {
      if (reloj) return parar();
      if (S.paso >= G.st.length - 1) S.paso = -1;
      b.textContent = 'Pausar'; siguiente();
      if (S.paso < G.st.length - 1) reloj = setInterval(siguiente, 3200);
    } else if (b.id === 'zi') acercar(1.25);
    else if (b.id === 'zo') acercar(0.8);
    else if (b.id === 'za') encuadre(true);
  });
  $('rest').onchange = (e) => { S.resto = e.target.checked; dibujar(); };
  $('solo').onchange = (e) => { S.soloCambios = e.target.checked; S.sel = null; dibujar(); };
  $('fn').onchange = (e) => nivel(3, e.target.value);
  $('key').onchange = (e) => { const t = e.target.dataset.t; if (e.target.checked) S.sinTipo.delete(t); else S.sinTipo.add(t); dibujar(); };
  $('buscar').onchange = (e) => {
    const v = e.target.value.trim().toLowerCase();
    if (!v) return;
    for (const l of [2, 1]) {
      const t = Object.values(M.N[l]), n = t.find((x) => x.n.toLowerCase() === v) || t.find((x) => x.n.toLowerCase().includes(v) || x.nAntes?.toLowerCase().includes(v));
      if (n) { irCaja(l, n.id); e.target.value = ''; $('nohay').textContent = ''; return; }
    }
    $('nohay').textContent = 'No hay ningún método ni archivo con ese nombre en el mapa.';
  };
  lienzo.addEventListener('keydown', (e) => {
    if (!G.st?.length) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); parar(); siguiente(); }
    if (e.key === 'ArrowLeft' && S.paso >= 0) { e.preventDefault(); parar(); irPaso(S.paso - 1); }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && e.target.tagName !== 'INPUT') soltar(); });

  // Arrastrar y acercar
  let movio = false, separacion = 0;
  const dedos = new Map();
  lienzo.addEventListener('pointerdown', (e) => { if (e.target.closest('.zz,#soltar')) return; dedos.set(e.pointerId, [e.clientX, e.clientY]); movio = false; separacion = 0; });
  addEventListener('pointermove', (e) => {
    const o = dedos.get(e.pointerId);
    if (!o) return;
    const dx = e.clientX - o[0], dy = e.clientY - o[1];
    if (!movio && Math.hypot(dx, dy) < 5) return;
    movio = true; lienzo.classList.add('drag'); dedos.set(e.pointerId, [e.clientX, e.clientY]);
    if (dedos.size === 2) {
      const [p, q] = [...dedos.values()], l = Math.hypot(p[0] - q[0], p[1] - q[1]), r = lienzo.getBoundingClientRect();
      if (separacion) acercar(l / separacion, (p[0] + q[0]) / 2 - r.left, (p[1] + q[1]) / 2 - r.top);
      separacion = l;
    } else { cam.x += dx; cam.y += dy; mover(); }
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { dedos.delete(e.pointerId); separacion = 0; if (!dedos.size) lienzo.classList.remove('drag'); });
  lienzo.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = lienzo.getBoundingClientRect(); acercar(Math.exp(-e.deltaY * 0.004), e.clientX - r.left, e.clientY - r.top); }, { passive: false });

  // Partes fijas de la página
  document.title = M.pr.titulo;
  $('titulo').textContent = M.pr.titulo;
  $('resumen').innerHTML = texto(M.pr.resumen || '');
  $('commits').innerHTML = `Compara el commit base <code>${esc(M.pr.base.slice(0, 7))}</code> con <code>${esc(M.pr.head.slice(0, 7))}</code>.`;
  $('fn').innerHTML = funciones.map((k) => `<option value="${esc(k)}">${esc(M.adentro[k].t)}</option>`).join('');
  $('lista').innerHTML = [...Object.values(M.N[2]), ...Object.values(M.N[1])].filter((n) => !n.ext && n.D).map((n) => `<option value="${esc(n.n)}">`).join('');
  const seccion = (id, si, donde, html) => { $(id).hidden = !si; document.querySelector(`nav [href="#${id}"]`).hidden = !si; if (si) $(donde).innerHTML = html(); };
  const metodos = Object.values(M.N[2]).filter((n) => !n.ext && !(n.par && n.A) && (n.e !== 'igual' || n.afectado));
  const usos = (id, k, o) => M.E[2].filter((e) => e[k] === id && (e.D || !M.N[2][id].D)).map((e) => esc(M.N[2][e[o]].n)).join(', ') || '<span class="mut">Nada en el mapa</span>';
  seccion('idea', M.idea.length, 'ideaT', () => M.idea.map((p) => `<p>${texto(p)}</p>`).join(''));
  seccion('tablas', M.tablas.length, 'tablasT', () => M.tablas.map((t) => `<tr><td data-l="Tabla"><code>${partir(t.tabla)}</code><br><span class="tag e-${t.e}">${ESTADOS[t.e]}</span></td><td data-l="Antes">${texto(t.antes || 'No existía')}</td><td data-l="Después">${texto(t.despues || 'Se elimina')}</td><td data-l="Para qué">${texto(t.para || '')}</td></tr>`).join(''));
  seccion('indice', metodos.length, 'tb', () => metodos.map((n) => `<tr><td data-l="Símbolo">${enlace(2, n.id)}<br><span class="tag e-${n.e}">${enPalabras(n)}</span><br><code class="mut">${esc((n.D ? n.ruta : n.rutaAntes).split('/').pop() + ':' + (n.D ? n.l : n.la))}</code></td><td data-l="Antes">${texto([].concat(n.antes || (n.A ? n.que || '' : 'No existía')).join(' '))}</td><td data-l="Después">${texto([].concat(n.D ? n.despues || n.que || '' : 'Se elimina').join(' '))}</td><td data-l="Lo usa">${usos(n.id, 'b', 'a')}</td><td data-l="Usa a">${usos(n.id, 'a', 'b')}</td></tr>`).join(''));
  seccion('riesgos', M.riesgos.length, 'riesgosT', () => M.riesgos.map((r) => `<li>${texto(r)}</li>`).join(''));
  seccion('lectura', M.lectura.length, 'lecturaT', () => M.lectura.map((r) => `<li>${texto(r)}</li>`).join(''));

  let anchoAnterior = 0;
  new ResizeObserver(() => { const w = lienzo.clientWidth; if (w !== anchoAnterior) { anchoAnterior = w; dibujar(); } }).observe(lienzo);
  // Puerta para comprobar.cjs
  window.PRLENS_APP = { errores, avisos, M, S, nivel, flujo, vista, irPaso, irCaja, atras, dibujo: () => G, camara: () => cam };
})();
