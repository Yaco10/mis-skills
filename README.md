# mis-skills — Repositorio de skills compartidas multi-agente

Colección personal de skills e instalador multi-agente con **única fuente de verdad** compatible con **Claude Code**, **Codex**, **Antigravity** y **Cursor**.

### Skills incluidas

1. **`adaptive-sdd`** — Metodología de Adaptive Spec-Driven Development:
   - Clasificación dinámica en **4 niveles (0–3)** según riesgo, complejidad, ambigüedad, impacto y reversibilidad (no líneas de código ni cantidad de archivos).
   - **3 perfiles configurables por proyecto** (`exploratorio`, `profesional` por defecto, `critico`) sin duplicar la skill ni crear archivos de configuración extra.
   - Planificación mediante **slices verticales funcionales** (con excepciones habilitadoras justificadas).
   - **Intervención humana selectiva**, **verificación basada en evidencia** y respeto estricto por las reglas locales de cada repositorio (`AGENTS.md`, `CLAUDE.md`, políticas SDD/riesgo/PR).
2. **`explicar-spec-plan`** *(opcional, bajo demanda, solo lectura)* — Explica y cuestiona specs, diseños técnicos y planes de implementación existentes antes de construir:
   - Modos `spec`, `plan` y `combined` (`ambos`), con profundidades `rapido`, `normal` y `profundo`.
   - Evalúa slices verticales, detecta riesgos, vacíos e inconsistencias spec/plan con trazabilidad a archivo/línea.
   - **No** es un paso obligatorio de Adaptive SDD, **no** modifica archivos y **no** reemplaza `explicar-pr`, revisores independientes ni CI.
3. **`explicar-pr`** *(opcional, bajo demanda)* — Explica un PR como el paso de un estado del sistema a otro:
   - Qué responsabilidades tenían los archivos y métodos antes y cuáles tienen después, decisiones, riesgos y orden de lectura.
   - Incluye **PRLens**, un mapa interactivo del PR con vistas de antes, cambios y después.
   - Más detalle en [su README](skills/explicar-pr/README.md).

---

## Instalación rápida

### Opción 1 — Instalador completo (recomendada)

Instala las skills en `~/.agents/skills/<skill>`, enlaza **Claude Code**, **Codex** y **Cursor** hacia la misma fuente única (sin duplicar archivos) y configura el bootstrap global liviano de `adaptive-sdd` en `~/.agents/AGENTS.md`.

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
- `-Skills <nombre>` / `--skill <nombre>`: instala o desinstala solo las skills indicadas.
- `-SkipGlobalRules` / `--skip-global-rules`: instala solo las skills (sin enlazar `AGENTS.md`/`CLAUDE.md`).
- `-LinkRepo` / `--link-repo`: enlaza `~/.agents/skills/<skill>` directamente a tu clon local.
- `-Uninstall` / `--uninstall`: desinstala limpiamente preservando cualquier regla propia previa.

### Opción 2 — Solo la skill vía `npx skills`

```bash
npx skills add Yaco10/mis-skills -g -y
```

---

## Arquitectura (Single Source of Truth)

```text
~/.agents/
├── skills/
│   ├── adaptive-sdd/                 ← Única fuente de verdad de adaptive-sdd
│   │   ├── SKILL.md
│   │   └── references/
│   │       ├── level-templates.md
│   │       ├── vertical-slices.md
│   │       ├── profiles.md
│   │       └── examples.md
│   ├── explicar-pr/                  ← Única fuente de verdad de explicar-pr (con PRLens)
│   │   └── SKILL.md
│   └── explicar-spec-plan/           ← Única fuente de verdad de explicar-spec-plan
│       └── SKILL.md
└── AGENTS.md                         ← Bootstrap global liviano (solo adaptive-sdd)

Enlaces automáticos (Directory Junction / HardLink en Windows; Symlink en macOS/Linux):
  Claude Code  → ~/.claude/skills/<skill>      + ~/.claude/CLAUDE.md
  Codex        → ~/.codex/skills/<skill>       + ~/.codex/AGENTS.md
  Antigravity  → ~/.agents/skills/<skill>      + ~/.gemini/config/AGENTS.md
  Cursor       → ~/.cursor/skills/<skill>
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

### Invocar `explicar-spec-plan` (bajo demanda, solo lectura)

- **Claude Code:** `/explicar-spec-plan combined normal docs/spec.md docs/plan.md`
- **Codex:** `$explicar-spec-plan combined normal docs/spec.md docs/plan.md`
- **Lenguaje natural (ambos):** `"Usá explicar-spec-plan para analizar esta spec y plan y señalarme inconsistencias y riesgos"`

### Invocar `explicar-pr` (bajo demanda)

- **Claude Code:** `/explicar-pr 132`
- **Codex:** `$explicar-pr 132`
- **Lenguaje natural (ambos):** `"Explicame el PR 132 con mapa"`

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
    ├── adaptive-sdd/
    │   ├── SKILL.md
    │   └── references/
    │       ├── level-templates.md
    │       ├── vertical-slices.md
    │       ├── profiles.md
    │       └── examples.md
    ├── explicar-pr/
    │   ├── SKILL.md
    │   ├── agents/
    │   ├── herramientas/
    │   ├── prlens/
    │   ├── pruebas/
    │   └── referencias/
    └── explicar-spec-plan/
        └── SKILL.md
```
