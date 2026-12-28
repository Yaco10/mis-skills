// Ejemplo ficticio y completo de PRLens: una biblioteca que presta libros.
// El código de antes y de después está en ./antes y ./despues. Cada campo se explica en referencias/contrato.md.
window.PRLENS = {
  version: 2,
  pr: {
    titulo: 'Ejemplo: un libro, un préstamo',
    resumen: 'Dos personas podían llevarse el mismo libro. Ahora lo impide la base, y la pantalla deja de tener las reglas.',
    base: '304133aab0829ec0daf02b7a77bad04509e21c56',
    head: 'ca7150487997c93029df6a2e198b7c75a8b9c863',
  },
  columnas: {
    sistema: ['Persona', 'Navegador', 'Afuera'],
    archivos: ['Persona', 'Pantalla', 'Préstamos', 'Conexiones', 'Base y correo'],
    metodos: ['Persona', 'Pantalla', 'Préstamos', 'Conexiones', 'Base y correo'],
  },

  // Lo que está fuera del código y aparece en los tres primeros niveles
  externos: [
    { id: 'biblio', n: 'Bibliotecario', col: 0, sub: 'Persona', que: 'Atiende el mostrador y presta los libros.' },
    { id: 'correo', n: 'Servidor de correo', col: [2, 4, 4], sub: 'Servicio externo', que: 'Entrega los avisos. Puede tardar o fallar.' },
    { id: 't-prestamo', n: 'Tabla prestamo', col: [2, 4, 4], sub: 'PostgreSQL', e: 'cambio', antes: 'Aceptaba dos préstamos en curso del mismo libro.', despues: 'Un índice único impide dos préstamos en curso del mismo libro.', estable: 'Las columnas y los datos ya guardados.', riesgos: 'Si ya hay libros prestados dos veces, crear el índice falla.' },
  ],
  sistema: [
    { id: 's-app', n: 'Aplicación', col: 1, sub: 'TypeScript', e: 'cambio', antes: 'La pantalla decidía, avisaba y guardaba.', despues: 'La pantalla solo muestra. Un módulo de préstamos coordina.' },
    { id: 's-base', n: 'Base de datos', col: 2, sub: 'PostgreSQL', e: 'cambio', antes: 'Guardaba lo que le mandaran.', despues: 'También garantiza que un libro tenga un solo préstamo en curso.' },
  ],

  archivos: [
    { id: 'f-pantalla', n: 'pantalla/prestar.ts', col: 1, en: 's-app', e: 'cambio', ruta: 'src/pantalla/prestar.ts',
      antes: 'Atendía el botón y además tenía todo el proceso: reglas, vencimiento, aviso y guardado.',
      despues: 'Atiende el botón y traduce el resultado a un mensaje.',
      cambio: 'Delega el proceso en `prestar-libro.ts` y pierde cuatro dependencias.' },
    { id: 'f-prestar', n: 'prestar-libro.ts', col: 2, en: 's-app', e: 'nuevo', ruta: 'src/prestamos/prestar-libro.ts',
      que: 'Coordina un préstamo de punta a punta. Absorbe lo que hacía la pantalla.', conceptos: 'Capa de aplicación: el proceso no depende de cómo se dibuja.' },
    { id: 'f-reglas', n: 'reglas.ts', col: 2, en: 's-app', e: 'movido', ruta: 'src/prestamos/reglas.ts', rutaAntes: 'src/util/reglas.ts',
      antes: 'Decía si un socio puede llevar un libro.', despues: 'Lo mismo, y además calcula el vencimiento.', cambio: 'Se muda de `util` a `prestamos` y recibe `sumarDias`.' },
    { id: 'f-fechas', n: 'fechas.ts', col: 2, en: 's-app', e: 'eliminado', ruta: 'src/util/fechas.ts', que: 'Tenía una sola función, `sumarDias`.', cambio: 'La función sigue existiendo en `reglas.ts`.' },
    { id: 'f-cliente', n: 'datos/cliente.ts', col: 3, en: 's-app', ruta: 'src/datos/cliente.ts', que: 'Única puerta a la base de datos.' },
    { id: 'f-correo', n: 'avisos/correo.ts', col: 3, en: 's-app', ruta: 'src/avisos/correo.ts', que: 'Arma y manda los avisos por correo.' },
    { id: 'f-sql1', n: '001_inicial.sql', col: 4, en: 's-base', ruta: 'base/001_inicial.sql', que: 'Crea la tabla y la primera versión de la función.' },
    { id: 'f-sql2', n: '002_un_prestamo_por_libro.sql', col: 4, en: 's-base', e: 'nuevo', ruta: 'base/002_un_prestamo_por_libro.sql', que: 'Agrega el índice único y reemplaza la función.' },
  ],

  metodos: [
    { id: 'm-al', n: 'alPrestar', en: 'f-pantalla', l: 8, lAntes: 6, e: 'cambio',
      antes: 'Validaba al socio, calculaba el vencimiento, avisaba y guardaba, en ese orden.', despues: 'Llama a `prestarLibro` y elige el mensaje.',
      cambio: 'Ya no conoce las reglas ni la base.', estable: 'Recibe los mismos datos y devuelve un texto.', contrato: '`(idSocio, idLibro) → Promise<string>`' },
    { id: 'm-prestar', n: 'prestarLibro', en: 'f-prestar', l: 8, e: 'nuevo', que: 'Valida, guarda y recién después avisa.',
      contrato: ['Devuelve `Resultado`: el vencimiento, o un motivo de rechazo.', 'Si devuelve `ok`, el préstamo ya está guardado.'], efectos: ['Escribe un préstamo.', 'Manda un correo sin esperar la respuesta.'],
      porque: 'No documentado en el ejemplo.', conceptos: 'Resultado con motivo: el rechazo es un dato, no una excepción.', riesgos: 'Si el correo falla, nadie se entera.' },
    { id: 'm-motivo', n: 'Motivo', en: 'f-prestar', l: 5, e: 'nuevo', que: 'Los motivos posibles de rechazo. Obliga a la pantalla a tener un mensaje para cada uno.' },
    { id: 'm-habil', n: 'socioHabilitado', en: 'f-reglas', l: 7, lAntes: 7, que: 'Dice si el socio puede llevar otro libro.' },
    { id: 'm-dias', n: 'sumarDias', en: 'f-reglas', enAntes: 'f-fechas', l: 17, lAntes: 1, e: 'movido', antes: 'Sumaba días a una fecha, en `fechas.ts`.', despues: 'Hace lo mismo, en `reglas.ts`.' },
    { id: 'm-buscar', n: 'buscarSocio', en: 'f-cliente', l: 5, lAntes: 5, que: 'Trae al socio con sus préstamos en curso y vencidos.' },
    { id: 'm-guardar', n: 'registrarEnBase', en: 'f-cliente', l: 9, lAntes: 9, que: 'Llama a la función de la base y devuelve su respuesta como texto.', afectado: 'Su código es el mismo, pero ahora puede devolver `libro_prestado`. Antes siempre devolvía `ok`.' },
    { id: 'm-avisar', n: 'avisarPrestamo', en: 'f-correo', l: 5, lAntes: 5, que: 'Le manda al socio la fecha de devolución.' },
    { id: 'm-sql', n: 'registrar_prestamo()', en: 'f-sql2', enAntes: 'f-sql1', l: 3, lAntes: 9, e: 'cambio', antes: 'Insertaba sin preguntar.', despues: 'Toma un candado, revisa que el libro esté libre y recién inserta.', contrato: 'Devuelve `ok` o `libro_prestado`.', conceptos: 'Candado por libro: dos pedidos del mismo libro pasan de a uno.' },
  ],

  // 'desde>hacia tipo | nota'. Con + se agrega, con - se quita. Sin signo se deduce de las cajas.
  // Las relaciones entre archivos y en el sistema se deducen solas de estas.
  relaciones: {
    metodos: [
      'biblio>m-al evento',
      '-m-al>m-buscar', '-m-al>m-habil', '-m-al>m-dias', '-m-al>m-avisar', '-m-al>m-guardar',
      'm-al>m-prestar', 'm-al>m-motivo importa',
      'm-prestar>m-buscar', 'm-prestar>m-habil', 'm-prestar>m-dias', 'm-prestar>m-guardar | si el socio está habilitado', 'm-prestar>m-avisar | si se guardó',
      'm-guardar>m-sql red', 'm-sql>t-prestamo escribe', 'm-avisar>correo red',
    ],
  },

  flujos: [
    { id: 'prestar', t: 'Prestar un libro', que: 'Del botón a la base, cuando todo sale bien.',
      antes: [
        ['biblio>m-al', 'Toca Prestar', 'Con un socio y un libro elegidos.'],
        ['m-al>m-buscar', 'Busca al socio', 'La pantalla habla directo con la capa de datos.'],
        ['m-al>m-habil', 'Aplica la regla', 'La pantalla conoce las reglas.'],
        ['m-al>m-dias', 'Calcula el vencimiento', 'Catorce días.'],
        ['m-al>m-avisar', 'Avisa', 'Avisa antes de guardar. Si después falla el guardado, el aviso ya salió.'],
        ['m-avisar>correo', 'Manda el correo', 'La pantalla espera a que termine.'],
        ['m-al>m-guardar', 'Guarda', 'Recién ahora.'],
        ['m-guardar>m-sql', 'Llama a la base', 'La función inserta sin revisar si el libro está libre.'],
        ['m-sql>t-prestamo', 'Inserta', 'Puede quedar un segundo préstamo del mismo libro.'],
      ],
      pasos: [
        ['biblio>m-al', 'Toca Prestar', 'Con un socio y un libro elegidos.'],
        ['m-al>m-prestar', 'Delega', 'La pantalla ya no sabe cómo se presta un libro.'],
        ['m-prestar>m-buscar', 'Busca al socio', 'La misma función que antes.'],
        ['m-prestar>m-habil', 'Aplica la regla', 'La misma regla, llamada desde otro lugar.'],
        ['m-prestar>m-dias', 'Calcula el vencimiento', 'La función se mudó, el cálculo no cambió.'],
        ['m-prestar>m-guardar', 'Guarda primero', 'El orden cambió: nada sale hacia el socio hasta que esté guardado.'],
        ['m-guardar>m-sql', 'Llama a la base', 'La función ahora revisa.'],
        ['m-sql>t-prestamo', 'Inserta', 'Con el candado tomado y el libro libre.'],
        ['m-prestar>m-guardar', 'Responde ok', 'El préstamo ya existe.', 'r'],
        ['m-prestar>m-avisar', 'Avisa', 'Sin esperar. La pantalla puede responder antes de que salga el correo.', 'par'],
        ['m-prestar>m-al', 'Devuelve la fecha', 'La pantalla arma el mensaje.', 'r'],
      ] },
    { id: 'ocupado', t: 'El libro ya está prestado', que: 'Dos mostradores prestan el mismo libro.', antes: 'no-existia',
      pasos: [
        ['m-al>m-prestar', 'Delega', 'Igual que en el camino feliz.'],
        ['m-prestar>m-guardar', 'Intenta guardar', 'El socio está habilitado.'],
        ['m-guardar>m-sql', 'Llama a la base', 'El otro mostrador llegó primero.'],
        ['m-sql>m-guardar', 'libro_prestado', 'La función responde sin insertar.', 'r'],
        ['m-prestar>m-al', 'Motivo', 'Devuelve `ok: false`. No se manda ningún correo.', 'r'],
      ] },
    { id: 'suspendido', t: 'Socio no habilitado', que: 'Un rechazo que ya existía.', 
      antes: [['biblio>m-al', 'Toca Prestar', 'Con un socio suspendido.'], ['m-al>m-buscar', 'Busca al socio', 'Trae sus datos.'], ['m-al>m-habil', 'No puede', 'La pantalla corta ahí y muestra un mensaje.']],
      pasos: [['biblio>m-al', 'Toca Prestar', 'Con un socio suspendido.'], ['m-al>m-prestar', 'Delega', 'No revisa nada antes.'], ['m-prestar>m-buscar', 'Busca al socio', 'Trae sus datos.'], ['m-prestar>m-habil', 'No puede', 'Corta antes de tocar la base.'], ['m-prestar>m-al', 'Motivo', 'Devuelve `socio_no_habilitado`.', 'r']] },
  ],

  // Cuarto nivel: los pasos adentro de una función. Una entrada por función que lo merezca.
  adentro: [
    { de: 'm-sql', titulo: 'registrar_prestamo()', columnas: ['Controles', 'Escritura', 'Respuesta'],
      pasos: [
        { id: 'q-entra', n: 'Recibe el pedido', col: 0, l: 3, lAntes: 9, que: 'Socio, libro y vencimiento.' },
        { id: 'q-candado', n: 'Toma el candado', col: 0, l: 6, e: 'nuevo', que: 'Por libro, hasta que termine la transacción.' },
        { id: 'q-libre', n: '¿Está libre?', col: 0, l: 7, e: 'nuevo', que: 'Busca un préstamo en curso del mismo libro.' },
        { id: 'q-inserta', n: 'Inserta', col: 1, l: 10, lAntes: 12, que: 'Una fila en `prestamo`.' },
        { id: 'q-ok', n: 'ok', col: 2, l: 11, lAntes: 13, que: 'El préstamo quedó guardado.' },
        { id: 'q-no', n: 'libro_prestado', col: 2, l: 8, e: 'nuevo', que: 'Rechazo. No se escribió nada.' },
      ],
      sigue: ['-q-entra>q-inserta', 'q-entra>q-candado', 'q-candado>q-libre', 'q-libre>q-inserta | sí', 'q-libre>q-no | no', 'q-inserta>q-ok'],
      flujos: [
        { id: 'q1', t: 'Libro libre', que: 'Se presta.', antes: [['q-entra>q-inserta', 'Directo', 'Sin ningún control.'], ['q-inserta>q-ok', 'Listo', 'Siempre respondía ok.']],
          pasos: [['q-entra>q-candado', 'Se pone en fila', 'Otro pedido del mismo libro espera.'], ['q-candado>q-libre', 'Revisa', 'Ya nadie puede cambiar la respuesta.'], ['q-libre>q-inserta', 'Está libre', 'Sigue.'], ['q-inserta>q-ok', 'Listo', 'Se confirma y suelta el candado.']] },
        { id: 'q2', t: 'Libro ocupado', que: 'Se rechaza.', antes: 'no-existia', pasos: [['q-entra>q-candado', 'Espera', 'El otro pedido tiene el candado.'], ['q-candado>q-libre', 'Revisa', 'Ahora ve el préstamo del otro.'], ['q-libre>q-no', 'Ocupado', 'Responde sin insertar.']] },
      ] },
    { de: 'm-prestar', titulo: 'prestarLibro', columnas: ['Decisiones', 'Resultado'],
      pasos: [
        { id: 'p-habil', n: '¿Socio habilitado?', col: 0, l: 10, e: 'nuevo', que: 'Regla del negocio, sin tocar la base.' },
        { id: 'p-guarda', n: '¿Se guardó?', col: 0, l: 12, e: 'nuevo', que: 'Compara la respuesta de la base con `ok`.' },
        { id: 'p-avisa', n: 'Avisa sin esperar', col: 0, l: 14, e: 'nuevo', que: 'Si falla, se descarta el error.', riesgos: 'La falla no queda registrada en ningún lado.' },
        { id: 'p-no', n: 'ok: false', col: 1, l: 13, e: 'nuevo', que: 'Con el motivo.' },
        { id: 'p-si', n: 'ok: true', col: 1, l: 15, e: 'nuevo', que: 'Con el vencimiento.' },
      ],
      sigue: ['p-habil>p-no | no', 'p-habil>p-guarda | sí', 'p-guarda>p-no | no', 'p-guarda>p-avisa | sí', 'p-avisa>p-si'],
      flujos: [
        { id: 'p1', t: 'Se presta', que: 'El camino feliz.', antes: 'no-existia', pasos: [['p-habil>p-guarda', 'Puede', 'Calcula el vencimiento y guarda.'], ['p-guarda>p-avisa', 'Guardado', 'Recién ahora avisa.'], ['p-avisa>p-si', 'Listo', 'No espera al correo.']] },
        { id: 'p2', t: 'La base rechaza', que: 'El libro estaba ocupado.', antes: 'no-existia', pasos: [['p-habil>p-guarda', 'Puede', 'Sigue.'], ['p-guarda>p-no', 'No se guardó', 'Devuelve `libro_prestado`.']] },
      ] },
  ],

  tablas: [{ tabla: 'prestamo', e: 'cambio', antes: 'Sin límite de préstamos en curso por libro.', despues: 'Índice único `uk_prestamo_en_curso` sobre los no devueltos.', para: 'Que la base garantice la regla aunque falle el código.' }],
  riesgos: ['Crear el índice falla si ya hay un libro prestado dos veces. Hay que revisar los datos antes de aplicar la migración.', 'Un correo que falla no deja rastro (`prestar-libro.ts:14`).'],
  lectura: ['`002_un_prestamo_por_libro.sql`. Es donde está la garantía.', '`prestar-libro.ts`. El orden entre guardar y avisar es la decisión principal.', '`pantalla/prestar.ts`. Alcanza con ver que solo traduce motivos.'],
};
