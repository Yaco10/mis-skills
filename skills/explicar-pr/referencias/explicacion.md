# Explicar un PR que no es mecánico

## Profundidad

El tamaño del diff no mide la complejidad. Treinta líneas de permisos piden más que ochocientas de estilos.

| Señal | Qué profundizar |
|---|---|
| Cambian responsabilidades entre archivos | Evolución de archivos y de símbolos |
| Cambian contratos, reglas u orden de ejecución | Símbolos y flujos, con los consumidores que no se tocaron |
| Permisos, datos persistentes, dinero, concurrencia, migraciones | Riesgos y verificación, con una parte propia para esa capa |
| Patrón nuevo para el proyecto, o con mucho para aprender | Conceptos y decisiones |
| No se entiende por qué se hizo así | Fuentes del porqué |

Para un PR común apuntá a entre 900 y 1.400 palabras, y a 1.800 como tope en uno crítico. Si no entra, resumí lo de menos valor y ofrecé seguir por ahí. Agrupá lo mecánico y lo repetido en una línea.

## Fuentes del porqué

Empezá por las baratas y pará cuando la decisión esté explicada. Seguí hasta el final solo si es una decisión importante y no se entiende.

1. Descripción, comentarios e hilos de review del PR (`gh pr view --comments`, `gh api repos/{owner}/{repo}/pulls/N/comments`) y cuerpos de los commits.
2. Spec, plan y ADR enlazados. Suelen estar en `docs/specs/` y `docs/ADRs/`.
3. Issue y sus comentarios.
4. Tests y fixtures: lo que fijan revela el contrato buscado.
5. Historia de las líneas cambiadas (`git blame`, `git log -L`) y los PR que las introdujeron.
6. PR hermanos de la misma spec y la memoria del proyecto, si existe.

## De cada cambio, qué no se puede perder

Lo que más se omite no es lo que faltó leer, sino lo que se leyó y se resumió de más. Antes de escribir repasá los símbolos que cambian. Si uno cambia en varios lugares, el informe los cuenta, y cada lugar suele ser un comportamiento distinto. De cada lugar que no sea mecánico quedate con esto:

- Condición. Con qué datos exactos se acepta, se descarta o se ignora algo. «Se ignoran las respuestas viejas» no alcanza: decí qué se compara.
- Falla. Qué se devuelve cuando no se cumple, con su código o mensaje, y qué deja de ejecutarse. Si corta antes de una llamada externa o de una escritura, decilo.
- Efecto. Qué se borra, se guarda o se avisa además del resultado.

Si dos lugares hacen cosas parecidas con condiciones distintas, van por separado. Lo que decidas no contar, que sea una decisión y no un olvido.

## Qué escribir

En español, frases cortas, sin raya larga, sin negritas, sin emojis y sin títulos numerados. Este es el orden. Omití lo que no aporte y juntá al final, en una línea, lo que no aplica. Cada dato va en un solo lugar.

1. Dónde estamos. Lo necesario para retomar el hilo sin haber leído nada antes. Primero lo funcional: proceso de negocio, caso de uso, quién lo usa, qué pasa antes y después. Después lo conceptual: qué papel cumplen las partes tocadas y sus vecinas, y por qué viven ahí. No alcanza con nombrar la carpeta. Un diagrama de texto si ayuda.
2. De qué trata. El problema, el objetivo y qué cambia para quien usa el sistema. Si no se nota desde afuera, el objetivo técnico.
3. Cómo evolucionan los archivos. Tabla `Archivo | Antes | Después | Cambio conceptual`, solo con los que importan. Responsabilidades que conserva, suma, pierde o delega. Para uno nuevo, quién lo usa y qué absorbe. Para uno eliminado, adónde fue lo que hacía. Distinguí mudar un archivo de cambiarle el trabajo.
4. Cómo evolucionan los símbolos. Tabla `Símbolo | Antes | Después | Por qué mirarlo`, agrupada por archivo. Funciones, componentes, hooks, tipos, RPC, políticas y tablas. En la última columna decí si importa para entender el sistema, por riesgo o por lo que enseña. Son tres cosas distintas. Sumá los que no se tocaron pero pueden comportarse distinto, y abrilos: un camino nuevo hacia código viejo hereda sus efectos. Desarrollá debajo los que lo pidan: contrato, condiciones, efectos, errores, invariantes. Una celda no alcanza para un símbolo con varias condiciones nuevas.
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

## Antes de responder

Revisá que cada referencia apunte al commit correcto y que nada esté dicho dos veces. Comprobá que las condiciones y fallas de lo que cambia estén. Contá las palabras. Si pasás el tope, recortá primero lo que ya se ve en una tabla, y después los conceptos y riesgos que valdrían para cualquier PR. Una condición o una falla nueva se recorta al final.
