# explicar-pr y PRLens

Explica un PR como el paso de un estado del sistema a otro. PRLens es su mapa interactivo. Los archivos son los mismos para Claude Code y Codex.

## Usarla

- Claude Code: `/explicar-pr 45`, o «explicame el PR 45».
- Codex: `$explicar-pr 45`, o lo mismo en palabras.
- Para el mapa, pedí «con mapa». Para ir a un punto, «explicame solo los métodos de reglas.ts en el PR 45».

## Ver el ejemplo

Desde esta carpeta:

```sh
d=$(mktemp -d) && cp prlens/sitio/* prlens/ejemplo/datos.js "$d" && xdg-open "$d/index.html"
```

## Permisos

Los comandos son simples y solo leen el repositorio. Codex los corre dentro del sandbox sin preguntar. Claude Code pregunta la primera vez que usa `node`. Para que no pregunte más, elegí no volver a preguntar o sumá a mano la regla `Bash(node <skill>/herramientas/extraer.cjs:*)`, con la ruta completa. La skill no se da permisos sola.

## Volver atrás

El historial de git de esta carpeta guarda las versiones publicadas: `git log -- skills/explicar-pr`. Los cambios de cada una están en [CHANGELOG.md](CHANGELOG.md).

## Qué guarda

Los hechos de cada PR quedan en `~/.cache/explicar-pr`, para no rehacerlos entre sesiones ni entre agentes. Es local, solo lo lee tu usuario y se puede borrar.

Cómo está hecha y cómo extenderla: [referencias/motor.md](referencias/motor.md).
