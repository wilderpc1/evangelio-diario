-- Accesos de Cortavia: cuentas, planes, minutos de prueba y pagos revisados a mano (Yape o enlace de tarjeta).
-- Se ejecuta una vez en el editor SQL de Supabase. Los clientes nunca escriben en las tablas: solo llaman a las funciones.
begin;
create table public.ajustes (
  id boolean primary key default true check (id),
  segundos_prueba int not null default 300 check (segundos_prueba >= 0),
  yape_numero text not null default '', yape_titular text not null default '', enlace_tarjeta text not null default '', contacto text not null default ''
);
insert into public.ajustes default values;

create table public.planes (
  id text primary key, nombre text not null, detalle text not null default '',
  precio numeric(8,2) check (precio > 0),          -- vacío = todavía no se vende
  minutos int check (minutos > 0),                 -- vacío = sin límite
  dias int not null default 30 check (dias > 0), orden int not null default 0, activo boolean not null default true
);
insert into public.planes (id, nombre, detalle, minutos, orden) values
  ('basico', 'Básico', 'Para publicar cada semana', 60, 1), ('profesional', 'Profesional', 'Para negocios y creadores', 300, 2), ('ilimitado', 'Sin límite', 'Para equipos y agencias', null, 3);

create table public.administradores (usuario uuid primary key references auth.users on delete cascade);

create table public.pagos (
  id bigint generated always as identity primary key, usuario uuid not null references auth.users on delete cascade, plan text not null references public.planes,
  metodo text not null check (metodo in ('yape', 'tarjeta')), operacion text not null check (char_length(operacion) between 4 and 40), monto numeric(8,2) not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobado', 'rechazado')), creado timestamptz not null default now(), revisado timestamptz, revisor uuid
);
create unique index pagos_operacion on public.pagos (metodo, operacion) where estado <> 'rechazado';  -- un comprobante no se usa dos veces
create unique index pagos_uno_pendiente on public.pagos (usuario) where estado = 'pendiente';

create table public.suscripciones (
  id bigint generated always as identity primary key, usuario uuid not null references auth.users on delete cascade, plan text not null references public.planes,
  pago bigint unique references public.pagos, minutos int, inicia timestamptz not null, vence timestamptz not null, check (vence > inicia)
);
create index on public.suscripciones (usuario, vence);

create table public.consumos (
  id uuid primary key default gen_random_uuid(), usuario uuid not null references auth.users on delete cascade,
  suscripcion bigint references public.suscripciones,  -- vacío = minutos de prueba
  segundos int not null check (segundos > 0), estado text not null default 'reservado' check (estado in ('reservado', 'hecho', 'devuelto')), creado timestamptz not null default now()
);
create index on public.consumos (usuario, suscripcion);

-- Seguridad por filas: cada persona ve solo lo suyo.
alter table public.ajustes enable row level security;
alter table public.planes enable row level security;
alter table public.administradores enable row level security;
alter table public.pagos enable row level security;
alter table public.suscripciones enable row level security;
alter table public.consumos enable row level security;
revoke all on public.ajustes, public.planes, public.administradores, public.pagos, public.suscripciones, public.consumos from anon, authenticated;
grant select on public.ajustes, public.planes to anon, authenticated;
grant select on public.pagos, public.suscripciones, public.consumos to authenticated;
create policy lectura on public.ajustes for select using (true);
create policy lectura on public.planes for select using (activo and precio is not null);
create policy lo_mio on public.pagos for select to authenticated using (usuario = (select auth.uid()));
create policy lo_mio on public.suscripciones for select to authenticated using (usuario = (select auth.uid()));
create policy lo_mio on public.consumos for select to authenticated using (usuario = (select auth.uid()));

create function public.mi_acceso() returns json language plpgsql stable security definer set search_path = '' as $$
declare yo uuid := auth.uid(); s public.suscripciones; usado bigint; tope bigint; hasta timestamptz;
begin
  if yo is null then raise exception 'Inicia sesión.'; end if;
  select * into s from public.suscripciones where usuario = yo and inicia <= now() and vence > now() order by vence limit 1;
  select coalesce(sum(segundos), 0) into usado from public.consumos where usuario = yo and suscripcion is not distinct from s.id
    and (estado = 'hecho' or (estado = 'reservado' and creado > now() - interval '6 hours'));  -- si cerró la pestaña a mitad, el saldo vuelve solo
  if s.id is null then select segundos_prueba into tope from public.ajustes; else tope := s.minutos * 60; end if;
  select max(vence) into hasta from public.suscripciones where usuario = yo and vence > now();
  return json_build_object('suscripcion', s.id, 'plan', (select nombre from public.planes where id = s.plan), 'vence', hasta, 'tope', tope, 'usado', usado,
    'disponible', case when tope is null then null else greatest(0, tope - usado) end,
    'pendiente', exists (select 1 from public.pagos where usuario = yo and estado = 'pendiente'), 'admin', exists (select 1 from public.administradores where usuario = yo));
end $$;

/* Aparta los segundos ANTES de crear el video; el candado evita gastar dos veces el mismo saldo desde dos pestañas. */
create function public.iniciar_exportacion(p_segundos int) returns uuid language plpgsql security definer set search_path = '' as $$
declare yo uuid := auth.uid(); a json; nuevo uuid;
begin
  if yo is null then raise exception 'Inicia sesión.'; end if;
  if p_segundos is null or p_segundos < 1 or p_segundos > 14400 then raise exception 'La duración no es válida.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(yo::text, 0));
  a := public.mi_acceso();
  if a->>'disponible' is not null and (a->>'disponible')::bigint < p_segundos then raise exception 'SIN_SALDO'; end if;
  insert into public.consumos (usuario, suscripcion, segundos) values (yo, (a->>'suscripcion')::bigint, p_segundos) returning id into nuevo;
  return nuevo;
end $$;

create function public.cerrar_exportacion(p_id uuid, p_bien boolean) returns void language sql security definer set search_path = '' as $$
  update public.consumos set estado = case when p_bien then 'hecho' else 'devuelto' end
  where id = p_id and usuario = auth.uid() and estado = 'reservado' and creado > now() - interval '6 hours';
$$;

create function public.enviar_pago(p_plan text, p_metodo text, p_operacion text) returns void language plpgsql security definer set search_path = '' as $$
declare pl public.planes;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
  select * into pl from public.planes where id = p_plan and activo and precio is not null;
  if pl.id is null then raise exception 'Ese plan no está disponible.'; end if;
  insert into public.pagos (usuario, plan, metodo, operacion, monto) values (auth.uid(), pl.id, p_metodo, upper(regexp_replace(p_operacion, '\s', '', 'g')), pl.precio);
exception when unique_violation then raise exception 'Ese pago ya fue enviado o tienes otro en revisión.';
  when check_violation then raise exception 'Revisa el número de operación.';
end $$;

create function public.exigir_admin() returns void language plpgsql stable security definer set search_path = '' as $$
begin if not exists (select 1 from public.administradores where usuario = auth.uid()) then raise exception 'No autorizado.' using errcode = '42501'; end if; end $$;

create function public.pagos_por_revisar() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exigir_admin();
  return (select coalesce(json_agg(json_build_object('id', p.id, 'correo', u.email, 'plan', pl.nombre, 'monto', p.monto, 'metodo', p.metodo, 'operacion', p.operacion, 'creado', p.creado) order by p.creado), '[]')
    from public.pagos p join auth.users u on u.id = p.usuario join public.planes pl on pl.id = p.plan where p.estado = 'pendiente');
end $$;

create function public.revisar_pago(p_id bigint, p_aprobar boolean) returns void language plpgsql security definer set search_path = '' as $$
declare pg public.pagos; pl public.planes; desde timestamptz;
begin
  perform public.exigir_admin();
  update public.pagos set estado = case when p_aprobar then 'aprobado' else 'rechazado' end, revisado = now(), revisor = auth.uid() where id = p_id and estado = 'pendiente' returning * into pg;
  if pg.id is null then raise exception 'Ese pago ya fue revisado.'; end if;
  if p_aprobar then
    select * into pl from public.planes where id = pg.plan;
    -- Si renueva antes de tiempo, el nuevo mes empieza cuando termina el actual: no pierde días.
    select greatest(now(), max(vence)) into desde from public.suscripciones where usuario = pg.usuario;
    desde := coalesce(desde, now());
    insert into public.suscripciones (usuario, plan, pago, minutos, inicia, vence) values (pg.usuario, pl.id, pg.id, pl.minutos, desde, desde + make_interval(days => pl.dias));
  end if;
end $$;

revoke execute on function public.mi_acceso(), public.iniciar_exportacion(int), public.cerrar_exportacion(uuid, boolean), public.enviar_pago(text, text, text), public.exigir_admin(), public.pagos_por_revisar(), public.revisar_pago(bigint, boolean) from public, anon, authenticated;
grant execute on function public.mi_acceso(), public.iniciar_exportacion(int), public.cerrar_exportacion(uuid, boolean), public.enviar_pago(text, text, text), public.pagos_por_revisar(), public.revisar_pago(bigint, boolean) to authenticated;
commit;
