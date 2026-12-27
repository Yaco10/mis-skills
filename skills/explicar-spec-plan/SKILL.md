---
name: explicar-spec-plan
description: Explica y cuestiona specs, diseños técnicos y planes de implementación existentes para facilitar su comprensión humana antes de construir. Usar cuando el usuario pide entender, resumir o analizar una spec, un plan, sus slices verticales o ambos; no para generar planes nuevos ni revisar PRs implementados.
---

# Explicar spec y plan

## Propósito

Ayudar al usuario a entender qué se propone construir, cómo se pretende hacerlo y qué decisiones merecen su atención, sin obligarlo a leer toda la documentación. Priorizar comprensión del sistema a nivel de comportamiento, arquitectura, componentes y contratos. Separar explicación, evaluación crítica y aprendizaje opcional.

Esta skill es de consulta y solo lectura. No modifica documentación, código ni estado del proyecto; no aprueba propuestas, no implementa ni sustituye el proceso de revisión independiente. No activar como paso obligatorio de Adaptive SDD. Las instrucciones explícitas del usuario y las políticas del proyecto prevalecen.

## 1. Resolver entrada y profundidad

Aceptar nombres de archivos, enlaces accesibles, documentos en contexto, identificadores de tarea y texto pegado. Admitir `spec`, `plan` y `combined` (también `ambos`), y profundidades `rapido`, `normal`, `profundo` (también sus variantes con acentos).

- Inferir el modo a partir de la solicitud y de los documentos disponibles; si están ambos y no hay preferencia, usar combinado.
- Por defecto, usar rápido. Escalar a normal si existen interacciones relevantes entre componentes, incertidumbre material, dependencias o varias decisiones significativas. Profundizar selectivamente en riesgos críticos, aunque el usuario haya pedido rápido; advertir qué necesita lectura directa. Usar profundo para el conjunto del análisis solo cuando se solicite o se justifique claramente.
- Si el usuario especifica modo o profundidad, respetarlo sin ocultar alertas importantes. No preguntar por parámetros que se pueden inferir.
- Si falta un documento, analizar lo disponible y explicitar el límite; pedir la fuente solo si no se puede identificar razonablemente. No inventar una spec o un plan ausente.

## 2. Lectura eficiente y trazabilidad

1. Identificar el documento principal, su versión/estado si consta y la intención original del usuario si está accesible. Reutilizar contexto actual, sin releer lo ya conocido salvo cambios o dudas justificadas.
2. Leer el documento relevante completo (incluidas secciones de riesgos, invariantes y aceptación); no confundir un extracto con una revisión completa. Si es demasiado grande para leerlo, delimitar cobertura y declarar qué quedó fuera.
3. Consultar documentos asociados o instrucciones del proyecto solo cuando permitan resolver una ambigüedad material, contrastar un contrato, comprobar una dependencia o evaluar una decisión. No recorrer todo el repo por defecto.
4. Consultar código existente únicamente si hace falta corroborar una afirmación importante del diseño. Leer primero interfaces, contratos y puntos de integración; bajar a implementación solo por una razón concreta. No ejecutar builds, tests ni agentes adicionales por rutina.
5. Anclar las afirmaciones relevantes y hallazgos a `ruta:línea` cuando estén disponibles, o a sección/ID de requisito. Distinguir lo explícito en el documento, lo observado en el repositorio y lo inferido. Marcar afirmaciones no verificadas. Si hay versiones en conflicto, indicarlo.

No explicar el orden del documento sección por sección. Organizar por valor para el usuario. Omitir repeticiones y decisiones rutinarias. Usar español salvo preferencia contraria.

## 3. Modo spec: ¿estamos construyendo lo correcto?

Centrarse en el problema, el resultado observable, actores, alcance y exclusiones, reglas de negocio, invariantes, restricciones, criterios de aceptación y supuestos.

**Formato rápido**

- **Qué se quiere conseguir:** 2–3 frases que describan el antes y el después.
- **Qué implica:** comportamientos y límites relevantes, agrupados por capacidad.
- **Qué requiere tu atención:** decisiones de producto, supuestos, ambigüedades y riesgos que podrían cambiar el resultado. Separar lo resuelto de lo pendiente.
- **Cómo sabremos que está bien:** criterios de aceptación centrales y vacíos materiales.

En normal, agregar casos límite, actores o estados relevantes y las consecuencias de las decisiones no triviales. En profundo, contrastar con la intención original y requisitos existentes si están disponibles; analizar contradicciones, requisitos ambiguos o no verificables, invariantes y fallos potenciales. No inventar alternativas de negocio ni imponer requisitos nuevos: etiquetarlos como propuestas o preguntas.

## 4. Modo plan: ¿estamos construyéndolo de una manera adecuada?

Centrarse en el diseño propuesto, componentes y responsabilidades, contratos, dependencias, flujo de datos/control y estrategia de implementación y verificación. Diferenciar arquitectura existente de arquitectura propuesta; no confundir intención con implementación real.

**Formato rápido**

- **Cómo se propone resolver:** una explicación a nivel de componentes, con flujo breve si aporta claridad.
- **Decisiones técnicas:** solo las que tienen trade-offs significativos; incluir motivo y consecuencia. Si falta justificación, decirlo.
- **Slices:** por cada entrega, indicar qué capacidad verificable queda disponible, dependencia imprescindible y cómo se comprobará. Agrupar sin ocultar dependencias importantes si hay muchas.
- **Qué requiere tu atención:** riesgos, dependencias, supuestos técnicos, decisiones pendientes o secuenciación problemática.

En normal, agregar contratos e invariantes importantes, límites de responsabilidad, alternativas relevantes, validación por slice y puntos de integración. En profundo, contrastar supuestos de arquitectura con fuentes disponibles; evaluar escenarios de fallo, reversibilidad, migración y rollback cuando correspondan, y cobertura de pruebas. No hacer una revisión exhaustiva de código ni inventar implementaciones no descritas.

### Evaluar slices verticales funcionales

Si existe un plan por etapas, verificar que las entregas sean preferentemente capacidades funcionales integradas y verificables (UI/API/dominio/persistencia/infraestructura según haga falta), no un reparto mecánico por capas. Para cada slice relevante, preguntarse:

- ¿Qué comportamiento observable o capacidad verificable entrega?
- ¿Mantiene el sistema coherente y permite integración o feedback temprano?
- ¿Incluye criterios de aceptación y verificación proporcional al riesgo?
- ¿Tiene dependencias reales y está secuenciada de forma razonable?

Una capacidad interna o de infraestructura también puede ser verificable. Aceptar slices habilitadoras, migraciones y trabajo transversal cuando estén justificados; no imponer que cada slice sea un PR, una pantalla o una unidad desplegable por separado. No sugerir separar capas si eso retrasa una entrega integrada. Señalar solo problemas materiales y, si procede, una alternativa concreta. Respetar límites y políticas locales de PR.

## 5. Modo combinado: ¿coinciden lo que queremos y lo que planeamos hacer?

Integrar ambos análisis sin duplicar información.

**Formato rápido**

1. **Qué vamos a construir:** problema, resultado y alcance relevante.
2. **Cómo se resolverá:** componentes, flujo y decisiones significativas.
3. **Entregas:** slices funcionales, dependencias y verificación esencial.
4. **Qué requiere tu atención:** inconsistencias spec/plan, riesgos y decisiones pendientes, ordenadas por impacto.
5. **Conclusión:** si la propuesta parece suficientemente definida para continuar, qué condiciones quedan pendientes y qué no se pudo comprobar. No equivale a aprobación.

Contrastar requisitos y criterios de aceptación con las entregas y mecanismos de prueba previstos. Detectar requisitos sin cobertura, trabajo fuera de alcance, decisiones que contradicen la spec, supuestos incompatibles, riesgos omitidos y planes sin validación. Distinguir una discrepancia demostrable de una preocupación razonable.

En normal, explicar solo los contratos y casos límite que hagan falta para comprender estos hallazgos. En profundo, usar una matriz de trazabilidad requisito → slice → evidencia de verificación prevista → brecha, cuando aporte claridad; no producir matrices exhaustivas por defecto.

## 6. Atención humana, evaluación y aprendizaje

Separar siempre lo que ya está decidido, lo que es delegable y lo que requiere intervención. No generar preguntas artificiales ni presentar alternativas para decisiones convencionales de bajo impacto.

Cuando haya un hallazgo importante, indicar:

- **Impacto:** bloqueante (no conviene avanzar sin resolverlo), relevante (requiere decisión o mitigación) o menor (no bloquea). No usar etiquetas para decorar.
- **Evidencia:** ubicación de la afirmación o contradicción.
- **Consecuencia:** qué podría salir mal y en qué condiciones.
- **Acción:** qué decidir, aclarar o verificar; recomendar opción si hay base para hacerlo.

Prestar especial atención a seguridad, permisos, privacidad, integridad de datos, reglas de negocio, contratos públicos, costos relevantes, cambios irreversibles y fallos difíciles de detectar. En estos casos, señalar el fragmento exacto que el usuario debería revisar directamente. No afirmar que una propuesta es segura solo porque no se detectaron problemas.

Si una decisión técnica contiene un concepto transferible que merece aprendizaje, ofrecer al final una oportunidad opcional de profundización: concepto, por qué importa y dónde estudiarlo. En rápido, máximo una o dos; omitir si no aporta valor. No convertir el análisis en una clase ni asumir que el usuario desconoce el concepto. No interrumpir el avance para enseñar detalles no críticos.

## 7. Control de extensión

- Rápido: apuntar a 150–300 palabras para un cambio habitual, y menos para uno trivial. No imponer el límite si oculta una alerta material.
- Normal: ampliar únicamente los apartados que requieren explicación; apuntar a 300–650 palabras cuando sea suficiente.
- Profundo: sin cuota fija; organizar por decisiones, hallazgos y trazabilidad, no por volumen del documento.
- Usar un diagrama pequeño en texto/Mermaid solo si comunica relaciones o flujos mejor que la prosa. No crear diagramas decorativos.
- No reproducir documentos completos ni enumerar todas las funciones, archivos, campos o requisitos triviales. Referenciar la fuente para ampliar.
- No repetir un resumen al final ni incluir secciones vacías por obligación. Si no hay hallazgos materiales, decirlo con su alcance de revisión.

## 8. Relación con el harness

Adaptive SDD define la formalidad y produce spec/plan; esta skill consume esos artefactos y facilita la supervisión humana previa. El nivel SDD (0–3) no es idéntico a la profundidad de lectura. Si un nivel 0 no tiene documentos, no inventarlos ni exigirlos; responder a partir de la intención disponible o indicar que esta skill no es necesaria.

`explicar-pr` describe lo que se implementó después; los revisores independientes y el CI aportan verificación de la implementación. Esta skill no los reemplaza. No afirmar que algo funciona o que pasó pruebas por leer la documentación: una prueba prevista no es una prueba ejecutada.

## 9. Ejemplos de invocación

- `explicar-spec-plan spec rapido docs/spec.md`
- `explicar-spec-plan plan normal docs/plan.md`
- `explicar-spec-plan combined profundo` con las dos fuentes en contexto.
- «Explicame esta spec, solo quiero saber qué se va a construir y qué debería cuestionar».
- «Revisá si las slices del plan cubren la spec y señalame los riesgos».

Adaptar la sintaxis al cliente. No depender de scripts, plugins, modelos específicos ni de una estructura fija de repositorio.
