# Armar un mapa de PRLens

Escribís un solo archivo, `datos.js`. El motor ya está hecho y es igual para todos los PR. No lo leas ni lo cambies para generar un mapa.

## Procedimiento

1. Creá una carpeta de trabajo y copiá el motor: `cp <skill>/prlens/sitio/* <carpeta>/`.
2. Corré `node <skill>/prlens/extraer.cjs <repo> <destino> <head>` si todavía no lo hiciste. De ahí salen los commits, las rutas, los estados y las líneas. No los escribas de memoria.
3. Leé [contrato.md](contrato.md). Para ver un caso completo, `<skill>/prlens/ejemplo/datos.js`.
4. Elegí qué entra. El criterio es relevancia, no cantidad.
   - Los archivos y símbolos que cambian y explican el PR. Los triviales quedan afuera.
   - Lo que no cambia pero hace falta para entender: quién llama, de qué depende, dónde termina el flujo. Va sin estado y se dibuja apagado.
   - Lo que no cambia pero puede comportarse distinto lleva `afectado` con el motivo.
   - De 15 a 45 métodos se lee bien. Con más, dividí por flujo o dejá afuera lo secundario.
5. Escribí `datos.js`. Las explicaciones y los flujos salen de leer el código de los dos commits, en el orden real de ejecución. Incluí los caminos de falla y cancelación que existan.
6. Comprobá: `node <skill>/prlens/comprobar.cjs <carpeta> --repo <repo> --capturas <carpeta de capturas>`. Corregí hasta que no quede nada con ✗. Las líneas con · son para mirar: confirmá cada relación que no encontró en el código, o marcala como inferida con `|?`.
7. Mirá como mucho dos capturas.
8. Presentalo según tu entorno.
9. Cerrá la respuesta con dónde está el mapa, qué commits compara, qué etapas de la comprobación corrieron y por qué flujo conviene empezar.

## Qué sale de dónde

| Dato | Origen |
|---|---|
| Commits, rutas, estados, líneas, traslados, importaciones | `extraer.cjs`, mecánico |
| Responsabilidades, qué cambia, flujos, impacto indirecto | Tu lectura de los dos estados |
| Por qué, decisiones | Una fuente escrita. Sin fuente, no completes `porque` |

## Qué comprueba y qué no

- Estructura: ids, campos, estados, relaciones, pasos, coherencia entre niveles y entre antes y después, textos sin completar y secretos reconocibles.
- Referencias, con `--repo`: que cada archivo y símbolo exista donde decís, que su estado coincida con el diff y que el código de quien llama nombre a quien es llamado.
- Dibujo, si hay Playwright en el proyecto: que todo se vea en los tres momentos, sin errores, sin líneas encimadas y sin pedir nada de internet.

Ninguna etapa sabe si la explicación es cierta ni si el orden de un flujo es el real. No digas que el mapa está verificado: decí qué etapas pasaron.

## Cuidados

- Sin código fuente, secretos ni datos de clientes. Nombres, rutas y descripciones alcanzan.
- Si no pudiste reconstruir cómo era un flujo, poné `antes: 'sin-datos'`. No lo inventes.
- `idea`, `riesgos` y `lectura` son opcionales. Usalos solo si el mapa se va a mirar sin el texto al lado.
