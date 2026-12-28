---
name: explicar-pr
description: "Trigger: explicame este PR, explicar PR, entender PR, leer PR, resumen de PR para revisar, qué cambió en este archivo o método. Explica un PR en español como el paso de un estado del sistema a otro: qué responsabilidades tenían los archivos y métodos antes y cuáles tienen después, decisiones, riesgos, orden de lectura y qué conviene recordar. También arma PRLens, un mapa interactivo del PR con antes, después y cambios: graficar archivos, métodos y flujos."
license: Apache-2.0
metadata:
  author: yaco
  version: "2.2"
---

# Explicar un PR

Quien pregunta construye el sistema con agentes y se está formando como ingeniero. No quiere memorizar código. Quiere recuperar lo que ya sabía, entender qué cambió, poder cuestionarlo y quedarse con un modelo mental al día. Buscá la mayor utilidad por palabra, no la mayor cantidad de información.

Es solo lectura. No comentes en el PR, no hagas push, no cambies código ni cambies de rama. Todo se lee con `git show <commit>:<ruta>`. Lo único que se escribe es el cuaderno, en la caché del usuario y fuera del repositorio.

`<skill>` es la carpeta de este archivo. Leé primero la referencia de tu entorno, que es corta: `<skill>/referencias/entorno-claude.md` en Claude Code, `<skill>/referencias/entorno-codex.md` en Codex.

## Pasos

1. Fijá el head del PR, no el de tu rama local, y la rama destino. El extractor calcula el ancestro común, también si el PR ya está integrado.
2. Corré `node <skill>/herramientas/extraer.cjs <repo> <destino> <head>`. Da lo que se sabe sin interpretar: archivos, símbolos con línea y firma antes y después, contratos, quién llama a quién, consumidores fuera del diff, tests por nombre y lo que no se puede resolver leyendo. No lo rehagas a mano.
3. ¿Es mecánico? Lo es si no cambia ninguna responsabilidad, contrato, regla ni flujo: mudar o renombrar sin tocar el contenido, textos, formato, versiones menores. Si lo es, leé la descripción y contestá en hasta 250 palabras, sin secciones ni tablas: dónde estamos, qué se movió, por qué, el único riesgo que importe si lo hay y una idea para recordar. Ofrecé profundizar y terminá ahí, aunque toque una carpeta delicada.
4. Si no lo es, leé `<skill>/referencias/explicacion.md`. Dice cuánto profundizar, dónde buscar el porqué y qué escribir.
5. Reuní el contexto: descripción del PR, issue, CI, y la spec o el plan si existen.
6. Leé el código como dice «Leer lo justo» y escribí.
7. Guardá la interpretación en el cuaderno.

Si piden solo un nivel, un archivo o un método, respondé eso y nada más.

## Leer lo justo

Cada lectura se paga una vez al entrar y otra, más barata, en cada llamada que sigue. Antes de abrir algo, sabé qué pregunta te contesta y si el extractor ya la contestó.

- Símbolo que cambió. `extraer.cjs … --ver id,id` muestra solo su código, con lo que se quitó intercalado. Los ids son los del informe. Si cambió casi todo el archivo, leelo completo en vez de pedir cada símbolo.
- Archivo que cambia de responsabilidad. Completo en el head. Las líneas cambiadas no alcanzan para decir de qué se ocupa.
- Archivo grande que no cambió. Buscá la línea con `git show <commit>:<ruta> | grep -n` y leé ese tramo.
- Tests. Los nombres ya están en el informe. Abrí el cuerpo solo de los que vas a citar como prueba.
- Spec, plan y casos de uso. `git diff -U0`. Una sección completa solo si el diff no se entiende sin ella.
- Issue. Descripción y criterios en la vista más liviana. Los comentarios, aparte, una sola vez, los últimos cinco, y solo si falta un porqué.
- CI. El resultado de cada control. El registro, filtrado, solo si algo falló o si vas a citar un número.

Lo que toca permisos, dinero, datos persistentes o concurrencia se lee entero aunque sea largo: la función, la política o la migración que cambia, y las que llama.

Si preguntan cuánto gastaste, no estimes: corré `node <skill>/herramientas/gasto.cjs` con `claude` o `codex`.

## Cuaderno

El extractor imprime una carpeta propia de esos dos commits y dice qué hay guardado de antes. Tiene tres clases de contenido, y no valen lo mismo.

| Clase | Qué es | Cómo usarla |
|---|---|---|
| Hechos | Lo que calculó el extractor | Se rehacen solos si cambian los commits o la herramienta. Citalos |
| Interpretación | Conclusiones de un agente | `cuaderno.cjs leer <carpeta> interpretacion`. Es un punto de partida. Confirmá en el código lo que vayas a afirmar |
| Externo | Copia fechada de algo de afuera | Sirve para lo que no cambia. Estado del PR, CI y aprobaciones se consultan siempre de nuevo |

- Guardar algo que sale por la terminal: `gh pr view N --json title,body,commits | node <skill>/herramientas/cuaderno.cjs guardar <carpeta> externo pr`. Lo muestra al guardarlo, así que se lee una sola vez. Lo que llega por un conector no lo copies: pesaría dos veces.
- Al cerrar un PR no mecánico, guardá la interpretación por la entrada estándar: `… guardar <carpeta> interpretacion --autor <agente>`. Hasta 300 palabras: responsabilidades, contratos, orden de los flujos, decisiones con su fuente, riesgos y lo que quedó sin confirmar. Sin repetir hechos del informe, secretos ni datos de clientes.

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

Para armarlo seguí `<skill>/referencias/prlens.md`. Usa los mismos hechos y la misma interpretación, aunque la explicación sea de otra sesión.
