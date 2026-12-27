# mis-skills — Instalador de Adaptive Spec-Driven Development (SDD)

Colección personal de skills e instalador multi-agente con **única fuente de verdad** compatible con **Claude Code**, **Codex**, **Antigravity** y **Cursor**.

Actualmente incluye la metodología completa de **Adaptive Spec-Driven Development (`adaptive-sdd`)**:

- Clasificación dinámica en **4 niveles (0–3)** según riesgo, complejidad, ambigüedad, impacto y reversibilidad (no líneas de código ni cantidad de archivos).
- **3 perfiles configurables por proyecto** (`exploratorio`, `profesional` por defecto, `critico`) sin duplicar la skill ni crear archivos de configuración extra.
- Planificación mediante **slices verticales funcionales** (con excepciones habilitadoras justificadas).
- **Intervención humana selectiva** y separación entre documentación técnica y síntesis ejecutiva.
- **Verificación basada en evidencia** reutilizando las herramientas y skills de seguridad/revisión ya instaladas.
- Respeto estricto por las reglas locales de cada repositorio (`AGENTS.md`, `CLAUDE.md`, políticas SDD/riesgo/PR).

---

## Instalación rápida

### Opción 1 — Instalador completo (recomendada)

Instala la skill en `~/.agents/skills/adaptive-sdd`, enlaza **Claude Code**, **Codex** y **Cursor** hacia la misma fuente única (sin duplicar archivos) y configura el bootstrap global liviano en `~/.agents/AGENTS.md`.

**Windows (PowerShell):**

```powershell
irm https://raw.githubusercontent.com/Yaco10/mis-skills/main/install.ps1 | iex
```

**macOS / Linux (Bash):**

```bash
curl -fsSL https://raw.githubusercontent.com/Yaco10/mis-skills/main/install.sh | bash
```

**Desde un clon local:**

```powershell
git clone https://github.com/Yaco10/mis-skills.git
cd mis-skills
.\install.ps1          # Windows
# ./install.sh         # macOS / Linux
```

Opciones útiles del instalador:
- `-DryRun` / `--dry-run`: previsualiza cambios sin tocar archivos.
- `-SkipGlobalRules` / `--skip-global-rules`: instala solo la skill (sin enlazar `AGENTS.md`/`CLAUDE.md`).
- `-LinkRepo` / `--link-repo`: enlaza `~/.agents/skills/adaptive-sdd` directamente a tu clon local.
- `-Uninstall` / `--uninstall`: desinstala limpiamente preservando cualquier regla propia previa.

### Opción 2 — Solo la skill vía `npx skills`

```bash
npx skills add Yaco10/mis-skills -g -y
```

---

## Arquitectura (Single Source of Truth)

```text
~/.agents/
├── skills/adaptive-sdd/              ← Única fuente de verdad de la skill
│   ├── SKILL.md
│   └── references/
│       ├── level-templates.md
│       ├── vertical-slices.md
│       ├── profiles.md
│       └── examples.md
└── AGENTS.md                         ← Bootstrap global liviano (~12 líneas)

Enlaces automáticos (Directory Junction / HardLink en Windows; Symlink en macOS/Linux):
  Claude Code  → ~/.claude/skills/adaptive-sdd      + ~/.claude/CLAUDE.md
  Codex        → ~/.codex/skills/adaptive-sdd       + ~/.codex/AGENTS.md
  Antigravity  → ~/.agents/skills/adaptive-sdd      + ~/.gemini/config/AGENTS.md
  Cursor       → ~/.cursor/skills/adaptive-sdd
```

> Si ya tenías instrucciones propias en `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md` o `~/.gemini/config/AGENTS.md`, el instalador **no sobrescribe nada**: inserta un bloque idempotente delimitado por `<!-- adaptive-sdd:start -->` y `<!-- adaptive-sdd:end -->`.

---

## Cómo usarla

### Activación automática y manual
- **Automática:** el bootstrap global (~12 líneas) instruye al agente a clasificar cada tarea de software antes de editar código. En Nivel 0 ejecuta directo sin cargar plantillas; en Niveles 1–3 carga `adaptive-sdd` bajo demanda.
- **Explícita:** podés invocar `/adaptive-sdd` (Claude Code), `$adaptive-sdd` (Codex) o pedirlo en lenguaje natural.

### Configurar el perfil de un repositorio (cero archivos extra)

Agregá una sola línea en el `AGENTS.md` o `CLAUDE.md` existente del proyecto:

```markdown
SDD Profile: exploratorio
```

Valores disponibles:
- `exploratorio`: prioriza velocidad, experimentación, autonomía y reversibilidad.
- `profesional` *(predeterminado si no se configura)*: equilibra velocidad, mantenibilidad, calidad y control.
- `critico`: prioriza confiabilidad, seguridad, integridad y trazabilidad.

> Ningún perfil omite controles necesarios de seguridad, integridad de datos ni verificación, y todos mantienen planificación por slices verticales cuando existe un plan.

### Forzar perfil o nivel en una tarea puntual

Indicá tu preferencia directo en el prompt:
- `"SDD nivel 0: ajustá el espaciado del botón"`
- `"Usá nivel 1 (mini-spec) para este filtro"`
- `"Forzá nivel 3 por la migración de permisos"`
- `"Trabajá esta prueba de concepto con perfil exploratorio"`

---

## Estructura del repositorio

```text
mis-skills/
├── README.md
├── install.ps1
├── install.sh
├── templates/
│   └── global-bootstrap.md
└── skills/
    └── adaptive-sdd/
        ├── SKILL.md
        └── references/
            ├── level-templates.md
            ├── vertical-slices.md
            ├── profiles.md
            └── examples.md
```
