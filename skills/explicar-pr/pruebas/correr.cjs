// Corre una herramienta en otro proceso, con la entrada y las salidas en archivos.
// El sandbox de Codex pierde lo que un Node hijo escribe en las conexiones que arma child_process.
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
module.exports = function correr(archivo, args, { input, env } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'explicar-pr-salida-')), f = (n) => path.join(d, n);
  try {
    fs.writeFileSync(f('in'), input || '');
    const fd = [fs.openSync(f('in'), 'r'), fs.openSync(f('out'), 'w'), fs.openSync(f('err'), 'w')], r = spawnSync(process.execPath, [archivo, ...args], { stdio: fd, env: { ...process.env, ...env } });
    fd.forEach((x) => fs.closeSync(x));
    const stdout = fs.readFileSync(f('out'), 'utf8'), stderr = fs.readFileSync(f('err'), 'utf8');
    return { status: r.status, stdout, stderr, todo: stdout + stderr };
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
};
