# Contrato de datos.js, versión 2

`datos.js` lo escribe `armar.cjs` a partir de los hechos y de `notas.json`. Al escribir notas, de acá sirven los campos opcionales de las cajas, las relaciones, los flujos y «Adentro de una función». Los ids son los del informe y los que propone `armar.cjs` y no se escriben `id`, `e`, `l`, `lAntes`, `ruta`, `en` ni `enAntes`.

`datos.js` hace una sola cosa: `window.PRLENS = { version: 2, ... }`. Todos los textos aceptan código entre acentos graves. Un campo que no existe en esta página es un error.

## Raíz

| Campo | Qué es |
|---|---|
| `pr` | `titulo`, `resumen`, `base` y `head` (commits), y `repo` opcional (`https://github.com/org/repo`, para enlazar el código) |
| `columnas` | Títulos de columna de `sistema`, `archivos` y `metodos`. Cada caja usa el índice. Los métodos heredan la de su archivo |
| `externos` | Personas, servicios, tablas, memoria del navegador. Aparecen en los tres primeros niveles |
| `sistema`, `archivos`, `metodos` | Las cajas de cada nivel |
| `relaciones` | `metodos`, y opcionalmente `archivos` y `sistema` |
| `flujos` | Recorridos paso a paso |
| `adentro` | Cuarto nivel, una entrada por función |
| `tablas` | Opcional. `tabla`, `e`, `antes`, `despues`, `para` |
| `idea`, `riesgos`, `lectura` | Opcionales. Listas de textos |

## Cajas

Comunes a todas: `id` único en todo el archivo, `n` nombre y `e` estado.

| Estado | Textos obligatorios |
|---|---|
| sin `e` | `que`. Es contexto: no está en el diff |
| `nuevo` | `que` |
| `cambio` | `antes` y `despues` |
| `eliminado` | `que` o `antes` |
| `movido` | `antes` y `despues` |

Opcionales, se muestran al tocar la caja: `cambio` qué cambia, `estable` qué se mantiene, `contrato`, `efectos`, `porque` solo con fuente, `conceptos`, `riesgos`, `sub` bajada, `nAntes` nombre anterior. Aceptan un texto o una lista. `afectado` va solo en cajas sin estado y explica por qué puede comportarse distinto.

- `externos` y `sistema`: `col`. En `externos` puede ser una lista con la columna de cada nivel, `[0, 2, 2]`.
- `archivos`: `col`, `ruta`, `en` (id de `sistema`) y `rutaAntes` si se renombró.
- `metodos`: `en` (id del archivo), `l` línea en el head y `lAntes` línea en la base. Sirve para cualquier símbolo: función, componente, tipo, política, función SQL.

Casos que suelen confundir:

- Un método pasa de un archivo a otro: `en` es el nuevo, `enAntes` el viejo, estado `movido`, o `cambio` si además cambió. Se dibuja en los dos lugares.
- Una función SQL redefinida en una migración nueva: `enAntes` con la migración anterior como archivo de contexto. Si no querés mostrar esa migración, `lAntes: 'ruta/anterior.sql:61'`.
- Un archivo renombrado con el mismo trabajo: `movido` con `rutaAntes`. Sus métodos intactos van sin estado.

## Relaciones

Un texto por relación: `'desde>hacia tipo | nota'`.

- Signo adelante: `+` se agrega, `-` se quita. Hace falta cuando las dos cajas existen antes y después. En los demás casos se deduce.
- Tipo, `llama` si no se pone: `llama`, `red` (otro servicio), `navega` (otra pantalla), `evento` (un toque, un despacho al estado), `lee`, `escribe`, `recibe` (recibe la función como parámetro), `importa`, `implementa`.
- La nota dice la condición: `'m-a>m-b | si es PAS'`. Con `|?` queda marcada como inferida: `'m-a>m-b |? registro dinámico'`.
- Va una por par y sentido. Las respuestas no son relaciones: son pasos con `r`.

Las de `archivos` y `sistema` se deducen de las de métodos. Agregá a mano solo las que no surgen de ahí, como una importación sin llamada, o las que necesitan otra nota.

## Flujos

```js
{ id: 'enviar', t: 'Enviar', que: 'Del botón a la base.',
  antes: 'no-existia',
  pasos: [['m-a>m-b', 'Etiqueta corta', 'Qué pasa y por qué importa.'],
          ['m-b>m-a', 'Responde ok', 'Vuelve la fecha.', 'r']] }
```

- `antes` es obligatorio: una lista de pasos, `'igual'`, `'no-existia'` o `'sin-datos'`.
- `pasos` puede ser `'eliminado'` si el flujo desaparece. Entonces `antes` lleva los pasos.
- Cuarto elemento: `'r'` es una respuesta, `'par'` corre en paralelo. Se combinan: `'r par'`.
- Cada paso va entre métodos o externos y necesita su relación en ese momento. Un paso adentro del mismo método se escribe `'m-a>m-a'`.
- `traza: true` solo si el orden se observó al ejecutar.

## Adentro de una función

```js
{ de: 'm-guardar', titulo: 'guardar()', columnas: ['Controles', 'Escritura', 'Respuesta'],
  pasos: [{ id: 'g-1', n: '¿Es propia?', col: 0, l: 40, e: 'nuevo', que: '...' }],
  sigue: ['g-1>g-2 | sí', 'g-1>g-3 | no'],
  flujos: [/* igual que arriba, entre ids de pasos */] }
```

`sigue` usa el formato de las relaciones. La nota se ve sobre la línea, así que conviene que sea una o dos palabras. Reservá este nivel para las funciones donde el orden o las decisiones importan.
