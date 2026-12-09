-- Ticket 1 · Cerrar el acceso público
-- Consumidores revisados antes de cambiar permisos:
--   cobranza_prioridad  → cobranza.html (bandeja y cerrados), index.html (sugerencias de cobranza en el chat),
--                         vista cobranza_avance_hoy (plata en riesgo). Todos con sesión iniciada.
--   cobranza_avance_hoy / cobranza_llamadas_hoy → cobranza.html (avance diario y llamadas). Con sesión.
--   tmp_restaurar_*     → ningún consumidor (ni funciones, ni cron, ni páginas): restos de una restauración.
--   Sin sesión el CRM solo usa: rpc email_login (login por usuario) e insertar en errores_web (reporte de errores).
-- Funciones SECURITY DEFINER: todas validan es_miembro()/es_jefa() por dentro o son de triggers; igual se les quita
-- EXECUTE a PUBLIC/anon para que una sesión anónima no pueda llamarlas (los triggers no necesitan ese permiso).

begin;

-- 1) Tablas temporales: nadie desde la API
alter table public.tmp_restaurar_body enable row level security;
alter table public.tmp_restaurar_plan enable row level security;
alter table public.tmp_restaurar_resp enable row level security;
revoke all on public.tmp_restaurar_body, public.tmp_restaurar_plan, public.tmp_restaurar_resp from anon, authenticated;

-- 2) Sesión anónima: sin acceso a tablas ni vistas (salvo reportar errores del navegador)
revoke all on all tables in schema public from anon;
grant insert on public.errores_web to anon;
grant usage on sequence public.errores_web_id_seq to anon;
alter default privileges in schema public revoke all on tables from anon;

-- 3) Vistas de Cobranza: respetan los permisos de quien consulta (antes ignoraban RLS)
alter view public.cobranza_prioridad set (security_invoker = on);
alter view public.cobranza_llamadas_hoy set (security_invoker = on);
alter view public.cobranza_avance_hoy set (security_invoker = on);
revoke insert, update, delete, truncate, references, trigger on public.cobranza_prioridad, public.cobranza_llamadas_hoy, public.cobranza_avance_hoy from authenticated;
do $$ begin
  if to_regclass('public.app_por_terminar') is not null then
    execute 'alter view public.app_por_terminar set (security_invoker = on)';
  end if;
end $$;

-- 4) Cobranza trabaja en equipo: con la vista ya sujeta a RLS, el equipo de cobranza debe seguir viendo todos los casos
drop policy if exists cobranza_ver on public.cobranza_casos;
create policy cobranza_ver on public.cobranza_casos for select to authenticated
  using ((select es_jefa()) or (select es_cobranza()) or cobrador_id = (select auth.uid()) or (select mi_rol())::text = 'despacho');
drop policy if exists cobranza_editar on public.cobranza_casos;
create policy cobranza_editar on public.cobranza_casos for update to authenticated
  using ((select es_jefa()) or (select es_cobranza()) or cobrador_id = (select auth.uid()));
drop policy if exists cobranza_jefa_crea on public.cobranza_casos;
create policy cobranza_jefa_crea on public.cobranza_casos for insert to authenticated with check ((select es_jefa()));
drop policy if exists gestiones_ver on public.cobranza_gestiones;
create policy gestiones_ver on public.cobranza_gestiones for select to authenticated
  using ((select es_jefa()) or (select es_cobranza()) or exists (select 1 from cobranza_casos c where c.id = cobranza_gestiones.caso_id and c.cobrador_id = (select auth.uid())));
drop policy if exists gestiones_crear on public.cobranza_gestiones;
create policy gestiones_crear on public.cobranza_gestiones for insert to authenticated
  with check (usuario_id = (select auth.uid()) and ((select es_jefa()) or (select es_cobranza()) or exists (select 1 from cobranza_casos c where c.id = cobranza_gestiones.caso_id and c.cobrador_id = (select auth.uid()))));
drop policy if exists metas_jefa on public.cobranza_metas;
create policy metas_jefa on public.cobranza_metas for all to authenticated using ((select es_jefa())) with check ((select es_jefa()));
drop policy if exists metas_ver on public.cobranza_metas;
create policy metas_ver on public.cobranza_metas for select to authenticated using ((select es_jefa()) or (select es_cobranza()) or usuario_id = (select auth.uid()));
drop policy if exists cap_leer on public.cobranza_alertas_pago;
create policy cap_leer on public.cobranza_alertas_pago for select to authenticated using ((select es_miembro()));
drop policy if exists cap_atender on public.cobranza_alertas_pago;
create policy cap_atender on public.cobranza_alertas_pago for update to authenticated using ((select es_miembro())) with check ((select es_miembro()));

-- 5) Pagos (y su comprobante): solo jefas, cobranza, despacho y la asesora dueña del chat o quien lo registró
create or replace function public.puede_ver_chat(p_conv uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select rol in ('admin','supervisora','cobranza','despacho') from perfiles where id = auth.uid() and activo), false)
      or exists (select 1 from conversaciones where id = p_conv and asignada_a = auth.uid());
$$;
drop policy if exists "miembros leen pagos" on public.pagos;
create policy "miembros leen pagos" on public.pagos for select to authenticated
  using ((select es_miembro()) and (registrado_por = (select auth.uid()) or puede_ver_chat(conversacion_id)));
alter table public.pagos add column if not exists comprobante_ruta text;
comment on column public.pagos.comprobante_ruta is 'Ruta del comprobante en el bucket privado «comprobantes» ({conversacion_id}/{archivo}). comprobante_url queda solo para enlaces antiguos.';

-- 6) Comprobantes en almacenamiento privado (bucket «comprobantes», ruta {conversacion_id}/{archivo})
insert into storage.buckets (id, name, public) values ('comprobantes', 'comprobantes', false)
  on conflict (id) do update set public = false;
create or replace function public.puede_ver_comprobante(p_ruta text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  begin v := split_part(p_ruta, '/', 1)::uuid; exception when others then return false; end;
  return puede_ver_chat(v);
end $$;
drop policy if exists comprobantes_leer on storage.objects;
create policy comprobantes_leer on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and public.puede_ver_comprobante(name));
drop policy if exists comprobantes_subir on storage.objects;
create policy comprobantes_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and public.puede_ver_comprobante(name));

-- 7) Funciones: nadie sin sesión puede ejecutarlas (salvo email_login, que usa la pantalla de inicio)
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
grant execute on function public.email_login(text) to anon;
alter default privileges in schema public revoke execute on functions from public, anon;

commit;
