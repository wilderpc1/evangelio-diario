-- Prueba de seguridad y saldos. Imita lo que Supabase ya trae (roles y auth.uid) en un PostgreSQL vacío.
\set ON_ERROR_STOP 1
\set QUIET 1
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
create schema auth; create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
\ir ../supabase/esquema.sql
create function public.debe_fallar(q text, parte text) returns void language plpgsql as $$
begin begin execute q; exception when others then if sqlerrm ilike '%' || parte || '%' then return; end if; raise exception 'Falló distinto: % (esperaba %)', sqlerrm, parte; end; raise exception 'Debió fallar: %', q; end $$;
grant execute on function public.debe_fallar(text, text) to anon, authenticated;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a', 'ana@ejemplo.pe'), ('00000000-0000-0000-0000-00000000000b', 'beto@ejemplo.pe'), ('00000000-0000-0000-0000-00000000000c', 'admin@ejemplo.pe');
insert into public.administradores values ('00000000-0000-0000-0000-00000000000c');
update public.planes set precio = 25 where id = 'basico';

set role anon;
select debe_fallar('select public.mi_acceso()', 'permission denied'); select debe_fallar('select * from public.pagos', 'permission denied');
do $$ begin assert (select count(*) from public.planes) = 1, 'solo se ven los planes con precio'; end $$;

set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select debe_fallar('insert into public.suscripciones (usuario, plan, inicia, vence) values (auth.uid(), ''ilimitado'', now(), now() + interval ''9 years'')', 'permission denied');
select debe_fallar('insert into public.administradores values (auth.uid())', 'permission denied');
select debe_fallar('update public.ajustes set segundos_prueba = 99999', 'permission denied');
select debe_fallar('select public.pagos_por_revisar()', 'No autorizado'); select debe_fallar('select public.revisar_pago(1, true)', 'No autorizado');
do $$ declare e uuid; begin
  assert (public.mi_acceso()->>'disponible')::int = 300, 'empieza con 5 minutos';
  e := public.iniciar_exportacion(200); assert (public.mi_acceso()->>'disponible')::int = 100, 'reserva';
  perform public.cerrar_exportacion(e, false); assert (public.mi_acceso()->>'disponible')::int = 300, 'si falla, devuelve';
  e := public.iniciar_exportacion(250); perform public.cerrar_exportacion(e, true); perform public.cerrar_exportacion(e, false);
  assert (public.mi_acceso()->>'disponible')::int = 50, 'lo ya creado no se devuelve';
end $$;
select debe_fallar('select public.iniciar_exportacion(51)', 'SIN_SALDO'); select debe_fallar('select public.iniciar_exportacion(-5)', 'no es válida');
select debe_fallar('select public.enviar_pago(''ilimitado'', ''yape'', ''12345678'')', 'no está disponible'); select debe_fallar('select public.enviar_pago(''basico'', ''yape'', ''1'')', 'número de operación');
select public.enviar_pago('basico', 'yape', ' 1234 5678 ') \g /dev/null
select debe_fallar('select public.enviar_pago(''basico'', ''yape'', ''99999999'')', 'otro en revisión');

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select debe_fallar('select public.enviar_pago(''basico'', ''yape'', ''12345678'')', 'ya fue enviado');
do $$ begin assert (select count(*) from public.pagos) = 0, 'Beto no ve los pagos de Ana'; assert (public.mi_acceso()->>'disponible')::int = 300, 'el consumo de Ana no afecta a Beto'; end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select public.revisar_pago((public.pagos_por_revisar()->0->>'id')::bigint, true) \g /dev/null
select debe_fallar('select public.revisar_pago(1, true)', 'ya fue revisado');

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin assert public.mi_acceso()->>'plan' = 'Básico' and (public.mi_acceso()->>'disponible')::int = 3600, 'el pago activa el plan con sus minutos completos'; end $$;
select public.enviar_pago('basico', 'tarjeta', 'MP-7788') \g /dev/null
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c'; select public.revisar_pago((public.pagos_por_revisar()->0->>'id')::bigint, true) \g /dev/null
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin assert (public.mi_acceso()->>'vence')::timestamptz > now() + interval '59 days', 'renovar antes suma días'; assert (public.mi_acceso()->>'disponible')::int = 3600, 'los minutos del segundo mes no se adelantan'; end $$;
reset role; update public.suscripciones set inicia = inicia - interval '90 days', vence = vence - interval '90 days';
set role authenticated;
do $$ begin assert public.mi_acceso()->>'plan' is null and (public.mi_acceso()->>'disponible')::int = 50, 'al vencer vuelve a lo que quedaba de prueba'; end $$;
select public.iniciar_exportacion(50) \g /dev/null
reset role; update public.consumos set creado = now() - interval '7 hours' where estado = 'reservado'; set role authenticated;
do $$ begin assert (public.mi_acceso()->>'disponible')::int = 50, 'una reserva abandonada se libera'; end $$;
reset role; \echo ACCESOS: todas las comprobaciones pasaron
