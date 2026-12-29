# Cambios

## 2.3, 2026-12-29

Las herramientas reemplazan trabajo en vez de sumarse. En una comparación, el agente corría el extractor y después volvía a buscar a mano casi lo mismo.

- El informe trae solo la estructura: qué cambia, dónde, qué entra y sale de cada firma, y quién lo usa desde afuera. Lo demás se pide con `ver`, `relaciones` y `tests`.
- Cada símbolo sale con su id completo, y el informe imprime los comandos armados. Un nombre escrito de otra forma también se encuentra si no hay dudas. Si las hay, sugiere.
- `extraer.cjs informe --head <commit> --rama-destino <rama>` reemplaza a tres argumentos sin nombre, donde «destino» se confundía con una carpeta de salida. Las consultas usan `<base>..<head>`. `armar.cjs` recibe lo mismo.
- `ver` acepta un archivo y pesa menos que su `git diff`. Por símbolo lo muestra entero, con el comentario de arriba, y resume lo igual si es muy largo. También lee símbolos de archivos que el PR no toca.
- Las relaciones que solo usa el mapa se calculan al armarlo.
- `SKILL.md` dice qué da la herramienta y qué hay que leer, qué hacer si una consulta falla y cómo escribir comandos que los permisos aceptan.
- La referencia de explicación pide las condiciones, fallas y efectos de cada cambio, que se leían y se perdían al resumir.
- La interpretación se guarda solo si el trabajo sigue después.

## 2.2, 2026-12-28

- El extractor entrega firmas antes y después, miembros de contratos que entran o salen, tests agregados, cambiados, renombrados y eliminados, y quién llama a quién con tipos. Lo que no puede resolver lo dice.
- El mapa se arma solo. El agente escribe `notas.json` con explicaciones y flujos, y ya no copia rutas, líneas, estados ni relaciones. El dibujo y el contrato 2 no cambian.
- Cuaderno por par de commits: los hechos se calculan una vez y sirven para la explicación y el mapa, en otra sesión u otro agente. Separa hechos, interpretaciones y copias de afuera.
- `extraer.cjs --ver` muestra un símbolo con lo que se le quitó intercalado, para no leer el archivo dos veces.
- Las herramientas y las pruebas corren dentro del sandbox de Codex, que no deja cerrar la entrada de un proceso hijo.
- Un PR ya integrado se reconoce solo, sin buscar el merge a mano.
- `SKILL.md` quedó con la orquestación. Lo que solo hace falta en un PR no mecánico pasó a `referencias/explicacion.md`.
- `herramientas/` y `pruebas/` salieron de `prlens/`, porque la explicación las usa sin el mapa.

## 2.1, 2026-12-27

- Reglas para leer lo justo: cada fuente dice qué parte abrir y cuándo. El código crítico se sigue leyendo entero.
- El archivo anterior completo ya no se lee siempre. Alcanza con el actual y el diff sin contexto.
- El issue se pide una vez, en su vista liviana, y los comentarios aparte solo si falta un porqué.
- `prlens/gasto.cjs` dice cuántos tokens lleva la sesión, en Claude Code y Codex.

## 2.0, 2026-12-27

- La explicación compara el sistema antes y después del PR: archivos, símbolos y flujos. Cierra con el modelo mental.
- La profundidad se decide por sección. Un PR mecánico se explica en hasta 250 palabras.
- La base es el ancestro común, no el `origin/main` del momento.
- Extractor mecánico de archivos, símbolos, traslados y consumidores.
- PRLens con Antes, Cambios y Después, contrato de datos 2, comprobación contra git y ejemplo portable.
- Una sola carpeta para Claude Code y Codex.

## 1.1, 2026-12-27

- Primer mapa interactivo. Solo en Claude Code.

## 1.0, 2026-12-20

- Primera versión.
