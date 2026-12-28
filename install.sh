#!/usr/bin/env bash
set -euo pipefail

DEFAULT_MANAGED_SKILLS=("adaptive-sdd" "explicar-pr" "explicar-spec-plan")
REPO="${SDD_REPO:-Yaco10/mis-skills}"
BRANCH="${SDD_BRANCH:-main}"

UNINSTALL=false
DRY_RUN=false
SKIP_GLOBAL_RULES=false
LINK_REPO=false
SELECTED_SKILLS=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --uninstall) UNINSTALL=true; shift ;;
    --dry-run) DRY_RUN=true; shift ;;
    --skip-global-rules) SKIP_GLOBAL_RULES=true; shift ;;
    --link-repo) LINK_REPO=true; shift ;;
    --skill) SELECTED_SKILLS+=("$2"); shift 2 ;;
    --repo) REPO="$2"; shift 2 ;;
    --branch) BRANCH="$2"; shift 2 ;;
    -h|--help)
      cat <<'EOF'
Uso: ./install.sh [opciones]

Opciones:
  --uninstall          Desinstala las skills y enlaces limpiamente
  --dry-run            Muestra acciones sin modificar archivos
  --skip-global-rules  Instala solo las skills sin enlazar AGENTS.md / CLAUDE.md
  --link-repo          Enlaza ~/.agents/skills/<skill> al clon local
  --skill <nombre>     Limita la operacion a una skill especifica (repetible)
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
CANONICAL_RULES_PATH="$AGENTS_ROOT/AGENTS.md"

MARKER_START="<!-- adaptive-sdd:start -->"
MARKER_END="<!-- adaptive-sdd:end -->"

info() { printf '\033[36m[mis-skills]\033[0m %s\n' "$1"; }
ok()   { printf '  \033[32m[OK]\033[0m %s\n' "$1"; }
skip() { printf '  \033[33m[SKIP]\033[0m %s\n' "$1"; }

discover_repo_skills() {
  local root="$1"
  local d
  if [[ -d "$root/skills" ]]; then
    for d in "$root"/skills/*; do
      if [[ -d "$d" && -f "$d/SKILL.md" ]]; then
        basename "$d"
      fi
    done | sort
  fi
}

array_contains() {
  local needle="$1"; shift
  local item
  for item in "$@"; do
    [[ "$item" == "$needle" ]] && return 0
  done
  return 1
}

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
  local skill_name="$3"
  local canonical_path="$4"
  if [[ ! -d "$agent_dir" ]]; then
    skip "$label no detectado ($agent_dir no existe)."
    return
  fi
  local target="$agent_dir/skills/$skill_name"
  run_cmd mkdir -p "$agent_dir/skills"
  if [[ -L "$target" || -e "$target" ]]; then
    run_cmd rm -rf "$target"
  fi
  run_cmd ln -s "$canonical_path" "$target"
  ok "$label ($skill_name) enlazado via symlink: $target -> $canonical_path"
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

SCRIPT_DIR=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

if $UNINSTALL; then
  UNINSTALL_TARGETS=()
  if [[ ${#SELECTED_SKILLS[@]} -gt 0 ]]; then
    UNINSTALL_TARGETS=("${SELECTED_SKILLS[@]}")
  else
    while IFS= read -r s; do
      [[ -n "$s" ]] && UNINSTALL_TARGETS+=("$s")
    done < <(discover_repo_skills "$SCRIPT_DIR")
    if [[ ${#UNINSTALL_TARGETS[@]} -eq 0 ]]; then
      UNINSTALL_TARGETS=("${DEFAULT_MANAGED_SKILLS[@]}")
    fi
  fi

  info "Desinstalando skills: ${UNINSTALL_TARGETS[*]}..."
  for sk in "${UNINSTALL_TARGETS[@]}"; do
    for d in "$HOME/.claude" "$HOME/.codex" "$HOME/.cursor"; do
      lp="$d/skills/$sk"
      if [[ -L "$lp" || -e "$lp" ]]; then
        run_cmd rm -rf "$lp"
        ok "Enlace eliminado: $lp"
      fi
    done
    cp_path="$CANONICAL_SKILLS_DIR/$sk"
    if [[ -L "$cp_path" || -e "$cp_path" ]]; then
      run_cmd rm -rf "$cp_path"
      ok "Skill canonica eliminada: $cp_path"
    fi
  done

  if array_contains "adaptive-sdd" "${UNINSTALL_TARGETS[@]}"; then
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
  fi
  info "Desinstalacion completada."
  exit 0
fi

TEMP_DIR=""
cleanup() {
  if [[ -n "$TEMP_DIR" && -d "$TEMP_DIR" ]]; then
    rm -rf "$TEMP_DIR"
  fi
}
trap cleanup EXIT

LOCAL_SKILLS=()
if [[ -n "$SCRIPT_DIR" ]]; then
  while IFS= read -r s; do
    [[ -n "$s" ]] && LOCAL_SKILLS+=("$s")
  done < <(discover_repo_skills "$SCRIPT_DIR")
fi

if [[ ${#LOCAL_SKILLS[@]} -gt 0 ]]; then
  SOURCE_ROOT="$SCRIPT_DIR"
  info "Instalando desde repositorio local: $SOURCE_ROOT"
else
  TEMP_DIR="$(mktemp -d)"
  info "Descargando $REPO ($BRANCH) desde GitHub..."
  curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/$BRANCH" | tar -xz -C "$TEMP_DIR"
  SOURCE_ROOT="$(find "$TEMP_DIR" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
fi

AVAILABLE_SKILLS=()
while IFS= read -r s; do
  [[ -n "$s" ]] && AVAILABLE_SKILLS+=("$s")
done < <(discover_repo_skills "$SOURCE_ROOT")

if [[ ${#AVAILABLE_SKILLS[@]} -eq 0 ]]; then
  echo "No se encontraron skills validas en $SOURCE_ROOT" >&2
  exit 1
fi

INSTALL_SKILLS=()
if [[ ${#SELECTED_SKILLS[@]} -gt 0 ]]; then
  for req in "${SELECTED_SKILLS[@]}"; do
    if ! array_contains "$req" "${AVAILABLE_SKILLS[@]}"; then
      echo "Skill no encontrada: $req (disponibles: ${AVAILABLE_SKILLS[*]})" >&2
      exit 1
    fi
    INSTALL_SKILLS+=("$req")
  done
else
  INSTALL_SKILLS=("${AVAILABLE_SKILLS[@]}")
fi

SOURCE_BOOTSTRAP="$SOURCE_ROOT/templates/global-bootstrap.md"
run_cmd mkdir -p "$CANONICAL_SKILLS_DIR"

for sk in "${INSTALL_SKILLS[@]}"; do
  source_skill="$SOURCE_ROOT/skills/$sk"
  canonical_skill="$CANONICAL_SKILLS_DIR/$sk"

  if [[ -L "$canonical_skill" || -e "$canonical_skill" ]]; then
    run_cmd rm -rf "$canonical_skill"
  fi

  if $LINK_REPO && [[ -z "$TEMP_DIR" ]]; then
    run_cmd ln -s "$source_skill" "$canonical_skill"
    ok "Skill canonica ($sk) enlazada al repo: $canonical_skill -> $source_skill"
  else
    run_cmd cp -R "$source_skill" "$canonical_skill"
    ok "Skill canonica ($sk) instalada en: $canonical_skill"
  fi

  link_skill "$HOME/.claude" "Claude Code" "$sk" "$canonical_skill"
  link_skill "$HOME/.codex" "Codex" "$sk" "$canonical_skill"
  link_skill "$HOME/.cursor" "Cursor" "$sk" "$canonical_skill"
  ok "Antigravity descubre automaticamente ~/.agents/skills/$sk."
done

if ! $SKIP_GLOBAL_RULES && array_contains "adaptive-sdd" "${INSTALL_SKILLS[@]}" && [[ -f "$SOURCE_BOOTSTRAP" ]]; then
  upsert_marked_block "$CANONICAL_RULES_PATH" "$SOURCE_BOOTSTRAP"
  ok "Bootstrap global canonico listo en: $CANONICAL_RULES_PATH"

  wire_rules "$HOME/.claude/CLAUDE.md" "Claude Code" "$SOURCE_BOOTSTRAP"
  wire_rules "$HOME/.codex/AGENTS.md" "Codex" "$SOURCE_BOOTSTRAP"
  wire_rules "$HOME/.gemini/config/AGENTS.md" "Antigravity" "$SOURCE_BOOTSTRAP"
elif $SKIP_GLOBAL_RULES; then
  skip "Reglas bootstrap globales omitidas (--skip-global-rules)."
fi

info "Instalacion finalizada correctamente."
