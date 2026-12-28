# explicar-pr y PRLens

Explica un PR como el paso de un estado del sistema a otro. PRLens es su mapa interactivo. Los archivos son los mismos para Claude Code y Codex.

## Usarla

- Claude Code: `/explicar-pr 132`, o «explicame el PR 132».
- Codex: `$explicar-pr 132`, o lo mismo en palabras.
- Para el mapa, pedí «con mapa». Para ir a un punto, «explicame solo los métodos de propuesta.ts en el PR 132».

## Ver el ejemplo

Desde esta carpeta:

```sh
d=$(mktemp -d) && cp prlens/sitio/* prlens/ejemplo/datos.js "$d" && xdg-open "$d/index.html"
```

## Volver atrás

El historial de git de esta carpeta guarda las versiones publicadas: `git log -- skills/explicar-pr`. Los cambios de cada una están en [CHANGELOG.md](CHANGELOG.md).

Cómo está hecha y cómo extenderla: [referencias/motor.md](referencias/motor.md).
