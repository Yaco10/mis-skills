create unique index uk_prestamo_en_curso on prestamo (id_libro) where not devuelto;

create or replace function registrar_prestamo(p_socio text, p_libro text, p_vence date) returns text
language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_libro));
  if exists (select 1 from prestamo where id_libro = p_libro and not devuelto) then
    return 'libro_prestado';
  end if;
  insert into prestamo (id_socio, id_libro, vence) values (p_socio, p_libro, p_vence);
  return 'ok';
end;
$$;
