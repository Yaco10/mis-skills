# Plantillas por nivel — Adaptive SDD

Cargar únicamente la plantilla correspondiente al nivel activo. Omitir cualquier sección que no aporte valor al problema concreto.

---

## Nivel 0 — Implementación directa

No generar spec ni plan formal. Comunicar únicamente al cerrar:

```markdown
SDD: Nivel 0 (perfil: <perfil>) — <justificación breve en 1 línea>

- **Objetivo:** <qué se buscaba resolver>
- **Resultado:** <qué se cambió y dónde>
- **Verificaciones realizadas:** <comandos, tests o comprobaciones reales ejecutadas>
- **Problemas pendientes / sin verificar:** <ninguno | detalle concreto>
```

---

## Nivel 1 — Mini-spec

Usar para funcionalidades acotadas con requisitos de comportamiento o casos límite, sin decisiones arquitectónicas significativas. Continuar a implementar sin frenar si no hay ambigüedades o decisiones bloqueantes.

```markdown
SDD: Nivel 1 (perfil: <perfil>) — <justificación breve>

### Mini-spec: <Título corto>

**Objetivo**
<Qué problema se quiere resolver.>

**Comportamiento esperado**
- <Qué debe hacer el sistema desde la perspectiva del usuario o consumidor.>
- <Casos límite relevantes.>

**Restricciones**
- <Solo restricciones relevantes para este cambio.>

**Criterios de aceptación**
- [ ] <Condición concreta y verificable 1>
- [ ] <Condición concreta y verificable 2>

**Supuestos y riesgos**
- <Solo supuestos o riesgos que puedan afectar el resultado.>
```

> No generar un plan formal salvo que el cambio tenga dependencias internas donde secuenciar slices aporte claridad real.

---

## Nivel 2 — Spec + diseño técnico

Usar para funcionalidades multi-componente, integraciones, cambios arquitectónicos relevantes o decisiones técnicas con trade-offs reales.

### Síntesis humana (incluir siempre al inicio si la spec es extensa)

```markdown
### Síntesis ejecutiva
- **Qué se construye:** <1-2 líneas>
- **Decisiones clave:** <resumen de elecciones con impacto>
- **Supuestos:** <qué se asume como válido>
- **Riesgos aceptados:** <riesgos y mitigaciones principales>
- **Verificación:** <cómo se comprobará>
- **Requiere decisión humana:** <nada | puntos concretos con recomendación>
```

### Plantilla de Spec (Nivel 2)

```markdown
SDD: Nivel 2 (perfil: <perfil>) — <justificación breve>

# Spec: <Título>

## Problema y objetivo
<Qué queremos resolver y por qué.>

## Alcance
- **Incluye:** <...>
- **No incluye:** <...>

## Comportamiento esperado
- <Requisitos funcionales clave>
- <Casos límite relevantes>

## Diseño técnico
*(Nivel de componentes — evitar describir cada función o detalle interno.)*
- **Componentes involucrados y responsabilidades:** <...>
- **Contratos:** <APIs, tipos, eventos, esquemas públicos>
- **Dependencias:** <internas y externas>
- **Flujo de información:** <descripción breve o diagrama Mermaid si aclara>
- **Invariantes relevantes:** <condiciones que siempre deben cumplirse>

## Alternativas
*(Incluir solo alternativas con trade-offs significativos; omitir si hay una solución convencional clara.)*
- **Opción A — <nombre>:** Ventajas / Desventajas / Consecuencias.
- **Opción B — <nombre>:** Ventajas / Desventajas / Consecuencias.

## Decisión propuesta
<Opción recomendada y justificación concreta.>

## Riesgos
- **Riesgo:** <descripción> → **Mitigación:** <acción>
- **Deuda técnica asumida:** <si existe>

## Criterios de aceptación
- [ ] <Condición verificable 1>
- [ ] <Condición verificable 2>

## Plan de implementación (slices verticales)
*(Usar formato de [vertical-slices.md](./vertical-slices.md).)*
```

---

## Nivel 3 — SDD formal

Usar para cambios críticos: seguridad, autenticación/autorización, migraciones sensibles, integridad de datos, reglas de negocio complejas, operaciones difíciles de revertir, alto impacto arquitectónico o alta incertidumbre.

### Síntesis humana obligatoria (con foco en revisión directa)

```markdown
### Síntesis ejecutiva y foco de revisión humana
- **Qué se construye:** <1-2 líneas>
- **Decisiones críticas:** <...>
- **Requiere revisión humana directa:**
  - *Requisitos:* <cuáles>
  - *Invariantes:* <cuáles>
  - *Riesgos:* <cuáles>
- **Estrategia de rollback / seguridad:** <resumen>
- **Verificación planificada:** <tests, revisión independiente, auditoría de seguridad>
- **Bloqueos / aprobaciones pendientes antes de implementar:** <...>
```

### Plantilla de Spec (Nivel 3)

*(Omitir secciones que genuinamente no apliquen al problema concreto.)*

```markdown
SDD: Nivel 3 (perfil: <perfil>) — <justificación breve>

# Spec formal: <Título>

## Contexto y problema
<Contexto del sistema, causa raíz y por qué es crítico.>

## Objetivos y no objetivos
- **Objetivos:** <...>
- **No objetivos:** <...>

## Requisitos funcionales
- <RF-1: ...>

## Requisitos no funcionales relevantes
- <Seguridad, rendimiento, disponibilidad, auditoría, observabilidad — solo los aplicables>

## Invariantes
- <INV-1: condición que no puede romperse bajo ningún escenario>

## Casos límite y modos de fallo
- <Concurrencia, fallos parciales, reintentos, datos corruptos, permisos inválidos>

## Arquitectura propuesta
<Diagrama de componentes/flujo (Mermaid si aporta claridad) + responsabilidades.>

## Contratos y dependencias
<Contratos públicos, esquemas de datos, compatibilidad hacia atrás, servicios externos.>

## Alternativas y trade-offs
- **Opción A:** Ventajas / Desventajas / Consecuencias.
- **Opción B:** Ventajas / Desventajas / Consecuencias.

## Decisiones técnicas justificadas
- **DEC-1:** <decisión y justificación durable>

## Riesgos y mitigaciones
| Riesgo | Impacto | Mitigación | Requiere revisión humana |
|---|---|---|---|
| <...> | Alto/Medio | <...> | Sí/No |

## Estrategia de migración y rollback
*(Solo cuando aplique: compatibilidad expand/contract, backup, pasos verificables de reversión.)*

## Estrategia de verificación
- Pruebas automatizadas (unitarias, integración, E2E / seguridad).
- Revisión independiente de spec y de implementación (ej. `review-agent`, subagente revisor, `code-security-audit` / `owasp-security-check`).
- Evidencia requerida antes de considerar el cambio listo.

## Criterios de aceptación
- [ ] <Condición verificable 1>
- [ ] <Condición verificable 2>

## Plan de implementación (slices verticales)
*(Usar formato de [vertical-slices.md](./vertical-slices.md).)*
```

---

## Formato de escalado para decisión humana (cualquier nivel)

Usar únicamente cuando exista una decisión no delegable:

```markdown
### Decisión requerida: <Título breve>
- **Qué hay que decidir:** <pregunta concreta>
- **Alternativas:**
  1. **<Opción A>:** <resumen y trade-off>
  2. **<Opción B>:** <resumen y trade-off>
- **Recomendación:** <Opción elegida> — <por qué>
- **Consecuencias:** <qué se gana, qué se compromete y reversibilidad>
```
