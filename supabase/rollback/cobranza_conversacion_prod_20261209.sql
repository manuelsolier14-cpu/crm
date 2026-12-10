-- Definición de producción de cobranza_conversacion al 9 dic 2026 (antes de t3). Re-aplicar para revertir t3.
CREATE OR REPLACE FUNCTION public.cobranza_conversacion(p_caso uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c cobranza_casos; v_tel text; v_contacto uuid; v_conv uuid;
begin
  select * into c from cobranza_casos where id = p_caso;
  if c.id is null then raise exception 'No encontré el cliente'; end if;
  if not (es_jefa() or es_cobranza() or c.cobrador_id = auth.uid()) then raise exception 'Este cliente no es tuyo'; end if;
  v_tel := regexp_replace(coalesce(c.celular,''), '\D', '', 'g');
  if length(v_tel) < 9 then raise exception 'Este cliente todavía no tiene celular'; end if;
  v_tel := '51' || right(v_tel, 9);
  select id into v_contacto from contactos where right(regexp_replace(telefono,'\D','','g'), 9) = right(v_tel, 9) order by created_at limit 1;
  if v_contacto is null then
    insert into contactos (telefono, nombre) values (v_tel, c.cliente) returning id into v_contacto;
  end if;
  select id into v_conv from conversaciones where contacto_id = v_contacto order by ultima_actividad desc limit 1;
  if v_conv is null then
    insert into conversaciones (contacto_id, asignada_a, motivo)
      values (v_contacto, coalesce(c.cobrador_id, auth.uid()), 'Cobranza: pedido ' || c.numero) returning id into v_conv;
    update conversaciones set modo_ia = 'copiloto' where id = v_conv;
  end if;
  return v_conv;
end $function$;
