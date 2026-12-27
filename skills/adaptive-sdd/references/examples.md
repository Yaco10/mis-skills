# Ejemplos representativos de los 4 niveles — Adaptive SDD

Estos ejemplos muestran cómo clasificar, adaptar el nivel al perfil y producir salidas proporcionales sin burocracia innecesaria.

---

## Ejemplo Nivel 0 — Implementación directa

**Contexto:** Repositorio web con perfil `profesional` (default).  
**Solicitud:** "En el botón de exportar CSV del listado de clientes, agregá el tooltip 'Exportar resultados filtrados' y corregí el typo 'Clintes' en el encabezado."

**Clasificación:**
`SDD: Nivel 0 (perfil: profesional) — cambio visual y de texto, solución convencional, riesgo mínimo y trivialmente reversible.`

**Salida esperada (sin spec ni plan):**
- **Objetivo:** Corregir el typo del encabezado y agregar el tooltip solicitado al botón de exportación CSV.
- **Resultado:** Actualizado `ClientsHeader.tsx` ("Clintes" → "Clientes") y agregado `title`/`aria-label` en `ExportCsvButton.tsx`.
- **Verificaciones realizadas:** `npm run typecheck` y `npm test -- ClientsHeader` en verde.
- **Problemas pendientes:** Ninguno.

---

## Ejemplo Nivel 1 — Mini-spec

**Contexto:** App de gestión con perfil `profesional`.  
**Solicitud:** "Agregá filtro por rango de fechas en el historial de pagos, con default en los últimos 30 días."

**Clasificación:**
`SDD: Nivel 1 (perfil: profesional) — funcionalidad acotada con reglas de comportamiento y casos límite de fechas/zona horaria, sin decisiones arquitectónicas relevantes.`

### Mini-spec: Filtro por rango de fechas en historial de pagos

**Objetivo**
Permitir acotar el historial de pagos por rango de fechas para reducir ruido visual y acelerar consultas habituales.

**Comportamiento esperado**
- Al abrir el historial sin filtros, se consultan los últimos 30 días en zona horaria local del negocio.
- El usuario puede elegir fecha `desde` y `hasta` (ambas inclusivas).
- Si `desde > hasta`, se muestra error de validación inline y no se dispara consulta.
- Si no hay pagos en el rango, se muestra estado vacío con opción para limpiar el filtro.

**Restricciones**
- Mantener la paginación existente sin romper los parámetros actuales de query.

**Criterios de aceptación**
- [ ] Carga inicial muestra pagos de los últimos 30 días.
- [ ] Rango válido filtra pagos incluyendo los extremos `desde` (00:00) y `hasta` (23:59:59) en la zona horaria configurada.
- [ ] `desde > hasta` bloquea el envío y muestra mensaje claro.
- [ ] Limpiar filtro restaura el rango por defecto de 30 días.

**Supuestos y riesgos**
- Se asume zona horaria del negocio (`America/Argentina/Buenos_Aires`); si el proyecto es multi-zona, confirmar antes de cerrar.

*(Sin ambigüedades bloqueantes → el agente implementa directamente y verifica contra los 4 criterios.)*

---

## Ejemplo Nivel 2 — Spec + diseño técnico + slices verticales

**Contexto:** E-commerce con perfil `profesional`.  
**Solicitud:** "Integrá notificaciones automáticas por webhook cuando cambia el estado de un pedido para sincronizar con el sistema de logística externo."

**Clasificación:**
`SDD: Nivel 2 (perfil: profesional) — involucra múltiples componentes, integración externa, reintentos y trade-offs de entrega confiable.`

### Síntesis ejecutiva
- **Qué se construye:** Despacho asíncrono de webhooks firmados ante cambios de estado de pedido, con reintentos exponenciales y registro de intentos.
- **Decisiones clave:** Usar tabla outbox + worker programado en lugar de llamada HTTP síncrona dentro de la transacción del pedido.
- **Supuestos:** El endpoint logístico acepta HMAC-SHA256 en cabecera `X-Signature` e idempotencia vía `X-Event-Id`.
- **Riesgos aceptados:** Latencia eventual de hasta 30 s según cadencia del worker.
- **Verificación:** Tests de integración con endpoint mock (éxito, 500 con reintento, firma inválida, idempotencia).
- **Requiere decisión humana:** Confirmar política de retención de eventos fallidos (dead-letter) tras 5 reintentos.

### Spec resumida (estructura Nivel 2)
- **Problema y objetivo:** Evitar carga manual en logística sin acoplar la confirmación de pedidos a la disponibilidad de un tercero.
- **Alcance:** Incluye eventos `order.confirmed` y `order.cancelled`, firma HMAC, reintentos y panel de fallos. No incluye webhooks configurables por cliente ni múltiples destinos.
- **Diseño técnico:**
  - *Componentes:* `OrderStatusService` (escribe evento en outbox dentro de la misma transacción) → `WebhookOutbox` (persistencia) → `WebhookDispatcher` (firma, envía, aplica backoff, registra estado).
  - *Contratos:* Payload JSON versionado (`v1`) con `event_id`, `type`, `occurred_at`, `order_id`, `status`.
  - *Invariantes:* Ningún cambio de estado falla por caída del proveedor logístico; todo envío lleva `event_id` estable entre reintentos.
- **Alternativas:**
  - *A (HTTP síncrono en el endpoint de estado):* más simple, pero acopla disponibilidad y latencia del tercero a operaciones críticas.
  - *B (Outbox + dispatcher asíncrono):* requiere tabla y job, pero garantiza consistencia transaccional y resiliencia.
- **Decisión propuesta:** Opción B (outbox) por consistencia sin agregar infraestructura de colas externa.

### Plan de implementación (slices verticales)

**Slice 1 — Registrar y despachar `order.confirmed` firmado (camino feliz)**
- *Objetivo:* Lograr entrega end-to-end verificable de un evento confirmado.
- *Comportamiento entregado:* Al confirmar un pedido se persiste el evento en outbox y el dispatcher lo envía firmado con HMAC marcándolo entregado.
- *Componentes afectados:* Migración outbox, hook en confirmación de pedido, dispatcher y test de integración con mock HTTP.
- *Dependencias imprescindibles:* Ninguna.
- *Criterios de aceptación:* Pedido confirmado genera 1 evento; endpoint mock recibe firma válida y marca `delivered`.
- *Estrategia de verificación:* Test de integración de transacción + mock server.

**Slice 2 — Reintentos exponenciales, idempotencia y dead-letter**
- *Objetivo:* Tolerar caídas transitorias sin duplicar ni perder eventos.
- *Comportamiento entregado:* Respuestas 5xx/timeout reprograman con backoff conservando `event_id`; tras 5 fallos pasa a `dead_letter`.
- *Componentes afectados:* Dispatcher, política de backoff, tests de fallo y reintento.
- *Dependencias imprescindibles:* Slice 1.
- *Criterios de aceptación:* 500 transitorio reintenta y entrega al recuperarse; fallo permanente termina en `dead_letter` sin bucle infinito.
- *Estrategia de verificación:* Tests automatizados simulando 500, timeout y recuperación.

**Slice 3 — Soporte para `order.cancelled` y consulta de envíos fallidos**
- *Objetivo:* Completar el alcance funcional y dar visibilidad operativa.
- *Comportamiento entregado:* Cancelaciones emiten webhook y el admin puede ver y reencolar eventos en `dead_letter`.
- *Componentes afectados:* Flujo de cancelación, consulta/acción admin, tests funcionales.
- *Dependencias imprescindibles:* Slice 2.
- *Criterios de aceptación:* Cancelación dispara evento; reencolar desde admin entrega correctamente.
- *Estrategia de verificación:* Test funcional end-to-end del flujo de cancelación y reenvío.

---

## Ejemplo Nivel 3 — SDD formal (con escalado y revisión independiente)

**Contexto:** ERP multi-tenant con perfil `critico` (también sería Nivel 3 en `exploratorio` o `profesional` por tocar aislamiento de datos y migración sensible).  
**Solicitud:** "Migrar el esquema de permisos de roles globales a aislamiento estricto por organización con políticas RLS en PostgreSQL."

**Clasificación:**
`SDD: Nivel 3 (perfil: critico) — afecta autenticación/autorización, aislamiento multi-tenant, integridad de datos y migración difícil de revertir.`

### Síntesis ejecutiva y foco de revisión humana
- **Qué se construye:** Modelo de membresías `(user_id, org_id, role)` y políticas RLS por `org_id` con migración expand/contract sin corte de servicio.
- **Requiere revisión humana directa:**
  - *Requisitos:* Qué ocurre con usuarios históricos pertenecientes a múltiples organizaciones.
  - *Invariantes:* Ninguna consulta con rol `authenticated` puede leer ni mutar filas de otra organización, incluso sin filtro explícito en la app.
  - *Riesgos:* Bloqueo accidental de usuarios legítimos o fuga cross-tenant durante la ventana de transición.
- **Estrategia de rollback:** Migración en 3 fases (expandir columnas/tablas y backfill → activar RLS en modo verificado con feature flag de consulta → retirar columnas antiguas en una fase posterior reversible mediante snapshot previo).
- **Verificación planificada:** Suite de tests RLS con usuarios de 2 organizaciones distintas, revisión independiente de spec e implementación (`review-agent` + `code-security-audit` / `owasp-security-check`), dry-run de migración y rollback sobre copia de staging.
- **Aprobación requerida antes de implementar:** Aprobación humana explícita de las invariantes de aislamiento, el mapeo de usuarios legacy y el plan de rollback.

### Plan en slices verticales (con excepción habilitadora justificada)

- **Habilitador justificado — Migración expand + backfill idempotente de membresías:** *Justificación:* Se requiere poblar `org_memberships` de forma compatible hacia atrás antes de que cualquier consulta o política RLS dependa de ella. Verificación: script de auditoría confirma 0 usuarios activos sin membresía y rollback limpio en staging.
- **Slice 1 — Aislamiento RLS y acceso autenticado sobre clientes de una organización:** Activa RLS en `clients` + resolución de `org_id` en sesión + tests negativos cross-tenant.
- **Slice 2 — Aislamiento RLS sobre pólizas y cotizaciones + verificación de roles por organización:** Extiende políticas y pruebas de permisos (admin vs operador) en los recursos de negocio restantes.
- **Slice 3 — Auditoría independiente, cierre de rutas legacy y verificación de rollback:** Ejecuta `code-security-audit` + `review-agent`, verifica cero bypass por `service_role` indebido y documenta evidencia final.
