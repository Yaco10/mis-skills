# PRLens por dentro

Para corregir o extender la herramienta. Para generar un mapa no hace falta: usá [prlens.md](prlens.md).

PRLens muestra un PR como el paso entre dos estados del sistema, en cuatro niveles de zoom. Es una página estática sin dependencias, servidor ni red.

## Archivos

| Archivo | Responsabilidad |
|---|---|
| `prlens/sitio/index.html` | Página fija y estilos. Sin marcadores para completar |
| `prlens/sitio/contrato.js` | Contrato de datos. Valida `datos.js`, calcula qué existe antes y después, duplica los símbolos mudados y deduce los niveles de arriba. Lo usan el navegador y Node |
| `prlens/sitio/trazado.js` | Posiciones de cajas y recorrido de líneas. No sabe qué es un PR |
| `prlens/sitio/motor.js` | Dibujo, navegación, panel y controles |
| `prlens/armar.cjs` | Junta los hechos con `notas.json` y escribe `datos.js`. Rechaza una nota que quiera cambiar la estructura |
| `prlens/comprobar.cjs` | Comprobación en tres etapas |
| `prlens/ejemplo/` | PR ficticio completo: código de antes y de después, `notas.json`, y un `datos.js` escrito a mano que sirve de control |
| `herramientas/repo.cjs` | Lectura de git, símbolos, firmas, casos de prueba, importaciones |
| `herramientas/llamadas.cjs` | Quién llama a quién, con el verificador de tipos de TypeScript, y lo que no se puede resolver |
| `herramientas/analisis.cjs` | Compara los dos commits y arma los hechos. Lo usan el informe y el mapa |
| `herramientas/extraer.cjs` | Los hechos en texto: `informe`, `ver`, `relaciones`, `tests`, y `json` con todo |
| `herramientas/cuaderno.cjs` | Guarda y lee hechos, interpretaciones y copias de afuera |
| `herramientas/gasto.cjs` | Tokens de la sesión |
| `pruebas/` | `herramientas.cjs` prueba el extractor y el cuaderno, `prlens.cjs` el mapa |

Los hechos van en una sola dirección: git, `analisis.cjs`, `notas.json`, `datos.js`, dibujo. El motor no sabe de dónde salieron los datos, y el análisis solo sabe del mapa que le pide relaciones más lejanas. Para explicar no se guardan ni se imprimen. `armar.cjs` las suma la primera vez.

## Cuaderno

Una carpeta por repositorio, base y head. `hechos.json` lleva un sello con la versión del esquema, la huella de las herramientas, la versión de TypeScript y los dos commits. Si algo no coincide, se rehace. La interpretación y lo externo no se invalidan por la herramienta, porque no dependen de ella, y nunca pasan a otro par de commits. Borrar `~/.cache/explicar-pr` no pierde nada que no se pueda rehacer, salvo interpretaciones.

## Comportamiento

- Niveles: Sistema, Archivos, Métodos y Adentro de una función. Cambiar de nivel conserva el flujo y el paso entre los tres primeros. «Volver a…» recupera el estado anterior. Un nivel sin datos no aparece.
- Momento: Antes, Cambios y Después. El trazado se calcula siempre con la unión de los dos estados, por eso las cajas no se mueven. Los espacios vacíos en Antes son cosas que todavía no existían.
- Color: el estado. Verde nuevo, amarillo cambió, rojo se elimina, violeta se movió, blanco contexto, punteado naranja puede verse afectado. También hay una etiqueta con la palabra.
- Trazo: la clase de relación. Lleno ejecución, raya y punto datos, rayado función recibida como parámetro, punteado importación o contrato. La leyenda muestra solo lo que hay en el nivel y, fuera de un flujo, filtra por tipo.
- Flujos: pasos numerados sobre el mapa, con Anterior, Siguiente, Reproducir y flechas del teclado. En Cambios se recorre el de después y se marcan los pasos nuevos.
- Panel: al tocar una caja muestra primero qué hacía y qué hace. Contrato, efectos, motivo, conceptos y riesgos se despliegan. Siguen las relaciones, los flujos y las referencias al código de cada commit.
- Fuera de un flujo, «Solo lo que cambia» esconde el contexto.
- Si `datos.js` no cumple el contrato, la página muestra la lista de errores en lugar del mapa.

## Qué había y qué es nuevo

Ya estaban en la 1.1: los cuatro niveles, los flujos con reproducción, el trazado sin cruces sobre cajas, la búsqueda, el índice de métodos, la vista de celular y el modo oscuro. Se conservan.

Son de la 2.0: el momento, los estados eliminado y movido, los símbolos mudados, el contexto y lo afectado, los tipos de relación, el antes de cada flujo, los pasos en paralelo, varias funciones en el cuarto nivel, el panel desplegable, los enlaces al código, Volver, los filtros, la deducción de niveles, el extractor, la validación contra git y la página sin marcadores. La tipografía externa se quitó para no depender de internet.

Desde la 2.2 los datos salen del análisis. El contrato 2 y el dibujo no cambiaron, así que los mapas viejos se siguen viendo.

## Requisitos

Node 18 o más y git. TypeScript y Playwright se toman del proyecto analizado si están instalados, o de `--modulos <node_modules>`. Sin TypeScript no hay símbolos de TS y JS. Sin Playwright no se comprueba el dibujo. Las dos cosas se avisan.

## Límites conocidos

- Los símbolos se leen solo de TypeScript, JavaScript y SQL. En otros lenguajes quedan los archivos.
- El SQL se lee con expresiones regulares. SQL armado dentro de un texto no se ve.
- Los alias de importación salen de `paths` en `tsconfig.json`. Los paquetes de un monorepo no se resuelven.
- Las llamadas se resuelven leyendo, con tipos. Quedan sin resolver las funciones recibidas como parámetro, las elegidas al ejecutar y las que dependen de qué clase cumple una interfaz. Se listan aparte.
- No se siguen las llamadas a paquetes, ni las cadenas de llamadas más allá de los archivos del diff y quienes los importan.
- Una función de la base se reconoce por `rpc('nombre')`. Entre funciones SQL la relación es por nombre y queda marcada.
- Los archivos minificados o generados, con líneas de miles de caracteres, no se leen.
- Los traslados se reconocen por nombre. Un símbolo que se muda y se renombra a la vez figura eliminado y nuevo.
- Entre dos cajas hay una sola relación por sentido.
- El nivel Métodos completo con más de 45 cajas obliga a acercar.

## Cambiar algo

1. Editá en `skills/explicar-pr`, dentro del repo mis-skills. El instalador la copia, o la enlaza con `--link-repo`, para todos los agentes.
2. Un campo nuevo se agrega en `CLAVES` de `contrato.js`, se dibuja en `motor.js`, se explica en `contrato.md` y se usa en el ejemplo.
3. Corré las dos baterías, que pueden ir en paralelo: `node pruebas/herramientas.cjs --modulos <proyecto>/node_modules` y `node pruebas/prlens.cjs --modulos <proyecto>/node_modules`.
4. Si cambia la forma de los hechos, subí `ESQUEMA` en `analisis.cjs`. Si un `datos.js` viejo deja de servir, subí `VERSION` en `contrato.js`. Los mapas hechos no se rompen: cada carpeta lleva su copia del motor.
5. Anotalo en `CHANGELOG.md`, subí la versión en `SKILL.md` y hacé un commit.

Si cambiás el código de `ejemplo/antes` o `ejemplo/despues`, cambian sus commits. `node pruebas/repo-ejemplo.cjs` muestra los nuevos.
