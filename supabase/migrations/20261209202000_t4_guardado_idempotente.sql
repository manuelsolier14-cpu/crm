-- Ticket 4 · Guardar dos veces = guardar una vez
-- 1) Pedido + adelanto en UNA transacción con clave de idempotencia (la pantalla genera la clave al abrir el formulario
--    y la reutiliza en doble clic, reintentos y caídas de conexión).
-- 2) Etiquetas: poner/quitar con una función que no falla si dos pestañas lo hacen a la vez (la clave primaria
--    conversacion_id+etiqueta_id ya impide duplicados; antes la segunda pestaña recibía un error 409).
-- La sincronización con Unbox System sigue en su cola (envios_cola / erp_sync_error): es reintentable y se muestra en la ficha.

create table if not exists public.operaciones_idem (
  clave uuid primary key,
  tipo text not null,
  usuario uuid default auth.uid(),
  resultado jsonb,
  creado timestamptz not null default now()
);
alter table public.operaciones_idem enable row level security;
revoke all on public.operaciones_idem from anon, authenticated;

alter table public.pagos add column if not exists clave_idem uuid;
create unique index if not exists pagos_clave_idem_key on public.pagos (clave_idem) where clave_idem is not null;

create or replace function public.guardar_pedido_chat(
  p_clave uuid, p_conv uuid, p_pedido_id uuid, p_datos jsonb, p_pago jsonb default null,
  p_confirmar boolean default false, p_dni text default null, p_recibe text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_yo uuid := auth.uid(); v_res jsonb; v_pid uuid := p_pedido_id; v_pago uuid; v_conv conversaciones; v_contacto uuid; v_ins int;
begin
  if not es_miembro() then raise exception using errcode = '42501', message = 'sin_sesion'; end if;
  if p_clave is null then raise exception using errcode = '22023', message = 'falta_clave'; end if;
  select * into v_conv from conversaciones where id = p_conv;
  if v_conv.id is null then raise exception using errcode = 'P0002', message = 'chat_inexistente'; end if;
  if not (puede_ver_chat(p_conv) or v_conv.asignada_a is null) then raise exception using errcode = '42501', message = 'chat_ajeno'; end if;

  -- Idempotencia: la primera llamada con esta clave hace el trabajo; las siguientes devuelven el mismo resultado
  insert into operaciones_idem (clave, tipo, usuario) values (p_clave, 'pedido_chat', v_yo) on conflict (clave) do nothing;
  get diagnostics v_ins = row_count;
  if v_ins = 0 then
    select resultado into v_res from operaciones_idem where clave = p_clave for update;
    if v_res is not null then return v_res || jsonb_build_object('repetido', true); end if;
  end if;

  v_contacto := v_conv.contacto_id;
  if v_pid is not null then
    update pedidos set
      productos = coalesce(p_datos->'productos', productos), total = coalesce((p_datos->>'total')::numeric, total),
      tipo_entrega = p_datos->>'tipo_entrega', adelanto = coalesce((p_datos->>'adelanto')::numeric, adelanto), metodo_pago = p_datos->>'metodo_pago',
      courier = p_datos->>'courier', agencia_id = p_datos->>'agencia_id', agencia_nombre = p_datos->>'agencia_nombre', agencia_direccion = p_datos->>'agencia_direccion',
      recibe = p_datos->>'recibe', celular = p_datos->>'celular', departamento = p_datos->>'departamento', provincia = p_datos->>'provincia',
      distrito = p_datos->>'distrito', direccion = p_datos->>'direccion', referencia = p_datos->>'referencia'
    where id = v_pid and conversacion_id = p_conv;
    if not found then raise exception using errcode = 'P0002', message = 'pedido_inexistente'; end if;
  else
    insert into pedidos (contacto_id, conversacion_id, productos, total, tipo_entrega, adelanto, metodo_pago, courier, agencia_id, agencia_nombre, agencia_direccion,
                         recibe, celular, departamento, provincia, distrito, direccion, referencia, estado, asesora_id)
    values (v_contacto, p_conv, coalesce(p_datos->'productos', '[]'), coalesce((p_datos->>'total')::numeric, 0), p_datos->>'tipo_entrega', coalesce((p_datos->>'adelanto')::numeric, 0),
            p_datos->>'metodo_pago', p_datos->>'courier', p_datos->>'agencia_id', p_datos->>'agencia_nombre', p_datos->>'agencia_direccion',
            p_datos->>'recibe', p_datos->>'celular', p_datos->>'departamento', p_datos->>'provincia', p_datos->>'distrito', p_datos->>'direccion', p_datos->>'referencia',
            case when p_datos->>'tipo_entrega' = 'lima' or p_datos->>'metodo_pago' = 'contraentrega' then 'pendiente' else 'por_adelantar' end::estado_pedido, v_yo)
    returning id into v_pid;
  end if;

  if coalesce(p_dni, '') <> '' or coalesce(p_recibe, '') <> '' then
    update contactos set dni = coalesce(nullif(p_dni, ''), dni), nombre = coalesce(nombre, nullif(p_recibe, '')) where id = v_contacto;
  end if;

  -- Adelanto: uno solo por clave; si ya existe un pago del pedido con el mismo N.º de operación, se actualiza
  if p_pago is not null and coalesce((p_pago->>'monto')::numeric, 0) > 0 then
    select id into v_pago from pagos where pedido_id = v_pid and (clave_idem = p_clave or (operacion is not null and operacion = nullif(p_pago->>'operacion', ''))) limit 1;
    if v_pago is not null then
      update pagos set monto = (p_pago->>'monto')::numeric, metodo = p_pago->>'metodo', comprobante_ruta = coalesce(p_pago->>'comprobante_ruta', comprobante_ruta), comprobante_url = coalesce(p_pago->>'comprobante_url', comprobante_url),
             validado = validado or p_confirmar where id = v_pago;
    else
      insert into pagos (pedido_id, conversacion_id, monto, metodo, operacion, comprobante_ruta, comprobante_url, registrado_por, validado, verificacion, clave_idem)
      values (v_pid, p_conv, (p_pago->>'monto')::numeric, p_pago->>'metodo', nullif(p_pago->>'operacion', ''), p_pago->>'comprobante_ruta', p_pago->>'comprobante_url', v_yo, p_confirmar, 'asesora', p_clave)
      returning id into v_pago;
    end if;
  end if;

  if p_confirmar then
    update pedidos set estado = 'confirmado', confirmado_at = coalesce(confirmado_at, now()), asesora_id = v_yo, confirmado_por_tipo = 'asesora' where id = v_pid;
    update conversaciones set estado = 'confirmado', etapa = 'venta', etapa_actualizada = now(), monto_en_juego = coalesce((p_datos->>'total')::numeric, monto_en_juego) where id = p_conv;
  else
    update conversaciones set monto_en_juego = coalesce((p_datos->>'total')::numeric, monto_en_juego), etapa = 'calificado' where id = p_conv;
  end if;

  v_res := jsonb_build_object('pedido_id', v_pid, 'pago_id', v_pago, 'confirmado', p_confirmar, 'repetido', false);
  update operaciones_idem set resultado = v_res where clave = p_clave;
  return v_res;
end $$;

create or replace function public.poner_etiqueta(p_conv uuid, p_etiqueta uuid, p_poner boolean) returns uuid[]
language plpgsql security definer set search_path = public as $$
begin
  if not es_miembro() then raise exception using errcode = '42501', message = 'sin_sesion'; end if;
  if not puede_ver_chat(p_conv) and exists (select 1 from conversaciones where id = p_conv and asignada_a is not null) then
    raise exception using errcode = '42501', message = 'chat_ajeno'; end if;
  if p_poner then
    insert into conversacion_etiquetas (conversacion_id, etiqueta_id) values (p_conv, p_etiqueta) on conflict do nothing;
  else
    delete from conversacion_etiquetas where conversacion_id = p_conv and etiqueta_id = p_etiqueta;
  end if;
  return array(select etiqueta_id from conversacion_etiquetas where conversacion_id = p_conv order by etiqueta_id);
end $$;

revoke execute on function public.guardar_pedido_chat(uuid, uuid, uuid, jsonb, jsonb, boolean, text, text) from public, anon;
revoke execute on function public.poner_etiqueta(uuid, uuid, boolean) from public, anon;
grant execute on function public.guardar_pedido_chat(uuid, uuid, uuid, jsonb, jsonb, boolean, text, text) to authenticated, service_role;
grant execute on function public.poner_etiqueta(uuid, uuid, boolean) to authenticated, service_role;

-- Sincronización con Unbox System como paso reintentable: solo si está confirmado y todavía no tiene N.º en Unbox System
create or replace function public.reintentar_envio_erp(p_pedido uuid) returns text
language plpgsql security definer set search_path = public as $$
declare p pedidos;
begin
  select * into p from pedidos where id = p_pedido;
  if p.id is null then raise exception using errcode = 'P0002', message = 'pedido_inexistente'; end if;
  if not puede_ver_chat(p.conversacion_id) then raise exception using errcode = '42501', message = 'chat_ajeno'; end if;
  if p.erp_pedido_id is not null then return 'ya_esta'; end if;
  if p.estado <> 'confirmado' then raise exception using errcode = '22023', message = 'no_confirmado'; end if;
  update pedidos set erp_sync_error = null where id = p_pedido;
  perform erp_llamar(jsonb_build_object('accion', 'confirmar', 'pedido_id', p_pedido));
  return 'reenviado';
end $$;
revoke execute on function public.reintentar_envio_erp(uuid) from public, anon;
grant execute on function public.reintentar_envio_erp(uuid) to authenticated, service_role;
