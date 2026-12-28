---
name: explicar-pr
description: "Trigger: explicame este PR, explicar PR, entender PR, leer PR, resumen de PR para revisar, qué cambió en este archivo o método. Explica un PR en español como el paso de un estado del sistema a otro: qué responsabilidades tenían los archivos y métodos antes y cuáles tienen después, decisiones, riesgos, orden de lectura y qué conviene recordar. También arma PRLens, un mapa interactivo del PR con antes, después y cambios: graficar archivos, métodos y flujos."
license: Apache-2.0
metadata:
  author: yaco
  version: "2.1"
---

# Explicar un PR

Quien pregunta construye el sistema con agentes y se está formando como ingeniero. No quiere memorizar código. Quiere recuperar lo que ya sabía, entender qué cambió, poder cuestionarlo y quedarse con un modelo mental al día. Buscá la mayor utilidad por palabra, no la mayor cantidad de información.

Es solo lectura. No comentes en el PR, no hagas push, no cambies código ni cambies de rama. Todo se lee con `git show <commit>:<ruta>`.

`<skill>` es la carpeta de este archivo. Leé primero la referencia de tu entorno, que es corta: `<skill>/referencias/entorno-claude.md` en Claude Code, `<skill>/referencias/entorno-codex.md` en Codex.

## Pasos

1. Fijá los dos commits. El head es el del PR, no el de tu rama local. La base es el ancestro común con la rama destino, nunca el `origin/main` actual.
2. Extraé lo mecánico con `node <skill>/prlens/extraer.cjs <repo> <destino> <head>`. En uno o dos segundos da archivos, símbolos con su línea antes y después, traslados, importaciones y consumidores fuera del diff. Si el PR ya está integrado, el destino es `<merge>^1`. No releas a mano lo que ya dice esa salida.
3. ¿Es mecánico? Lo es si no cambia ninguna responsabilidad, contrato, regla ni flujo: mudar o renombrar sin tocar el contenido, textos, formato, versiones menores. Si lo es, leé la descripción del PR y escribí el formato corto de abajo. No sigas con los demás pasos, aunque toque una carpeta delicada.
4. Reuní el contexto: descripción del PR, issue, CI, y la spec o el plan si existen. Decidí la profundidad de cada sección con la tabla de abajo.
5. Leé el código como dice «Leer lo justo». Para decir qué responsabilidad tiene un archivo hace falta verlo completo en el head. Las líneas cambiadas no alcanzan.
6. Buscá el porqué de las decisiones importantes.
7. Escribí la explicación. Antes de cerrar revisá que cada referencia apunte al commit correcto y que nada esté dicho dos veces. Contá las palabras. Si pasás el tope, recortá antes de responder: primero lo que ya se ve en una tabla, después los conceptos y riesgos que valdrían para cualquier PR.

Si el usuario pide solo un nivel, un archivo o un método, respondé eso y nada más.

## Profundidad

El tamaño del diff no mide la complejidad. Treinta líneas de permisos piden más que ochocientas de estilos.

| Señal | Qué profundizar |
|---|---|
| Cambian responsabilidades entre archivos | Evolución de archivos y de símbolos |
| Cambian contratos, reglas u orden de ejecución | Símbolos y flujos, con los consumidores que no se tocaron |
| Permisos, datos persistentes, dinero, concurrencia, migraciones | Riesgos y verificación, con una parte propia para esa capa |
| Patrón nuevo para el proyecto, o con mucho para aprender | Conceptos y decisiones |
| No se entiende por qué se hizo así | Fuentes del porqué |

Formato corto, para un PR mecánico: hasta 250 palabras en total, sin secciones ni tablas. Dónde estamos en una o dos frases, qué se movió, por qué, el único riesgo o consecuencia que importe si lo hay, y una idea para recordar. Cerrá ofreciendo profundizar.

Para un PR común apuntá a entre 900 y 1.400 palabras, y a 1.800 como tope en uno crítico. Si no entra, resumí lo de menos valor y ofrecé seguir por ahí. Agrupá lo mecánico y lo repetido en una línea.

## Leer lo justo

Cada lectura se paga una vez al entrar y otra, más barata, en cada llamada que sigue. Antes de abrir algo, sabé qué pregunta te contesta. Mirá el tamaño primero (`git diff --stat`, `wc -c`) y no vuelvas a pedir lo que ya tenés.

- Archivo que cambió. Completo en el head, y `git diff -U0` para lo que había antes. La versión anterior completa solo si se reescribió casi todo.
- Archivo grande que no cambió: migración, acceso a datos, CI, configuración. Buscá la línea con `git show <commit>:<ruta> | grep -n` y leé ese tramo. No lo abras entero.
- Tests. Primero los nombres, con `git diff -U0 <base> <head> -- <tests> | grep -E '\b(it|test|describe)\b'`. Abrí el cuerpo solo de los que vas a citar como prueba.
- Spec, plan y casos de uso. `git diff -U0`. Una sección completa solo si el diff no se entiende sin ella.
- Issue. Descripción y criterios en la vista más liviana. Los comentarios, aparte, una sola vez, los últimos cinco, y solo si falta un porqué.
- CI. El resultado de cada control. El registro, filtrado, solo si algo falló o si vas a citar un número.

El ahorro sale de lo que no responde ninguna pregunta. Lo que toca permisos, dinero, datos persistentes o concurrencia se lee entero aunque sea largo: la función, la política o la migración que cambia, y las que llama.

Si preguntan cuánto gastaste, no estimes: corré `node <skill>/prlens/gasto.cjs` con `claude` o `codex`.

## Evidencia

- Una referencia `ruta:línea` es evidencia y no necesita etiqueta. Varias frases seguidas con el mismo apoyo llevan una sola. Las líneas son del head. Para el código anterior escribí `antes ruta:línea`.
- Sin referencia, etiquetá: medido (lo ejecutaste o lo contaste), inferido (lo deducís de evidencia), supuesto (no hay evidencia).
- El motivo de una decisión sale de una fuente. Si no aparece, escribí «no documentado» y quién podría confirmarlo. No lo completes con un motivo razonable.
- Una alternativa que se te ocurre a vos es hipotética. Solo decí que se descartó si alguien lo escribió.
- Separá lo que afirma la descripción del PR de lo que hace el código. Marcá las diferencias.
- Que un archivo importe a otro no prueba que lo llame. Que el CI pase no prueba que no haya errores.
- Si la rama destino avanzó después de la base, decí que el análisis no cubre la integración con esos cambios.

## Fuentes del porqué

Empezá por las baratas y pará cuando la decisión esté explicada. Seguí hasta el final solo si es una decisión importante y no se entiende.

1. Descripción, comentarios e hilos de review del PR (`gh pr view --comments`, `gh api repos/{owner}/{repo}/pulls/N/comments`) y cuerpos de los commits.
2. Spec, plan y ADR enlazados. Suelen estar en `docs/specs/` y `docs/ADRs/`.
3. Issue y sus comentarios.
4. Tests y fixtures: lo que fijan revela el contrato buscado.
5. Historia de las líneas cambiadas (`git blame`, `git log -L`) y los PR que las introdujeron.
6. PR hermanos de la misma spec y la memoria del proyecto, si existe.

## Qué escribir

En español, frases cortas, sin raya larga, sin negritas, sin emojis y sin títulos numerados. Este es el orden. Omití lo que no aporte y juntá al final, en una línea, lo que no aplica. Cada dato va en un solo lugar.

1. Dónde estamos. Lo necesario para retomar el hilo sin haber leído nada antes. Primero lo funcional: proceso de negocio, caso de uso, quién lo usa, qué pasa antes y después. Después lo conceptual: qué papel cumplen las partes tocadas y sus vecinas, y por qué viven ahí. No alcanza con nombrar la carpeta. Un diagrama de texto si ayuda.
2. De qué trata. El problema, el objetivo y qué cambia para quien usa el sistema. Si no se nota desde afuera, el objetivo técnico.
3. Cómo evolucionan los archivos. Tabla `Archivo | Antes | Después | Cambio conceptual`, solo con los que importan. Responsabilidades que conserva, suma, pierde o delega. Para uno nuevo, quién lo usa y qué absorbe. Para uno eliminado, adónde fue lo que hacía. Distinguí mudar un archivo de cambiarle el trabajo.
4. Cómo evolucionan los símbolos. Tabla `Símbolo | Antes | Después | Por qué mirarlo`, agrupada por archivo. Funciones, componentes, hooks, tipos, RPC, políticas y tablas. En la última columna decí si importa para entender el sistema, por riesgo o por lo que enseña. Son tres cosas distintas. Sumá los que no se tocaron pero pueden comportarse distinto, y abrilos: un camino nuevo hacia código viejo hereda sus efectos. Desarrollá debajo solo los que lo pidan: contrato, efectos, errores, invariantes.
5. Cómo evolucionan los flujos. Solo si cambia el recorrido. El de antes y el de ahora, con los caminos de falla y cancelación que existan en el código. Aclará qué corre en paralelo.
6. Conceptos de ingeniería. Los que hacen falta para entender el cambio o sirven en otro proyecto. Qué es, dónde está, qué problema resuelve acá y su límite. Distinguí un patrón buscado por los autores de uno que reconocés vos.
7. Decisiones. Qué problema de diseño había, qué se eligió, qué se pierde, cuándo sería una mala elección y la fuente.
8. Riesgos. Escenario concreto, consecuencia que se vería, mitigación y si un test lo cubre. Ninguno genérico. Si existe `docs/RISK.md`, usá su escala y contrastá con el nivel que declara el PR. No reemplaza una revisión. Las aprobaciones y el proceso del PR van solo si afectan lo que hay que mirar, en una línea.
9. Verificación. Qué comprueban de verdad los tests y el CI, qué resultado viste vos y qué queda sin cubrir.
10. Qué leer. En orden y con el motivo. Separá lo que hay que revisar por riesgo de lo que conviene estudiar para aprender. Nombrá también lo que alcanza con entender por arriba. Nunca escondas código crítico para ahorrar tiempo.
11. Preguntas para el autor. Solo las que siguen abiertas después de buscar.
12. Modelo mental. De tres a cinco ideas: qué entender distinto sobre el sistema, qué contrato o relación recordar, qué sirve en otros proyectos y qué se puede buscar cuando haga falta. No es un resumen del PR.
13. Límites. Qué no pudiste verificar y qué conclusiones dependen de una inferencia.

Cerrá con una línea que ofrezca profundizar en lo que haya quedado resumido.

## PRLens, el mapa interactivo

Complementa el texto: sirve para navegar, no para repetir la explicación.

| Situación | Acción |
|---|---|
| Piden graficar, un mapa, un diagrama interactivo o ver cómo se llaman las cosas | Hacelo |
| PR de riesgo alto o que mueve responsabilidades entre varias capas, sin pedido | Ofrecelo en una línea, avisando que gasta bastantes tokens |
| Un flujo sencillo | Un diagrama de texto en la respuesta |
| PR chico | No lo ofrezcas |

Para armarlo seguí `<skill>/referencias/prlens.md`. No hace falta leer el motor.
