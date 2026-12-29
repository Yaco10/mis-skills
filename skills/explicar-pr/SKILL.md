---
name: explicar-pr
description: "Trigger: explicame este PR, explicar PR, entender PR, leer PR, resumen de PR para revisar, qué cambió en este archivo o método. Explica un PR en español como el paso de un estado del sistema a otro: qué responsabilidades tenían los archivos y métodos antes y cuáles tienen después, decisiones, riesgos, orden de lectura y qué conviene recordar. También arma PRLens, un mapa interactivo del PR con antes, después y cambios: graficar archivos, métodos y flujos."
license: Apache-2.0
metadata:
  author: yaco
  version: "2.3"
---

# Explicar un PR

Quien pregunta construye el sistema con agentes y se está formando como ingeniero. No quiere memorizar código. Quiere recuperar lo que ya sabía, entender qué cambió, poder cuestionarlo y quedarse con un modelo mental al día. Buscá la mayor utilidad por palabra, no la mayor cantidad de información.

Es solo lectura. No comentes en el PR, no hagas push, no cambies código ni cambies de rama. Todo se lee con `git show <commit>:<ruta>`. Lo único que se escribe es el cuaderno, en la caché del usuario y fuera del repositorio.

`<skill>` es la carpeta de este archivo. Leé primero la referencia de tu entorno, que es corta: `<skill>/referencias/entorno-claude.md` en Claude Code, `<skill>/referencias/entorno-codex.md` en Codex.

## Pasos

1. Pedí la descripción del PR con su head y su rama destino. El head es el del PR, no el de tu rama local.
2. Corré el informe, dentro del repositorio: `node <skill>/herramientas/extraer.cjs informe --head <commit> --rama-destino <rama>`. La rama destino es a la que se integra el PR, por ejemplo `origin/main`. No hay carpeta de salida: todo sale por la terminal. No calcules antes la base, los commits ni los archivos.
3. ¿Es mecánico? Lo es si no cambia ninguna responsabilidad, contrato, regla ni flujo: mudar o renombrar sin tocar el contenido, textos, formato, versiones menores. Si lo es, contestá en hasta 250 palabras, sin secciones ni tablas: dónde estamos, qué se movió, por qué, el único riesgo que importe si lo hay y una idea para recordar. Ofrecé profundizar y terminá ahí, aunque toque una carpeta delicada.
4. Si no lo es, leé `<skill>/referencias/explicacion.md`. Dice cuánto profundizar, dónde buscar el porqué y qué escribir.
5. Leé el código que haga falta para entender el comportamiento, con `ver`. Sumá issue, CI, spec o plan si existen.
6. Escribí.

Si piden solo un nivel, un archivo o un método, respondé eso y nada más.

## Qué da la herramienta y qué hay que leer

| Pregunta | De dónde sale |
|---|---|
| Base, head, si ya se integró, si el destino avanzó y sobre qué archivos | `informe` |
| Qué archivos y símbolos cambian, dónde, qué entra y sale de cada firma o contrato | `informe` |
| Quién usa desde afuera lo que cambia | `informe`. Completo, con `relaciones` |
| Qué usa un símbolo y qué llamada no se puede resolver leyendo | `relaciones` |
| Qué casos de prueba se agregan, cambian o se van | `tests` |
| Qué hace el código, con qué condiciones, efectos y errores | Leerlo, con `ver` |
| De qué se ocupa un archivo o un símbolo, y si eso cambió | Leerlo |
| Qué promete un contrato más allá de sus tipos | Leer quién lo cumple y quién lo usa |
| Qué puede salir mal | Leer lo que cambia y a quien lo llama |
| Por qué se hizo así | PR, spec, issue. Nunca el código solo |

Lo de la herramienta no se vuelve a buscar con `git diff`, `git log` ni `grep`. Lo demás no sale de la herramienta: abrí todo el código que necesites, también el que no cambió. Una explicación con el código sin leer no sirve.

## Consultas

El informe imprime los comandos armados. Se copian cambiando solo los ids.

- `ver <base>..<head> <id> [<id> …]`. El código, con lo quitado en su lugar. Pedí juntos los que vayas a leer. Con el id de un archivo sale lo que cambia en él con pocas líneas alrededor, y reemplaza a su `git diff`. Con el id de un símbolo sale entero, para entender cómo trabaja.
- Algo que no cambió: `ver <base>..<head> <ruta>:<símbolo>`. Un archivo entero: `git show <head>:<ruta>`.
- `relaciones <base>..<head> <id> …` y `tests <base>..<head> [<id de archivo> …]`.

Un comando por llamada, con los valores escritos. Sin variables de shell, `cd`, bucles ni varios comandos encadenados: los permisos los rechazan. Para leer varias cosas a la vez, varias llamadas en el mismo mensaje.

Si una consulta falla, el mensaje dice qué faltó y sugiere ids parecidos. Corregí y repetí una vez. Si vuelve a fallar, leé esa parte con `git show` o `git diff <base> <head> -- <ruta>` y seguí. No leas el código de las herramientas.

## Leer lo justo

Cada lectura se paga una vez al entrar y otra, más barata, en cada llamada que sigue. Antes de abrir algo, sabé qué pregunta te contesta.

- Archivo que cambia de responsabilidad. Completo en el head. Las líneas cambiadas no alcanzan para decir de qué se ocupa.
- Tests. Abrí el cuerpo solo de los que vas a citar como prueba.
- Spec, plan y casos de uso. `git diff -U0`. Una sección completa solo si el diff no se entiende sin ella.
- Issue. Descripción y criterios en la vista más liviana. Los comentarios, aparte, una sola vez, los últimos cinco, y solo si falta un porqué.
- CI. El resultado de cada control. El registro, filtrado, solo si algo falló o si vas a citar un número.

Lo que toca permisos, dinero, datos persistentes o concurrencia se lee entero aunque sea largo: la función, la política o la migración que cambia, y las que llama.

Si preguntan cuánto gastaste, no estimes: corré `node <skill>/herramientas/gasto.cjs` con `claude` o `codex`.

## Cuaderno

El extractor guarda los hechos en una carpeta propia de esos dos commits, y el informe dice qué hay de antes. No hace falta tocarla para explicar.

- Hechos. Se rehacen solos si cambian los commits o la herramienta.
- Interpretación. Conclusiones de un agente anterior: `node <skill>/herramientas/cuaderno.cjs leer <carpeta> interpretacion`. Es un punto de partida. Confirmá en el código lo que vayas a afirmar.
- Externo. Copia fechada de algo de afuera. Sirve para lo que no cambia. Estado del PR, CI y aprobaciones se consultan siempre de nuevo.

Guardá la interpretación solo si el trabajo sigue después de esta respuesta, porque pidieron el mapa o van a retomar el PR en otra sesión: `node <skill>/herramientas/cuaderno.cjs guardar <carpeta> interpretacion --autor <agente>`, con el texto por la entrada estándar. Hasta 300 palabras, sin repetir hechos del informe, secretos ni datos de clientes.

## Evidencia

- Los hechos del extractor salen de leer el código, no de ejecutarlo. «Llama» quiere decir que está escrito, no que pasó ni en qué orden.
- «Posible» y «a través de» son relaciones por contrato: no se sabe qué implementación corre. Lo que figura sin resolver se resuelve leyendo o se dice.
- Una referencia `ruta:línea` es evidencia y no necesita etiqueta. Varias frases seguidas con el mismo apoyo llevan una sola. Las líneas son del head. Para el código anterior escribí `antes ruta:línea`.
- Sin referencia, etiquetá: medido (lo ejecutaste o lo contaste), inferido (lo deducís de evidencia), supuesto (no hay evidencia).
- El motivo de una decisión sale de una fuente. Si no aparece, escribí «no documentado» y quién podría confirmarlo. No lo completes con un motivo razonable.
- Una alternativa que se te ocurre a vos es hipotética. Solo decí que se descartó si alguien lo escribió.
- Separá lo que afirma la descripción del PR de lo que hace el código. Marcá las diferencias.
- Que un archivo importe a otro no prueba que lo llame. Que el CI pase no prueba que no haya errores.
- Si la rama destino avanzó después de la base, decí que el análisis no cubre la integración con esos cambios.

## PRLens, el mapa interactivo

Complementa el texto: sirve para navegar, no para repetir la explicación.

| Situación | Acción |
|---|---|
| Piden graficar, un mapa, un diagrama interactivo o ver cómo se llaman las cosas | Hacelo |
| PR de riesgo alto o que mueve responsabilidades entre varias capas, sin pedido | Ofrecelo en una línea, avisando que gasta más tokens |
| Un flujo sencillo | Un diagrama de texto en la respuesta |
| PR chico | No lo ofrezcas |

Solo si vas a armarlo, leé `<skill>/referencias/prlens.md`. Para una explicación no hace falta nada del mapa. Usa los mismos hechos y la misma interpretación, aunque la explicación sea de otra sesión.
