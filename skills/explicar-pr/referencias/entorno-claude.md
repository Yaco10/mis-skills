# En Claude Code

- Los permisos leen el comando antes de correrlo y rechazan lo que no pueden leer: variables, `cd` hacia afuera, bucles y cadenas con una parte sin permiso. Un comando simple por llamada pasa, o se aprueba una sola vez. Si uno se rechaza por su forma, escribilo simple y repetilo.
- Si hay un conector de Jira, usalo para el issue. Si no, decilo en los límites.
- Con el conector de Atlassian pedí el issue con `getJiraIssue` y `view: "compact"`, que trae descripción y criterios. La vista `evidence` pesa unas seis veces más, porque suma comentarios, subtareas y enlaces. Si hacen falta comentarios, `listJiraIssueComments` con `orderBy: "-created"` y `maxResults: 5`. Nunca las dos cosas.
- Si una salida larga queda guardada en un archivo, buscá ahí lo que necesitás. No la releas entera por partes.
- El gasto de la sesión sale de `node <skill>/herramientas/gasto.cjs claude`.
- Las carpetas de trabajo van en el scratchpad de la sesión.
- Presentación del mapa. Primero dejalo como carpeta local y comprobalo. Después, si hay herramienta de artifacts, publicá los cinco archivos de la carpeta tal como están, con el título del PR.
  - Un artifact nace privado y ahí se queda. No lo compartas ni lo hagas público.
  - Si ya existe uno para ese PR, actualizalo en vez de crear otro. Antes mirá con quién está compartido. Si es público, no lo actualices sin preguntar.
  - Si no hay artifacts, la carpeta local tiene las mismas funciones. Pasá la ruta completa de `index.html`.
- No lances subagentes para explicar un PR salvo que el usuario lo pida.
