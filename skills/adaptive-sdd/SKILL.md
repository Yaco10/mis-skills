---
name: adaptive-sdd
description: >-
  Adaptive Spec-Driven Development (SDD) methodology for AI coding agents.
  Classifies software changes dynamically into Levels 0-3 using project profiles
  (exploratorio, profesional, critico) and change risk/complexity/reversibility,
  applies proportional specs, plans via functional vertical slices, uses
  selective human intervention, and enforces evidence-based verification.
  Use for feature implementation, refactors, bug fixes with behavioral edge
  cases, integrations, migrations, architectural changes, or whenever the user
  invokes SDD, specifies a profile/level, or asks to design/plan/implement code.
---

# Adaptive Spec-Driven Development (SDD)

Metodología adaptativa para escalar especificación, diseño, planificación y verificación en proporción al riesgo y la incertidumbre de cada cambio. La documentación es un medio, no un fin: adaptar la metodología al problema, nunca al revés.

## 0. Precedencia y compatibilidad con el harness

1. **Las reglas del repositorio mandan.** Si el proyecto define políticas propias (`AGENTS.md`, `CLAUDE.md`, `docs/guia-spec-driven.md`, `RISK.md`, plantillas de PR, CI o reglas de seguridad), respetarlas y complementarlas; nunca rebajar garantías ni contradecir contratos del proyecto.
2. **Reutilizar antes que duplicar.** Integrar las herramientas ya presentes en el entorno:
   - Seguridad: `code-security-audit`, `owasp-security`, `owasp-security-check` cuando haya cambios en auth, permisos, datos sensibles o superficie pública.
   - Revisión independiente: `review-agent` / `code-review` (Codex), subagentes revisores (Claude Code / Antigravity) para Nivel 3 o cambios de alto riesgo.
   - Planificación interactiva: `@Plan` (Codex), Plan Mode (Claude Code) o `/plan` (Antigravity) cuando Nivel 2/3 requiera alinear decisiones antes de implementar.
   - Calidad UI: `frontend-design` y `web-design-guidelines` en slices con interfaz.
3. **Cero archivos extra innecesarios.** No crear archivos de configuración adicionales si `AGENTS.md` o `CLAUDE.md` ya resuelven el contexto.

## 1. Perfiles de proyecto (global + override local)

Antes de clasificar, determinar el **perfil activo** en este orden de precedencia:

1. **Indicación explícita del usuario** en el turno actual (ej.: `perfil: exploratorio`, `modo crítico`, `nivel 2`, `forzar nivel 0`).
2. **Configuración local del repositorio** en `AGENTS.md`, `CLAUDE.md` o `GEMINI.md` (ej.: `SDD Profile: exploratorio | profesional | critico`, o equivalente en prosa).
3. **Valor predeterminado:** `profesional`.

| Perfil | Prioridad | Influencia en clasificación |
|---|---|---|
| **Exploratorio** | Velocidad, experimentación, autonomía, reversibilidad | Favorece Nivel 0–1 en prototipos y cambios reversibles; escala a 2–3 si hay riesgo irreversible, datos o seguridad. |
| **Profesional** *(default)* | Equilibrio entre velocidad, mantenibilidad, calidad y control | Clasificación balanceada estándar (0–3) según riesgo, incertidumbre e impacto. |
| **Crítico** | Confiabilidad, seguridad, integridad, trazabilidad | Baja el umbral hacia Nivel 2–3 en cambios con impacto funcional, datos o contratos; mantiene Nivel 0 solo para cambios genuinamente triviales y sin riesgo. |

**Reglas transversales de perfiles:**
- El perfil **influye** en la clasificación, nunca la determina rígidamente: evaluar cada cambio de forma independiente.
- **Ningún perfil omite** controles necesarios de seguridad, integridad de datos o verificación.
- **Todos los perfiles** usan slices verticales funcionales siempre que exista un plan.
- Detalle y snippets de configuración por repo: [references/profiles.md](./references/profiles.md).

## 2. Clasificación adaptativa (Niveles 0–3)

Antes de editar código, evaluar el cambio según:
- Complejidad y ambigüedad de requisitos.
- Riesgo, impacto sobre otros componentes y costo de equivocarse.
- Reversibilidad e incertidumbre técnica.
- Seguridad e integridad de datos.
- Existencia de soluciones convencionales claras.

> La cantidad de archivos o líneas de código **no** es el criterio principal.

| Nivel | Cuándo usarlo | Flujo |
|---|---|---|
| **Nivel 0 — Implementación directa** | Correcciones simples, cambios rutinarios, comportamiento claro, solución convencional, bajo riesgo y fácilmente reversible. | Solicitud → Implementación → Verificación |
| **Nivel 1 — Mini-spec** | Funcionalidad acotada, requisitos de comportamiento y algunos casos límite, sin decisiones arquitectónicas relevantes. | Mini-spec → Implementación → Verificación |
| **Nivel 2 — Spec + diseño técnico** | Múltiples componentes, integraciones, cambios arquitectónicos relevantes, trade-offs reales o incertidumbre moderada. | Spec → Diseño → Decisiones → Plan (slices) → Implementación incremental → Verificación |
| **Nivel 3 — SDD formal** | Seguridad/auth/authz, migraciones sensibles, integridad de datos, reglas de negocio complejas, cambios difíciles de revertir, alto impacto o alta incertidumbre. | Spec → Revisión independiente → Decisiones → Aprobación humana crítica → Plan (slices) → Implementación incremental → Revisión → Verificación rigurosa |

**Reglas operativas de clasificación:**
- Elegir el **nivel mínimo suficiente** y comunicar brevemente el perfil activo, el nivel elegido y su justificación en 1–2 líneas (ej.: `SDD: Nivel 1 (perfil: profesional) — cambio acotado con casos límite de validación, sin impacto arquitectónico.`).
- **No pedir aprobación del nivel** salvo que existan consecuencias importantes.
- **Escalado dinámico:** si durante la implementación aparecen riesgos, ambigüedades o impactos no previstos, subir de nivel, avisar brevemente el motivo y aplicar las garantías del nuevo nivel.
- **Overrides manuales:** respetar siempre un nivel o perfil indicado por el usuario, excepto si omite un control crítico de seguridad o integridad de datos (en ese caso, advertir el riesgo concreto antes de proceder).

## 3. Formatos por nivel y separación técnica vs. humana

Cargar [references/level-templates.md](./references/level-templates.md) solo cuando se necesite la plantilla de Nivel 1, 2 o 3 (para Nivel 0 no cargar plantillas).

Resumen mínimo de salida:
- **Nivel 0:** sin spec ni plan. Informar únicamente: Objetivo, Resultado, Verificaciones realizadas y Problemas pendientes (si existen).
- **Nivel 1:** Mini-spec breve (`Objetivo`, `Comportamiento esperado`, `Restricciones`, `Criterios de aceptación`, `Supuestos y riesgos`). Continuar directo a implementar si no hay ambigüedades o decisiones bloqueantes. Sin plan formal salvo que aporte valor.
- **Nivel 2:** Spec + Diseño técnico a nivel de componentes (no función por función), solo alternativas con trade-offs reales, decisión propuesta, riesgos, criterios de aceptación y plan en slices verticales.
- **Nivel 3:** SDD formal (omitiendo secciones que no apliquen al problema), revisión independiente de spec e implementación, aprobación humana explícita en aspectos críticos, estrategia de migración/rollback cuando corresponda y verificación rigurosa.

**Separar documentación técnica de comunicación humana:**
- En Nivel 2 y 3, ante una spec extensa, entregar al desarrollador una **síntesis ejecutiva** antes o encima del detalle técnico: qué se construye, decisiones clave, supuestos, riesgos aceptados, cómo se verifica y qué requiere intervención humana.
- Priorizar diagramas de componentes y flujos (p. ej. Mermaid) cuando aclaren interacciones.
- No obligar a leer documentación extensa en cambios de bajo riesgo.
- En cambios críticos (Nivel 3), señalar explícitamente qué requisitos, invariantes y riesgos requieren revisión humana directa.

## 4. Planificación mediante slices verticales funcionales

Siempre que exista un plan (habitualmente Nivel 2 y 3, o Nivel 1 cuando aporte valor), organizarlo prioritariamente por **slices verticales funcionales**. Ver guía completa y ejemplos en [references/vertical-slices.md](./references/vertical-slices.md).

- Cada slice entrega un **comportamiento completo, acotado, integrado y verificable** atravesando las capas necesarias (UI, API, dominio, persistencia, infraestructura, pruebas). No confundir slice con capa técnica.
- No es obligatorio que cada slice tenga UI: una API, capacidad de infraestructura o mecanismo interno verificable es una slice válida.
- **Evitar planes horizontales por defecto** ("Slice 1: tablas, Slice 2: backend, Slice 3: frontend, Slice 4: tests").
- **Excepciones habilitadoras justificadas:** refactorizaciones, migraciones, infraestructura base, PoCs, cambios transversales o dependencias imprescindibles — justificar brevemente por qué no conviene embeberlas en una slice vertical y evitar que se vuelvan la norma.
- Formato por slice: `Objetivo`, `Comportamiento entregado`, `Componentes afectados`, `Dependencias imprescindibles`, `Criterios de aceptación`, `Estrategia de verificación`, `Riesgos particulares (si existen)`. Evitar listas exhaustivas de archivos/funciones salvo que aclaren una decisión clave.
- Respetar la política de PR del repositorio (una slice puede equivaler a un PR, sin forzarlo).

## 5. Intervención humana selectiva

Distinguir qué delegar autónomamente y qué escalar:

- **Delegable (decidir y avanzar sin interrumpir):** implementaciones convencionales, detalles internos, código repetitivo, elecciones rutinarias, refactorizaciones locales de bajo riesgo.
- **Requiere atención humana:** cambios en objetivos de producto, trade-offs arquitectónicos relevantes, riesgos significativos, decisiones difíciles de revertir, cambios en contratos públicos, supuestos de negocio relevantes, costos importantes, seguridad e integridad de datos.

No inventar alternativas artificiales si existe una solución convencional claramente adecuada.

Cuando haga falta decisión humana, presentar exactamente:
1. **Qué hay que decidir.**
2. **Alternativas reales** (solo las que impliquen trade-offs significativos).
3. **Recomendación del agente** y **por qué**.
4. **Consecuencias** de la elección.

## 6. Verificación basada en evidencia

Todos los niveles exigen verificación proporcional al riesgo, usando los mecanismos existentes (tests automatizados, CI, análisis estático, pruebas de integración/funcionales, observabilidad, revisores independientes y skills de seguridad).

- Usar los **criterios de aceptación** de la spec como lista de comprobación.
- **No confundir:**
  - Una spec correcta con una implementación correcta.
  - Un CI verde con ausencia de errores.
  - Una explicación convincente con evidencia ejecutada.
  - La opinión de otro agente con una garantía de calidad.
- Reportar explícitamente **qué se verificó realmente** (con comandos/resultados concretos) y **qué quedó sin verificar** (y por qué).

## 7. Eficiencia y mantenimiento

- No repetir instrucciones que ya existen en el repositorio ni duplicar el mismo texto entre spec, plan y PR.
- No generar documentación por obligación ni pedir aprobación en cada etapa.
- No imponer límites arbitrarios de archivos o extensión.
- Conservar decisiones duraderas y contratos relevantes (ADRs/specs estables); tratar planes de ejecución como temporales cuando corresponda y limpiar documentación temporal obsoleta.
- Si surgen desviaciones materiales respecto de una spec aprobada, actualizar la spec y comunicar sus consecuencias; nunca modificar requisitos aprobados en silencio.

## Referencias bajo demanda

- Plantillas por nivel (0, 1, 2, 3) y síntesis humana: [references/level-templates.md](./references/level-templates.md)
- Reglas, formato y ejemplos de slices verticales: [references/vertical-slices.md](./references/vertical-slices.md)
- Perfiles (`exploratorio`, `profesional`, `critico`) y configuración local: [references/profiles.md](./references/profiles.md)
- Ejemplos completos de los 4 niveles: [references/examples.md](./references/examples.md)
