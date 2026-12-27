# Perfiles de proyecto — Adaptive SDD

La skill es global y agnóstica al stack. Los perfiles permiten calibrar el grado de formalidad por proyecto sin duplicar la skill ni crear archivos de configuración extra.

## Los tres perfiles

### 1. Exploratorio
- **Enfoque:** velocidad, experimentación, autonomía y reversibilidad.
- **Cuándo usarlo:** prototipos, PoCs, MVPs tempranos, herramientas internas descartables, hackathons, exploración de UI o ideas.
- **Efecto sobre la clasificación:**
  - Favorece Nivel 0 y Nivel 1 mientras el cambio sea reversible y no comprometa seguridad ni datos persistentes valiosos.
  - Minimiza pausas de aprobación en detalles de diseño fácilmente modificables.
  - **Escala igual a Nivel 2 o 3** si el cambio introduce auth/permisos, pagos, datos personales, contratos externos difíciles de revertir o migraciones destructivas.

### 2. Profesional *(predeterminado)*
- **Enfoque:** equilibrio entre velocidad, mantenibilidad, calidad y control.
- **Cuándo usarlo:** productos en evolución, aplicaciones web/móviles/APIs en producción de riesgo moderado, repositorios sin configuración explícita.
- **Efecto sobre la clasificación:**
  - Nivel 0 para fixes simples y cambios convencionales de bajo riesgo.
  - Nivel 1 para funcionalidades acotadas con reglas o casos límite.
  - Nivel 2 para features multi-componente, integraciones o trade-offs arquitectónicos.
  - Nivel 3 para auth/seguridad, migraciones sensibles, integridad de datos o cambios irreversibles.

### 3. Crítico
- **Enfoque:** confiabilidad, seguridad, integridad y trazabilidad.
- **Cuándo usarlo:** sistemas financieros, seguros, salud, ERPs, sistemas multi-tenant con aislamiento estricto, infraestructura core o datos regulados.
- **Efecto sobre la clasificación:**
  - Baja el umbral hacia Nivel 2 y Nivel 3: cambios en reglas de negocio, contratos públicos o persistencia pasan antes a spec y revisión independiente.
  - Exige explicitar invariantes, estrategia de rollback y evidencia reproducible con mayor rigor.
  - Mantiene Nivel 0 únicamente para cambios genuinamente triviales sin riesgo funcional ni de seguridad (ej. corregir un typo en texto estático).

## Reglas invariantes (aplican a TODOS los perfiles)

1. **El perfil influye, no dicta rígidamente:** evaluar siempre riesgo, complejidad, incertidumbre, impacto y reversibilidad del cambio concreto.
2. **Controles no negociables:** ningún perfil omite controles necesarios de seguridad, integridad de datos o verificación proporcional.
3. **Slices verticales siempre que haya plan:** el perfil cambia cuándo hace falta un plan, no la regla de organizarlo por slices verticales funcionales.
4. **Precedencia de políticas del repo:** si un repositorio ya tiene su propia guía SDD o política de riesgo (p. ej. `docs/guia-spec-driven.md`, `docs/RISK.md`), esa política manda sobre los defaults de esta skill.

## Cómo configurar el perfil en un repositorio (cero archivos extra)

Agregar **una sola línea** en el `AGENTS.md` o `CLAUDE.md` existente del repositorio:

```markdown
<!-- En AGENTS.md o CLAUDE.md del proyecto -->
SDD Profile: exploratorio
```

Valores válidos: `exploratorio`, `profesional`, `critico`.

Si un proyecto usa `AGENTS.md` como fuente única y `CLAUDE.md` lo importa (ej. `@AGENTS.md`), basta colocar la línea únicamente en `AGENTS.md`.

## Cómo forzar perfil o nivel en una tarea puntual

El usuario puede sobrescribir en cualquier prompt:

- **Forzar perfil:** `"usá perfil exploratorio para este prototipo"`, `"tratá esto con perfil crítico"`.
- **Forzar nivel:** `"SDD nivel 0: arreglá el padding"`, `"hacé una mini-spec (nivel 1)"`, `"forzá nivel 3 por la migración"`.

Si el usuario pide un nivel más bajo que el necesario para un cambio con riesgo alto de seguridad o pérdida de datos, advertir el riesgo concreto en 2–3 líneas antes de continuar.
