-- REVERSIÓN de t1 (acceso público), t3 (errores cobranza_conversacion) y t4 (guardado idempotente).
-- Devuelve permisos y políticas EXACTAMENTE como estaban en producción el 9 dic 2026 (leídas de pg_policies).
-- No borra datos: deja la columna pagos.comprobante_ruta, la tabla operaciones_idem y el bucket «comprobantes»
-- (sin efecto si el frontend anterior vuelve a estar publicado). Ejecutar en una sola transacción.
begin;

-- t4: funciones nuevas (el frontend anterior no las usa)
drop function if exists public.guardar_pedido_chat(uuid, uuid, uuid, jsonb, jsonb, boolean, text, text);
drop function if exists public.poner_etiqueta(uuid, uuid, boolean);
drop function if exists public.reintentar_envio_erp(uuid);

-- t1: permisos de anon y funciones (estado previo: todo concedido por defecto)
grant select, insert, update, delete, truncate, references, trigger on all tables in schema public to anon;
alter default privileges in schema public grant all on tables to anon;
grant execute on all functions in schema public to public, anon;
alter default privileges in schema public grant execute on functions to public, anon;
grant select, insert, update, delete on public.tmp_restaurar_body, public.tmp_restaurar_plan, public.tmp_restaurar_resp to anon, authenticated;
alter table public.tmp_restaurar_body disable row level security;
alter table public.tmp_restaurar_plan disable row level security;
alter table public.tmp_restaurar_resp disable row level security;

-- t1: vistas como estaban (sin security_invoker)
alter view public.cobranza_prioridad reset (security_invoker);
alter view public.cobranza_llamadas_hoy reset (security_invoker);
alter view public.cobranza_avance_hoy reset (security_invoker);
grant all on public.cobranza_prioridad, public.cobranza_llamadas_hoy, public.cobranza_avance_hoy to anon, authenticated;

-- t1: políticas originales (roles {public})
drop policy if exists cobranza_ver on public.cobranza_casos;
create policy cobranza_ver on public.cobranza_casos for select using (((select es_jefa()) or (cobrador_id = (select auth.uid())) or (((select mi_rol()))::text = 'despacho'::text)));
drop policy if exists cobranza_editar on public.cobranza_casos;
create policy cobranza_editar on public.cobranza_casos for update using (((select es_jefa()) or (cobrador_id = (select auth.uid()))));
drop policy if exists cobranza_jefa_crea on public.cobranza_casos;
create policy cobranza_jefa_crea on public.cobranza_casos for insert with check ((select es_jefa()));
drop policy if exists gestiones_ver on public.cobranza_gestiones;
create policy gestiones_ver on public.cobranza_gestiones for select using (((select es_jefa()) or exists (select 1 from cobranza_casos c where c.id = cobranza_gestiones.caso_id and c.cobrador_id = (select auth.uid()))));
drop policy if exists gestiones_crear on public.cobranza_gestiones;
create policy gestiones_crear on public.cobranza_gestiones for insert with check (((usuario_id = (select auth.uid())) and ((select es_jefa()) or exists (select 1 from cobranza_casos c where c.id = cobranza_gestiones.caso_id and c.cobrador_id = (select auth.uid())))));
drop policy if exists metas_jefa on public.cobranza_metas;
create policy metas_jefa on public.cobranza_metas for all using ((select es_jefa())) with check ((select es_jefa()));
drop policy if exists metas_ver on public.cobranza_metas;
create policy metas_ver on public.cobranza_metas for select using (((select es_jefa()) or (usuario_id = (select auth.uid()))));
drop policy if exists cap_leer on public.cobranza_alertas_pago;
create policy cap_leer on public.cobranza_alertas_pago for select using ((select es_miembro()));
drop policy if exists cap_atender on public.cobranza_alertas_pago;
create policy cap_atender on public.cobranza_alertas_pago for update using ((select es_miembro())) with check ((select es_miembro()));
drop policy if exists "miembros leen pagos" on public.pagos;
create policy "miembros leen pagos" on public.pagos for select to authenticated using ((select es_miembro()));

-- t1: storage de comprobantes privados (el bucket y sus archivos se conservan)
drop policy if exists comprobantes_leer on storage.objects;
drop policy if exists comprobantes_subir on storage.objects;

commit;

-- t3: volver a la versión anterior de cobranza_conversacion → re-aplicar la definición guardada en
--     supabase/rollback/cobranza_conversacion_prod_20261209.sql (se captura con pg_get_functiondef justo antes de publicar).
-- Frontend: en GitHub, revertir el merge de la rama fix/seguridad-estabilidad en main (git revert -m 1 <merge>) y GitHub Pages
--     vuelve a servir la versión anterior en ~1 minuto.
