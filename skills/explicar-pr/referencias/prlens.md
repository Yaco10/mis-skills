# Armar un mapa de PRLens

La estructura sale del análisis: rutas, estados, líneas, símbolos y relaciones. Vos escribís un solo archivo, `notas.json`, con lo que hay que entender: qué hace cada parte, qué cambió, los flujos y los riesgos. No leas ni cambies el motor.

## Procedimiento

1. `node <skill>/prlens/armar.cjs <carpeta> <base>..<head>`, dentro del repositorio y con el rango que imprime el informe. `<carpeta>` es donde queda el mapa. Sin informe previo, en vez del rango van `--head <commit> --rama-destino <rama>`. Prepara la carpeta y propone cajas con sus ids. Si ya hubo un mapa de esos commits recupera sus notas: revisalas en vez de empezar de cero.
2. Elegí qué entra. La propuesta es un comienzo, ordenado por cuántas relaciones tiene cada símbolo. Sacá lo trivial, sumá lo que haga falta. Todo id del informe del extractor sirve. De 15 a 45 métodos se lee bien.
3. Escribí `<carpeta>/notas.json`. Lo que ya leíste para la explicación alcanza. Lo que falte, con `extraer.cjs ver`.
4. `node <skill>/prlens/armar.cjs <carpeta>`. Junta las notas con la estructura y dice qué corregir y qué cambia pero quedó afuera.
5. `node <skill>/prlens/comprobar.cjs <carpeta> --repo <repo> --capturas <carpeta de capturas>`. Corregí hasta que no quede nada con ✗. Las líneas con · son para mirar.
6. Mirá como mucho dos capturas. Presentalo según tu entorno.
7. Cerrá con dónde está el mapa, qué commits compara, qué etapas corrieron y por qué flujo conviene empezar.

## notas.json

```json
{
 "titulo": "Prestar por un caso de uso", "resumen": "La regla sale de la pantalla.",
 "externos": [{ "id": "persona", "n": "Persona", "lado": "izquierda", "que": "Toca Prestar." }],
 "notas": {
  "prestar.ts": ["Decidía y guardaba.", "Pide y muestra."],
  "prestar.alPrestar": { "antes": "…", "despues": "…", "contrato": "…", "porque": "…" },
  "cliente.buscarSocio": "Trae al socio."
 },
 "relaciones": ["persona>prestar.alPrestar evento"],
 "flujos": [{ "id": "prestar", "t": "Prestar", "que": "Del botón a la base.", "antes": "sin-datos",
   "pasos": [["persona>prestar.alPrestar", "Toca Prestar", "Qué pasa y por qué importa."]] }]
}
```

- `notas`. Lo que tiene nota entra al mapa. Un texto para lo nuevo, lo eliminado y el contexto. Dos, antes y después, para lo que cambió o se movió. Un objeto si suma los campos opcionales de [contrato.md](contrato.md). El archivo de cada símbolo también lleva nota.
- `relaciones`. Las que el análisis encuentra entre cajas del mapa se dibujan solas. Escribí las que faltan, como las de personas y servicios, y corregí las que necesiten una condición: `"a>b | si es socio"`. Con `|?` queda inferida. `quitar` saca una: `["a>b"]`.
- `flujos`. Nunca se generan. El orden sale de tu lectura, con los caminos de falla y cancelación que existan. El formato está en [contrato.md](contrato.md).
- `externos`. `lado: "izquierda"` para quien inicia. El resto va a la derecha.
- Opcionales: `columnas` y `sistema`, listas de `{ "t": título, "rutas": [carpetas] }`, donde `sistema` suma `n` y sus textos. Sin `columnas` hay una por carpeta. `adentro`, `tablas`, `idea`, `riesgos` y `lectura`, como en el contrato. `agregar`, con `archivos` y `metodos` completos, para un lenguaje que el extractor no lee.

Un caso completo, si algo del formato no se entiende: `<skill>/prlens/ejemplo/notas.json`.

## Qué comprueba y qué no

- Estructura: ids, campos, estados, relaciones, pasos, coherencia entre niveles y momentos, textos sin completar y secretos reconocibles.
- Referencias, con `--repo`: que cada archivo y símbolo exista donde dice, con el estado del diff.
- Dibujo, si hay Playwright en el proyecto: que todo se vea en los tres momentos, sin errores, sin líneas encimadas y sin pedir nada de internet.

Ninguna etapa sabe si la explicación es cierta ni si el orden de un flujo es el real. No digas que el mapa está verificado: decí qué etapas pasaron.

## Cuidados

- Sin código fuente, secretos ni datos de clientes. Nombres, rutas y descripciones alcanzan.
- Una relación dice que la llamada está escrita. Solo `traza: true` afirma que se vio al ejecutar.
- `porque` lleva una fuente escrita. Sin fuente, no lo completes.
- Si no pudiste reconstruir cómo era un flujo, poné `"antes": "sin-datos"`.
