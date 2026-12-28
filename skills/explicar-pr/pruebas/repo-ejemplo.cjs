// Arma en una carpeta temporal el repositorio del ejemplo. Autor y fecha fijos, así los commits dan siempre el mismo número.
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
module.exports = function armar() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prlens-ejemplo-')), ej = path.join(__dirname, '../prlens/ejemplo');
  const env = { ...process.env, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull, GIT_AUTHOR_NAME: 'Ejemplo', GIT_AUTHOR_EMAIL: 'ejemplo@localhost', GIT_COMMITTER_NAME: 'Ejemplo', GIT_COMMITTER_EMAIL: 'ejemplo@localhost', GIT_AUTHOR_DATE: '2026-01-01T12:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T12:00:00Z' };
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q', '-b', 'main');
  const poner = (que, mensaje) => {
    for (const f of fs.readdirSync(dir)) if (f !== '.git') fs.rmSync(path.join(dir, f), { recursive: true });
    fs.cpSync(path.join(ej, que), dir, { recursive: true });
    git('add', '-A'); git('commit', '-qm', mensaje);
    return git('rev-parse', 'HEAD');
  };
  const base = poner('antes', 'Antes'), head = poner('despues', 'Después');
  return { dir, base, head, borrar: () => fs.rmSync(dir, { recursive: true, force: true }) };
};
if (require.main === module) console.log(module.exports());
