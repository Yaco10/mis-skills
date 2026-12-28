export function sumarDias(desde: Date, dias: number): Date {
  const fecha = new Date(desde);
  fecha.setDate(fecha.getDate() + dias);
  return fecha;
}
