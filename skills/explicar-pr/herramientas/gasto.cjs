#!/usr/bin/env node
// Dice cuántos tokens lleva gastados la sesión, leídos del registro local del agente. No estima.
// Uso: node gasto.cjs claude|codex [archivo .jsonl]
const fs = require('fs'), path = require('path'), os = require('os');
const [agente, dado] = process.argv.slice(2);
const salir = (t) => { console.error(t); process.exit(1); };
if (!['claude', 'codex'].includes(agente)) salir('Uso: node gasto.cjs claude|codex [archivo .jsonl]');
const listar = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? listar(path.join(d, x.name)) : x.name.endsWith('.jsonl') ? [path.join(d, x.name)] : [])) : []);
const buscar = () => {
  if (agente === 'claude') {
    const id = process.env.CLAUDE_CODE_SESSION_ID;
    return id && listar(path.join(os.homedir(), '.claude/projects')).find((f) => path.basename(f) === `${id}.jsonl`);
  }
  return listar(path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'sessions')).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
};
const archivo = dado || buscar();
if (!archivo || !fs.existsSync(archivo)) salir('No encuentro el registro de la sesión. Pasalo como segundo argumento.');
const lineas = fs.readFileSync(archivo, 'utf8').split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
let nuevo = 0, cache = 0, escrito = 0, hay = false;
if (agente === 'claude') {
  // Una misma respuesta ocupa varias líneas. Vale la última de cada id.
  const usos = new Map(lineas.filter((o) => o.message?.usage).map((o) => [o.message.id, o.message.usage]));
  for (const u of usos.values()) { hay = true; nuevo += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0); cache += u.cache_read_input_tokens || 0; escrito += u.output_tokens || 0; }
} else {
  const u = lineas.map((o) => o.payload?.info?.total_token_usage).filter(Boolean).pop();
  if (u) { hay = true; cache = u.cached_input_tokens || 0; nuevo = (u.input_tokens || 0) - cache; escrito = u.output_tokens || 0; }
}
if (!hay) salir(`${archivo} no tiene datos de uso.`);
const n = (x) => x.toLocaleString('es-AR');
console.log(`Registro: ${archivo}\nLeído por primera vez: ${n(nuevo)}\nReleído de caché: ${n(cache)}\nEscrito: ${n(escrito)}`);
console.log('Es toda la sesión hasta ahora, con las instrucciones y herramientas fijas. No incluye subagentes.');
