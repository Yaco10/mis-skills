import { avisarPrestamo } from '../avisos/correo';
import { buscarSocio, registrarEnBase } from '../datos/cliente';
import { sumarDias } from '../util/fechas';
import { socioHabilitado } from '../util/reglas';

export async function alPrestar(idSocio: string, idLibro: string): Promise<string> {
  const socio = await buscarSocio(idSocio);
  if (!socioHabilitado(socio)) return 'El socio tiene préstamos vencidos';
  const vence = sumarDias(new Date(), 14);
  await avisarPrestamo(socio, vence);
  await registrarEnBase(idSocio, idLibro, vence);
  return `Prestado hasta el ${vence.toLocaleDateString('es')}`;
}
