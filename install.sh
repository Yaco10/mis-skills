#!/usr/bin/env bash
set -euo pipefail

SKILL_NAME="adaptive-sdd"
REPO="${SDD_REPO:-Yaco10/mis-skills}"
BRANCH="${SDD_BRANCH:-main}"

UNINSTALL=false
DRY_RUN=false
SKIP_GLOBAL_RULES=false
LINK_REPO=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --uninstall) UNINSTALL=true; shift ;;
    --dry-run) DRY_RUN=true; shift ;;
    --skip-global-rules) SKIP_GLOBAL_RULES=true; shift ;;
    --link-repo) LINK_REPO=true; shift ;;
    --repo) REPO="$2"; shift 2 ;;
    --branch) BRANCH="$2"; shift 2 ;;
    -h|--help)
      cat <<'EOF'
Uso: ./install.sh [opciones]

Opciones:
  --uninstall          Desinstala la skill y enlaces limpiamente
  --dry-run            Muestra acciones sin modificar archivos
  --skip-global-rules  Instala solo la skill sin enlazar AGENTS.md / CLAUDE.md
  --link-repo          Enlaza ~/.agents/skills/adaptive-sdd al clon local
  --repo <owner/repo>  Repositorio GitHub (default: Yaco10/mis-skills)
  --branch <rama>      Rama GitHub (default: main)
EOF
      exit 0
      ;;
    *) echo "Opcion desconocida: $1" >&2; exit 1 ;;
  esac
done

AGENTS_ROOT="$HOME/.agents"
CANONICAL_SKILLS_DIR="$AGENTS_ROOT/skills"
CANONICAL_SKILL_PATH="$CANONICAL_SKILLS_DIR/$SKILL_NAME"
CANONICAL_RULES_PATH="$AGENTS_ROOT/AGENTS.md"

MARKER_START="<!-- adaptive-sdd:start -->"
MARKER_END="<!-- adaptive-sdd:end -->"

info() { printf '\033[36m[adaptive-sdd]\033[0m %s\n' "$1"; }
ok()   { printf '  \033[32m[OK]\033[0m %s\n' "$1"; }
skip() { printf '  \033[33m[SKIP]\033[0m %s\n' "$1"; }

run_cmd() {
  if $DRY_RUN; then
    info "[DryRun] $*"
  else
    "$@"
  fi
}

upsert_marked_block() {
  local file_path="$1"
  local body_file="$2"
  if $DRY_RUN; then
    info "[DryRun] Actualizar bloque marcado en: $file_path"
    return
  fi
  mkdir -p "$(dirname "$file_path")"
  python3 - "$file_path" "$body_file" "$MARKER_START" "$MARKER_END" <<'PY'
import pathlib, re, sys
p = pathlib.Path(sys.argv[1])
body = pathlib.Path(sys.argv[2]).read_text(encoding="utf-8").strip()
start, end = sys.argv[3], sys.argv[4]
block = f"{start}\n{body}\n{end}"
existing = p.read_text(encoding="utf-8") if p.exists() else ""
pattern = re.compile(re.escape(start) + r".*?" + re.escape(end), re.DOTALL)
if pattern.search(existing):
    updated = pattern.sub(block, existing)
elif not existing.strip():
    updated = block + "\n"
else:
    updated = existing.rstrip() + "\n\n" + block + "\n"
p.write_text(updated, encoding="utf-8")
PY
}

remove_marked_block() {
  local file_path="$1"
  [[ -f "$file_path" ]] || return 0
  if $DRY_RUN; then
    info "[DryRun] Quitar bloque marcado de: $file_path"
    return
  fi
  python3 - "$file_path" "$MARKER_START" "$MARKER_END" <<'PY'
import pathlib, re, sys
p = pathlib.Path(sys.argv[1])
start, end = sys.argv[2], sys.argv[3]
existing = p.read_text(encoding="utf-8")
pattern = re.compile(r"\n?" + re.escape(start) + r".*?" + re.escape(end) + r"\n?", re.DOTALL)
if not pattern.search(existing):
    sys.exit(0)
cleaned = pattern.sub("\n", existing).strip()
if not cleaned:
    p.unlink()
else:
    p.write_text(cleaned + "\n", encoding="utf-8")
PY
}

link_skill() {
  local agent_dir="$1"
  local label="$2"
  if [[ ! -d "$agent_dir" ]]; then
    skip "$label no detectado ($agent_dir no existe)."
    return
  fi
  local target="$agent_dir/skills/$SKILL_NAME"
  run_cmd mkdir -p "$agent_dir/skills"
  if [[ -L "$target" || -e "$target" ]]; then
    run_cmd rm -rf "$target"
  fi
  run_cmd ln -s "$CANONICAL_SKILL_PATH" "$target"
  ok "$label enlazado via symlink: $target -> $CANONICAL_SKILL_PATH"
}

wire_rules() {
  local target="$1"
  local label="$2"
  local body_file="$3"
  local parent
  parent="$(dirname "$target")"
  if [[ ! -d "$parent" ]]; then
    skip "$label reglas omitidas ($parent no existe)."
    return
  fi
  if [[ -L "$target" && "$(readlink "$target")" == "$CANONICAL_RULES_PATH" ]]; then
    ok "$label ya apunta via symlink a $CANONICAL_RULES_PATH ($target)."
    return
  fi
  if [[ ! -e "$target" || ! -s "$target" ]]; then
    run_cmd rm -f "$target"
    run_cmd ln -s "$CANONICAL_RULES_PATH" "$target"
    ok "$label enlazado via symlink (SSOT): $target -> $CANONICAL_RULES_PATH"
  else
    upsert_marked_block "$target" "$body_file"
    ok "$label actualizado con bloque marcado (preservando reglas existentes): $target"
  fi
}

if $UNINSTALL; then
  info "Desinstalando Adaptive SDD..."
  for d in "$HOME/.claude" "$HOME/.codex" "$HOME/.cursor"; do
    lp="$d/skills/$SKILL_NAME"
    if [[ -L "$lp" || -e "$lp" ]]; then
      run_cmd rm -rf "$lp"
      ok "Enlace eliminado: $lp"
    fi
  done
  if [[ -L "$CANONICAL_SKILL_PATH" || -e "$CANONICAL_SKILL_PATH" ]]; then
    run_cmd rm -rf "$CANONICAL_SKILL_PATH"
    ok "Skill canonica eliminada: $CANONICAL_SKILL_PATH"
  fi
  for rt in "$HOME/.claude/CLAUDE.md" "$HOME/.codex/AGENTS.md" "$HOME/.gemini/config/AGENTS.md"; do
    if [[ -L "$rt" && "$(readlink "$rt")" == "$CANONICAL_RULES_PATH" ]]; then
      run_cmd rm -f "$rt"
      ok "Symlink eliminado: $rt"
    elif [[ -f "$rt" ]]; then
      remove_marked_block "$rt"
      ok "Bloque limpiado: $rt"
    fi
  done
  remove_marked_block "$CANONICAL_RULES_PATH"
  info "Desinstalacion completada."
  exit 0
fi

SCRIPT_DIR=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

TEMP_DIR=""
cleanup() {
  if [[ -n "$TEMP_DIR" && -d "$TEMP_DIR" ]]; then
    rm -rf "$TEMP_DIR"
  fi
}
trap cleanup EXIT

if [[ -n "$SCRIPT_DIR" && -f "$SCRIPT_DIR/skills/$SKILL_NAME/SKILL.md" ]]; then
  SOURCE_ROOT="$SCRIPT_DIR"
  info "Instalando desde repositorio local: $SOURCE_ROOT"
else
  TEMP_DIR="$(mktemp -d)"
  info "Descargando $REPO ($BRANCH) desde GitHub..."
  curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/$BRANCH" | tar -xz -C "$TEMP_DIR"
  SOURCE_ROOT="$(find "$TEMP_DIR" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
fi

SOURCE_SKILL="$SOURCE_ROOT/skills/$SKILL_NAME"
SOURCE_BOOTSTRAP="$SOURCE_ROOT/templates/global-bootstrap.md"

run_cmd mkdir -p "$CANONICAL_SKILLS_DIR"
if [[ -L "$CANONICAL_SKILL_PATH" || -e "$CANONICAL_SKILL_PATH" ]]; then
  run_cmd rm -rf "$CANONICAL_SKILL_PATH"
fi

if $LINK_REPO && [[ -z "$TEMP_DIR" ]]; then
  run_cmd ln -s "$SOURCE_SKILL" "$CANONICAL_SKILL_PATH"
  ok "Skill canonica enlazada al repo: $CANONICAL_SKILL_PATH -> $SOURCE_SKILL"
else
  run_cmd cp -R "$SOURCE_SKILL" "$CANONICAL_SKILL_PATH"
  ok "Skill canonica instalada en: $CANONICAL_SKILL_PATH"
fi

link_skill "$HOME/.claude" "Claude Code"
link_skill "$HOME/.codex" "Codex"
link_skill "$HOME/.cursor" "Cursor"
ok "Antigravity descubre automaticamente ~/.agents/skills/$SKILL_NAME."

if ! $SKIP_GLOBAL_RULES; then
  upsert_marked_block "$CANONICAL_RULES_PATH" "$SOURCE_BOOTSTRAP"
  ok "Bootstrap global canonico listo en: $CANONICAL_RULES_PATH"

  wire_rules "$HOME/.claude/CLAUDE.md" "Claude Code" "$SOURCE_BOOTSTRAP"
  wire_rules "$HOME/.codex/AGENTS.md" "Codex" "$SOURCE_BOOTSTRAP"
  wire_rules "$HOME/.gemini/config/AGENTS.md" "Antigravity" "$SOURCE_BOOTSTRAP"
else
  skip "Reglas bootstrap globales omitidas (--skip-global-rules)."
fi

info "Instalacion finalizada correctamente."
