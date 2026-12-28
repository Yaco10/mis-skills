import { prestarLibro, type Motivo } from '../prestamos/prestar-libro';

const MENSAJES: Record<Motivo, string> = {
  socio_no_habilitado: 'El socio no puede llevar más libros',
  libro_prestado: 'Ese libro ya está prestado',
};

export async function alPrestar(idSocio: string, idLibro: string): Promise<string> {
  const r = await prestarLibro(idSocio, idLibro);
  return r.ok ? `Prestado hasta el ${r.vence.toLocaleDateString('es')}` : MENSAJES[r.motivo];
}
