create table prestamo (
  id bigint generated always as identity primary key,
  id_socio text not null,
  id_libro text not null,
  vence date not null,
  devuelto boolean not null default false
);

create function registrar_prestamo(p_socio text, p_libro text, p_vence date) returns text
language plpgsql as $$
begin
  insert into prestamo (id_socio, id_libro, vence) values (p_socio, p_libro, p_vence);
  return 'ok';
end;
$$;
