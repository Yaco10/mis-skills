import { avisarPrestamo } from '../avisos/correo';
import { buscarSocio, registrarEnBase } from '../datos/cliente';
import { socioHabilitado, sumarDias } from './reglas';

export type Motivo = 'socio_no_habilitado' | 'libro_prestado';
export type Resultado = { ok: true; vence: Date } | { ok: false; motivo: Motivo };

export async function prestarLibro(idSocio: string, idLibro: string): Promise<Resultado> {
  const socio = await buscarSocio(idSocio);
  if (!socioHabilitado(socio)) return { ok: false, motivo: 'socio_no_habilitado' };
  const vence = sumarDias(new Date(), 14);
  const respuesta = await registrarEnBase(idSocio, idLibro, vence);
  if (respuesta !== 'ok') return { ok: false, motivo: 'libro_prestado' };
  void avisarPrestamo(socio, vence).catch(() => undefined);
  return { ok: true, vence };
}
