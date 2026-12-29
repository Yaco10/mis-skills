# En Codex

- Los comandos de git y node son locales y solo leen. Corren dentro del sandbox, sin pedir permiso, si van de a uno y con los valores escritos. Con la red bloqueada, `gh` y Jira pueden fallar. Pedí permiso si la sesión lo permite. Si no, trabajá con lo que haya en git y decilo en los límites.
- Si hay conector de Jira, pedí solo resumen, estado y descripción. Los comentarios van aparte, los últimos cinco, y una sola vez.
- El gasto sale de `node <skill>/herramientas/gasto.cjs codex`. Toma la sesión modificada más reciente. Si hay varias abiertas, pasale el archivo correcto.
- El cuaderno va en `~/.cache/explicar-pr/`. Si el sandbox no deja escribir ahí usa `/tmp/explicar-pr-<uid>/` y copia lo que ya estuviera guardado.
- No hagas `git fetch` sin permiso. Si falta el head del PR, pedí que lo traigan.
- Las carpetas de trabajo van en `/tmp/prlens-<repo>-<pr>/`, no dentro del repositorio.
- Presentación del mapa. Es una carpeta local que se abre con el navegador, sin servidor ni red. Pasá la ruta completa de `index.html` y el comando `xdg-open <ruta>` en Linux u `open <ruta>` en macOS. Si la app tiene vista previa, abrí ese mismo archivo.
- No publiques el mapa en ningún sitio para poder mostrarlo.
- Guardá el borrador de la explicación en la carpeta de trabajo y medilo con `wc -w` antes de responder. Cada archivo se enlaza una sola vez.
- Si el sandbox impide que `comprobar.cjs` abra Chromium, avisa «Dibujo: sin comprobar». Pedí permiso para correrlo fuera del sandbox. Si no se puede, entregá el mapa diciendo que el dibujo quedó sin comprobar.
