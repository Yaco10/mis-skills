import type { Socio } from '../datos/cliente';

declare const correo: { mandar(a: string, texto: string): Promise<void> };

export async function avisarPrestamo(socio: Socio, vence: Date): Promise<void> {
  await correo.mandar(socio.correo, `Tenés que devolverlo el ${vence.toLocaleDateString('es')}`);
}
