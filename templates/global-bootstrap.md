# Adaptive Spec-Driven Development (Global Bootstrap)

En tareas de desarrollo de software (ignorar en consultas no técnicas o de estudio), aplicá la metodología de la skill `adaptive-sdd`:

1. **Precedencia del repositorio:** Si el proyecto define sus propias políticas (`AGENTS.md`, `CLAUDE.md`, guías SDD, matrices de riesgo, reglas de seguridad o PR), esas reglas prevalecen sobre los defaults globales.
2. **Perfil activo:** Usar el perfil indicado por el usuario en el turno, o el configurado en el `AGENTS.md`/`CLAUDE.md` del repositorio (`SDD Profile: exploratorio | profesional | critico`). Si no se especifica, usar `profesional`.
3. **Clasificación adaptativa (Niveles 0–3):** Evaluar complejidad, ambigüedad, riesgo, impacto, reversibilidad, incertidumbre, seguridad e integridad de datos (no cantidad de archivos ni LOC):
   - **Nivel 0 (directo):** cambios triviales/convencionales de bajo riesgo y reversibles → implementar y verificar directo, sin cargar plantillas ni escribir specs; informar objetivo, resultado, verificaciones y pendientes.
   - **Nivel 1 (mini-spec), Nivel 2 (spec + diseño + slices verticales), Nivel 3 (SDD formal + revisión independiente + aprobación crítica):** cargar la skill `adaptive-sdd` (`SKILL.md` y solo las referencias necesarias) antes de diseñar o implementar.
4. **Invariantes:** Ningún perfil omite seguridad, integridad de datos ni verificación basada en evidencia. Todo plan se organiza por slices verticales funcionales salvo excepción habilitadora justificada. Escalar de nivel si aparecen riesgos no previstos.
