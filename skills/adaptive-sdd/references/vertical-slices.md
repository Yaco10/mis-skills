# Planificación mediante slices verticales funcionales

Siempre que exista un plan de implementación, organizarlo prioritariamente por **slices verticales funcionales**.

## Qué es una slice vertical

Una slice vertical entrega un **comportamiento completo, acotado, integrado y verificable** del sistema. Atraviesa únicamente las capas necesarias para ese comportamiento (interfaz, API, dominio, persistencia, infraestructura, pruebas).

> **Regla clave:** no confundir una slice con una capa técnica. Tampoco hace falta que tenga UI: una API, un job, una capacidad de infraestructura o un mecanismo interno verificable es una slice válida.

### Anti-patrón (plan horizontal — evitar por defecto)

- Slice 1: crear todas las tablas.
- Slice 2: implementar todo el backend.
- Slice 3: implementar todo el frontend.
- Slice 4: escribir todos los tests.

*Por qué evitarlo:* retrasa la integración real, oculta desajustes de contrato hasta el final y posterga el feedback verificable.

### Patrón recomendado (slices verticales)

Ejemplo para un sistema de gestión de cotizaciones:

- **Slice 1:** crear y persistir una cotización mínima desde la interfaz (incluye esquema mínimo, endpoint/acción, formulario mínimo y prueba de integración).
- **Slice 2:** consultar y visualizar cotizaciones existentes.
- **Slice 3:** editar cotizaciones aplicando las validaciones correspondientes.
- **Slice 4:** generar y descargar una cotización en PDF.
- **Slice 5:** incorporar el flujo de aprobación.

## Propiedades de una buena slice

1. Tiene un objetivo funcional identificable.
2. Produce un comportamiento observable o verificable.
3. Puede integrarse sin esperar innecesariamente a otras slices.
4. Mantiene el sistema en un estado coherente tras aplicarse.
5. Incluye sus propias pruebas relevantes.
6. Tiene un alcance razonable para implementar y revisar.
7. Reduce riesgos de integración de forma temprana.
8. Permite obtener feedback temprano.

## Excepciones habilitadoras justificadas

Se permite una tarea horizontal o habilitadora cuando exista una razón técnica válida:

- Refactorizaciones previas necesarias para desacoplar un punto de cambio.
- Migraciones de esquema o datos con compatibilidad expand/contract.
- Infraestructura base o pipelines compartidos.
- Pruebas de concepto (spikes/PoCs) para reducir incertidumbre técnica.
- Cambios transversales (observabilidad, auth middleware, logging estructurado).
- Preparación de dependencias imprescindibles.

**Condición obligatoria:** justificar en 1–2 líneas por qué no resulta conveniente embeberlo dentro de la primera slice vertical. Nunca convertir las excepciones en el modo habitual de planificar.

## Formato estándar de cada slice

```markdown
### Slice N — <Nombre funcional>
- **Objetivo:** <qué capacidad o valor entrega>
- **Comportamiento entregado:** <qué funciona de extremo a extremo al terminar>
- **Componentes afectados:** <módulos/capas a alto nivel — no listar cada archivo o función salvo necesidad clave>
- **Dependencias imprescindibles:** <ninguna | Slice M / contrato externo>
- **Criterios de aceptación:**
  - [ ] <condición verificable 1>
  - [ ] <condición verificable 2>
- **Estrategia de verificación:** <tests unitarios/integración/manuales concretos>
- **Riesgos particulares:** <omitir si no hay riesgos específicos>
```

## Relación entre slices y Pull Requests

Una slice puede corresponder a un PR cuando facilita la revisión, pero no es obligatorio forzar una equivalencia 1:1. Respetar siempre la política de PR y ramas de cada repositorio.
