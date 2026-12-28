// Relaciones estáticas entre símbolos de un commit, con el verificador de tipos de TypeScript del proyecto.
// Lee los archivos desde git, sin checkout. No ejecuta nada: una llamada encontrada acá puede no ocurrir nunca.
const fs = require('fs'), path = require('path'), R = require('./repo.cjs');
const V = '/@/';

function programa(ts, repo, sha, raices, imp, rs) {
  const cierre = new Set(raices);
  for (const x of cierre) for (const y of imp.get(x) || []) if (R.CODIGO.test(y)) cierre.add(y);
  const textos = R.contenidos(repo, sha, cierre), lib = path.dirname(ts.getDefaultLibFilePath({}));
  const leer = (n) => (n.startsWith(V) ? textos.get(n.slice(V.length)) : fs.existsSync(n) ? fs.readFileSync(n, 'utf8') : null);
  const host = {
    getSourceFile: (n, o) => { const t = leer(n); return t == null ? undefined : (n.startsWith(V) ? ts.createSourceFile(n, t, o, true) : (programa.libs[n] ||= ts.createSourceFile(n, t, o, true))); },
    getDefaultLibFileName: () => path.join(lib, 'lib.esnext.d.ts'), getDefaultLibLocation: () => lib,
    getCurrentDirectory: () => V.slice(0, -1), getCanonicalFileName: (x) => x, useCaseSensitiveFileNames: () => true, getNewLine: () => '\n',
    writeFile() {}, readFile: leer, fileExists: (n) => leer(n) != null,
    resolveModuleNameLiterals: (l, desde) => l.map((x) => { const r = desde.startsWith(V) ? rs.resolver(desde.slice(V.length), x.text) : null; return { resolvedModule: r && R.CODIGO.test(r) ? { resolvedFileName: V + r, extension: path.extname(r) } : undefined }; }),
  };
  const S = ts.ScriptTarget, p = ts.createProgram([...raices].map((x) => V + x), { target: S.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.Preserve, allowJs: true, noEmit: true, strict: true, types: [], allowImportingTsExtensions: true, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'] }, host);
  return { p, ch: p.getTypeChecker(), textos };
}
programa.libs = {};

// Devuelve { relaciones, dudas, paquetes }. Cada extremo es { ruta, clave }.
function relaciones({ ts, repo, sha, raices, imp, rs }) {
  const K = ts.SyntaxKind, { p, ch, textos } = programa(ts, repo, sha, raices, imp, rs);
  const memoria = new Map(), rel = new Map(), dudas = [], paquetes = new Map();
  const simbolos = (ruta) => { if (!memoria.has(ruta)) memoria.set(ruta, R.simbolos(ruta, textos.get(ruta) ?? R.contenido(repo, sha, ruta), ts)); return memoria.get(ruta); };
  const rutaDe = (n) => { const f = n.getSourceFile().fileName; return f.startsWith(V) ? f.slice(V.length) : null; };
  const contenedor = (ruta, pos) => simbolos(ruta).filter((s) => s.a <= pos && pos < s.b).sort((x, y) => x.b - x.a - (y.b - y.a))[0];
  const linea = (n) => n.getSourceFile().getLineAndCharacterOfPosition(n.getStart()).line + 1;
  const pelar = (n) => { while (n && [K.ParenthesizedExpression, K.NonNullExpression, K.AsExpression, K.SatisfiesExpression, K.AwaitExpression].includes(n.kind)) n = n.expression; return n; };
  const esFuncion = (n) => n && (n.kind === K.ArrowFunction || n.kind === K.FunctionExpression);
  const simbolo = (n) => { let s = ch.getSymbolAtLocation(n); if (s && s.flags & ts.SymbolFlags.Alias) s = ch.getAliasedSymbol(s); return s; };
  const declaracion = (s) => s?.valueDeclaration || s?.declarations?.[0];
  const deParametro = (d) => { while (d && [K.BindingElement, K.ObjectBindingPattern, K.ArrayBindingPattern].includes(d.kind)) d = d.parent; return d?.kind === K.Parameter ? d : null; };

  // De dónde sale un valor que el verificador no pudo seguir: un paquete, el entorno o un parámetro.
  const origen = (n, i = 0) => {
    n = pelar(n);
    if (n?.kind === K.ArrayLiteralExpression) n = pelar(n.elements[0]);
    while (n && [K.PropertyAccessExpression, K.ElementAccessExpression, K.CallExpression, K.NewExpression].includes(n.kind)) n = pelar(n.expression);
    if (!n || n.kind !== K.Identifier || i > 8) return n?.kind === K.ThisKeyword ? 'this' : 'otro';
    const d = ch.getSymbolAtLocation(n)?.declarations?.[0];
    if (!d) return 'entorno';
    if ([K.ImportSpecifier, K.ImportClause, K.NamespaceImport].includes(d.kind)) return 'paquete';
    if (!rutaDe(d)) return 'biblioteca';
    let v = d;
    while ([K.BindingElement, K.ObjectBindingPattern, K.ArrayBindingPattern].includes(v.kind)) v = v.parent;
    // Un tipo escrito que da «any» viene de algo que no se pudo abrir: un paquete.
    if (v.kind === K.Parameter) return v.type && v.type.kind !== K.AnyKeyword && ch.getTypeAtLocation(v).flags & ts.TypeFlags.Any ? 'paquete' : 'parametro';
    return v.kind === K.VariableDeclaration && v.initializer ? origen(v.initializer, i + 1) : 'otro';
  };

  // A qué apunta una expresión. { ruta, clave } si es un símbolo del proyecto, { duda } si no se puede saber, null si es ajeno.
  function destino(n, i = 0) {
    n = pelar(n);
    if (!n || i > 6 || n.kind === K.SuperKeyword || n.kind === K.ImportKeyword || esFuncion(n)) return null;
    if (n.kind === K.CallExpression) return null; // f()(): la llamada de adentro se cuenta sola
    let nodo = n;
    if (n.kind === K.PropertyAccessExpression) nodo = n.name;
    if (n.kind === K.ElementAccessExpression) { nodo = n.argumentExpression; if (!ts.isStringLiteralLike(nodo)) return origen(n) === 'paquete' ? null : { duda: 'se elige al ejecutar' }; }
    return deSimbolo(simbolo(nodo), n, i);
  }
  function deSimbolo(s, n, i) {
    const d = declaracion(s);
    if (!d) { const o = origen(n); return o === 'paquete' || o === 'biblioteca' || o === 'entorno' ? { ajeno: o } : { duda: o === 'parametro' ? 'método de un valor sin tipo conocido, recibido como parámetro' : 'valor sin tipo conocido' }; }
    const ruta = rutaDe(d);
    if (!ruta) return null;
    if ([K.ImportSpecifier, K.ImportClause, K.NamespaceImport].includes(d.kind)) return { ajeno: 'paquete' };
    if (d.kind === K.ShorthandPropertyAssignment) return deSimbolo(((x) => (x && x.flags & ts.SymbolFlags.Alias ? ch.getAliasedSymbol(x) : x))(ch.getShorthandAssignmentValueSymbol(d)), n, i + 1);
    if (d.kind === K.PropertyAssignment && !esFuncion(d.initializer)) return destino(d.initializer, i + 1) || { duda: 'propiedad de un objeto' };
    if (d.kind === K.MethodSignature || d.kind === K.PropertySignature) {
      let x = d.parent;
      while (x && x.kind !== K.InterfaceDeclaration && x.kind !== K.TypeAliasDeclaration) x = x.parent;
      const dueno = x && contenedor(ruta, x.getStart());
      return { contrato: dueno ? { ruta, clave: dueno.clave, nombre: dueno.nombre } : null, miembro: d.name.getText(), duda: dueno ? `depende de quién cumpla ${dueno.nombre}` : 'función recibida como parámetro' };
    }
    if (d.kind === K.BindingElement) {
      if (d.parent.kind === K.ObjectBindingPattern) {
        const t = ch.getTypeAtLocation(d.parent), k = (d.propertyName || d.name).getText(), q = t && ch.getPropertyOfType(t, k);
        if (q && declaracion(q) && declaracion(q) !== d) return deSimbolo(q, n, i + 1);
      }
      const o = origen(n);
      return deParametro(d) ? { duda: 'función recibida como parámetro' } : o === 'paquete' || o === 'biblioteca' ? { ajeno: o } : { duda: 'función devuelta por otra llamada' };
    }
    if (d.kind === K.Parameter) return { duda: 'función recibida como parámetro' };
    if (d.kind === K.VariableDeclaration && d.initializer) {
      const v = pelar(d.initializer), propio = contenedor(ruta, d.getStart());
      // const f = otra: es la misma función con otro nombre.
      if ((v.kind === K.Identifier || v.kind === K.PropertyAccessExpression) && propio?.a !== d.getStart()) return destino(v, i + 1);
      if (!propio || propio.a !== d.getStart()) return ['paquete', 'biblioteca'].includes(origen(v)) ? { ajeno: 'paquete' } : { duda: 'función guardada en una variable' };
    }
    const c = contenedor(ruta, d.getStart());
    // Una función escrita dentro de un objeto se atribuye al símbolo que contiene al objeto.
    if (c && (c.a === d.getStart() || d.parent?.kind === K.ObjectLiteralExpression)) return { ruta, clave: c.clave };
    return { duda: d.kind === K.VariableDeclaration ? 'función guardada en una variable' : 'definida fuera de un símbolo con nombre' };
  }

  const anotar = (de, a, tipo, certeza, n, nota) => {
    if (de.ruta === a.ruta && de.clave === a.clave) return;
    const k = `${de.ruta}#${de.clave}>${a.ruta}#${a.clave}`, l = linea(n), x = rel.get(k);
    if (!x) rel.set(k, { de, a, tipo, certeza, lineas: [l], ...(nota ? { nota } : {}) });
    else {
      if (!x.lineas.includes(l)) x.lineas.push(l);
      // De un contrato se pueden usar varios miembros.
      if (certeza === 'contrato' && x.certeza === 'contrato' && nota && !x.nota?.split(', ').includes(nota)) x.nota = x.nota ? `${x.nota}, ${nota}` : nota;
      // Si la misma función se llama y además se pasa como dato, manda la llamada.
      if (x.tipo !== tipo && tipo === 'llama') Object.assign(x, { tipo, certeza });
    }
  };
  const usar = (expr, n, de, tipo, nota) => {
    const r = destino(expr);
    if (!r) return;
    if (r.ajeno) return void (r.ajeno === 'paquete' && paquetes.set(de.ruta, (paquetes.get(de.ruta) || 0) + 1));
    if (r.contrato) anotar(de, { ruta: r.contrato.ruta, clave: r.contrato.clave }, tipo, 'contrato', n, `.${r.miembro}`);
    if (r.duda) { if (tipo === 'llama') dudas.push({ de, texto: R.plano(expr.getText()).slice(0, 60), motivo: r.duda, linea: linea(n), ...(r.contrato ? { contrato: { ...r.contrato, miembro: r.miembro } } : {}) }); return; }
    anotar(de, { ruta: r.ruta, clave: r.clave }, tipo, 'resuelta', n, nota);
  };
  const esLlamable = (n) => { n = pelar(n); if (!n || ![K.Identifier, K.PropertyAccessExpression].includes(n.kind)) return false; const r = destino(n); if (!r?.ruta) return false; const s = simbolos(r.ruta).find((x) => x.clave === r.clave); return !!s && ['función', 'hook', 'método', 'componente'].includes(s.tipo); };

  for (const ruta of raices) {
    const sf = p.getSourceFile(V + ruta);
    // Una línea de miles de caracteres es código generado o minificado: no se lee como fuente.
    if (!sf || /.{3000}/.test(sf.text)) continue;
    (function ver(n) {
      const s = contenedor(ruta, n.getStart()), de = { ruta, clave: s ? s.clave : '' };
      if (n.kind === K.CallExpression || n.kind === K.NewExpression) {
        const c = pelar(n.expression), corto = c.kind === K.PropertyAccessExpression ? c.name.text : '';
        // Una función de la base llamada por su nombre escrito.
        if (corto === 'rpc' && n.arguments[0]) {
          if (ts.isStringLiteralLike(n.arguments[0])) anotar(de, { ruta: '', clave: 'función ' + n.arguments[0].text }, 'red', 'literal', n);
          else dudas.push({ de, texto: R.plano(n.getText()).slice(0, 60), motivo: 'el nombre de la función de la base se calcula al ejecutar', linea: linea(n) });
        } else usar(c, n, de, 'llama');
        for (const a of n.arguments || []) if (esLlamable(a)) {
          const quien = destino(c);
          if (quien?.ruta) { const f = destino(a); anotar({ ruta: quien.ruta, clave: quien.clave }, f, 'recibe', 'resuelta', n, `se la pasa ${s?.nombre || path.basename(ruta)}`); }
          else usar(a, n, de, 'llama', `la pasa a ${R.plano(c.getText()).slice(0, 30)}`);
        }
      } else if (n.kind === K.JsxOpeningElement || n.kind === K.JsxSelfClosingElement) {
        const interno = /^[a-z]/.test(n.tagName.getText());
        if (!interno) usar(n.tagName, n, de, 'llama', 'lo muestra');
        for (const a of n.attributes.properties) if (a.kind === K.JsxAttribute && a.initializer?.kind === K.JsxExpression && esLlamable(a.initializer.expression)) {
          const f = destino(a.initializer.expression), quien = interno ? null : destino(n.tagName);
          if (quien?.ruta) anotar({ ruta: quien.ruta, clave: quien.clave }, f, 'recibe', 'resuelta', a, a.name.getText());
          else anotar(de, f, 'evento', 'resuelta', a, a.name.getText());
        }
      } else if (n.kind === K.HeritageClause && n.token === K.ImplementsKeyword) for (const t of n.types) { const r = destino(t.expression); if (r?.ruta) anotar(de, r, 'implementa', 'resuelta', t); }
      ts.forEachChild(n, ver);
    })(sf);
  }
  // En una cadena a().b().c() alcanza con el primer eslabón que no se pudo seguir.
  const unicas = new Map();
  for (const d of dudas.sort((x, y) => x.texto.length - y.texto.length)) { const k = `${d.de.ruta}#${d.de.clave}:${d.motivo}:${d.texto.split(/[.?(<]/)[0]}`; if (!unicas.has(k)) unicas.set(k, d); }
  return { relaciones: [...rel.values()], dudas: [...unicas.values()].sort((x, y) => x.linea - y.linea), paquetes: [...paquetes.values()].reduce((a, b) => a + b, 0), simbolos };
}

module.exports = { relaciones };
