import type { Socio } from '../datos/cliente';

// Reglas de la biblioteca para prestar un libro.
// Un socio puede tener hasta tres libros a la vez.
const MAXIMO_DE_LIBROS = 3;

export function socioHabilitado(socio: Socio): boolean {
  if (socio.suspendido) return false;
  if (socio.vencidos > 0) return false;
  return socio.enCurso < MAXIMO_DE_LIBROS;
}

export function puedeRenovar(socio: Socio, renovaciones: number): boolean {
  return socioHabilitado(socio) && renovaciones < 2;
}

export function sumarDias(desde: Date, dias: number): Date {
  const fecha = new Date(desde);
  fecha.setDate(fecha.getDate() + dias);
  return fecha;
}
