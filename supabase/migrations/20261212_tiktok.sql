-- CRM UNBOX · TikTok Business Messaging
-- No aplicar hasta que TikTok apruebe la app y el dueño diga que sí.

create table if not exists public.tiktok_cuentas (
  business_id    text primary key,          -- open_id de la cuenta de empresa
  usuario        text,
  nombre         text,
  foto           text,
  access_token   text not null,
  refresh_token  text not null,
  expira         timestamptz,
  refresh_expira timestamptz,
  scope          text,
  activo         boolean not null default true,
  error          text,
  conectado_por  uuid,
  updated_at     timestamptz not null default now()
);
-- Los tokens solo los lee la función (clave de servicio): sin políticas = nadie más los ve
alter table public.tiktok_cuentas enable row level security;

create or replace function public.tiktok_cuentas_lista()
returns table (business_id text, usuario text, nombre text, foto text, activo boolean, error text, expira timestamptz, refresh_expira timestamptz, updated_at timestamptz)
language sql security definer set search_path = public as $$
  select business_id, usuario, nombre, foto, activo, error, expira, refresh_expira, updated_at
  from tiktok_cuentas where es_jefa() order by updated_at desc;
$$;

create or replace function public.tiktok_cuentas_nombres()
returns table (business_id text, usuario text, nombre text)
language sql security definer set search_path = public as $$
  select business_id, usuario, nombre from tiktok_cuentas where es_miembro();
$$;

create or replace function public.tiktok_cuenta_activar(p_business_id text, p_activo boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not es_jefa() then raise exception 'Solo una jefa puede cambiar esto'; end if;
  update tiktok_cuentas set activo = p_activo, updated_at = now() where business_id = p_business_id;
end $$;

revoke all on function public.tiktok_cuentas_lista() from public, anon;
revoke all on function public.tiktok_cuentas_nombres() from public, anon;
revoke all on function public.tiktok_cuenta_activar(text, boolean) from public, anon;
grant execute on function public.tiktok_cuentas_lista() to authenticated;
grant execute on function public.tiktok_cuentas_nombres() to authenticated;
grant execute on function public.tiktok_cuenta_activar(text, boolean) to authenticated;

-- Interruptor: arranca apagado
insert into public.ajustes (clave, valor) values ('tiktok_activo', 'no') on conflict (clave) do nothing;

-- Renovar tokens cada 6 h (TikTok los da por ~24 h)
select cron.schedule('tiktok-refrescar', '17 */6 * * *', $$
  select net.http_post(
    url := 'https://vqkeoibwqzlyudbuonxv.supabase.co/functions/v1/tiktok-mensajes',
    headers := jsonb_build_object('Content-Type','application/json','x-clave',(select valor from public.ajustes where clave='erp_puente_clave')),
    body := '{"accion":"refrescar"}'::jsonb
  );
$$);
