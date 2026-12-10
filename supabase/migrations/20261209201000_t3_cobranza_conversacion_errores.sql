-- Ticket 3 · cobranza_conversacion devuelve un error distinto para cada caso
--   P0002 → el caso no existe        (pantalla: "No encontré ese cliente de cobranza")
--   42501 → acceso denegado          (pantalla: "Este cliente no es de tu cartera")
--   22023 → celular inválido o vacío (pantalla: "Este cliente no tiene un celular válido")
create or replace function public.cobranza_conversacion(p_caso uuid) returns uuid
language plpgsql security definer set search_path to 'public' as $f$
declare c cobranza_casos; v_tel text; v_contacto uuid; v_conv uuid;
begin
  select * into c from cobranza_casos where id = p_caso;
  if c.id is null then
    raise exception using errcode = 'P0002', message = 'caso_inexistente', detail = 'No encontré ese cliente de cobranza';
  end if;
  if not (es_jefa() or es_cobranza() or c.cobrador_id = auth.uid()) then
    raise exception using errcode = '42501', message = 'acceso_denegado', detail = 'Este cliente no es de tu cartera';
  end if;
  v_tel := regexp_replace(coalesce(c.celular, ''), '\D', '', 'g');
  if length(v_tel) < 9 or right(v_tel, 9) !~ '^9\d{8}$' then
    raise exception using errcode = '22023', message = 'celular_invalido', detail = 'Este cliente no tiene un celular válido';
  end if;
  v_tel := '51' || right(v_tel, 9);
  select id into v_contacto from contactos where right(regexp_replace(telefono, '\D', '', 'g'), 9) = right(v_tel, 9) order by created_at limit 1;
  if v_contacto is null then
    insert into contactos (telefono, nombre) values (v_tel, c.cliente) returning id into v_contacto;
  end if;
  select id into v_conv from conversaciones where contacto_id = v_contacto order by ultima_actividad desc limit 1;
  if v_conv is null then
    insert into conversaciones (contacto_id, asignada_a, motivo, modo_ia)
      values (v_contacto, coalesce(c.cobrador_id, auth.uid()), 'Cobranza: pedido ' || c.numero, 'copiloto') returning id into v_conv;
  end if;
  return v_conv;
end $f$;
revoke execute on function public.cobranza_conversacion(uuid) from public, anon;
grant execute on function public.cobranza_conversacion(uuid) to authenticated, service_role;
