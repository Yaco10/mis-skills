export interface Socio { id: string; nombre: string; correo: string; suspendido: boolean; vencidos: number; enCurso: number }

declare const base: { rpc(nombre: string, datos: object): Promise<{ data: unknown }> };

export async function buscarSocio(id: string): Promise<Socio> {
  return (await base.rpc('buscar_socio', { id })).data as Socio;
}

export async function registrarEnBase(idSocio: string, idLibro: string, vence: Date): Promise<string> {
  return String((await base.rpc('registrar_prestamo', { idSocio, idLibro, vence })).data);
}
