-- Función atómica de reserva (cupo o lista de espera).
-- Ejecutar UNA VEZ en el SQL Editor de Supabase. Propuesta del rol MCP: debe aprobarla el equipo.
-- Bloquea la fila de la clase (FOR UPDATE) para que dos reservas simultáneas no superen el cupo.
-- Usa el esquema real: reservas(id, id_clase, documento, estado, creada), estados: 'confirmada' | 'espera' | 'cancelada'.

create or replace function public.reservar_clase_atomica(p_documento text, p_id_clase bigint)
returns jsonb
language plpgsql
as $$
declare
  v_clase       public.clases%rowtype;
  v_socio       public.socios%rowtype;
  v_hoy         date := (now() at time zone 'America/Bogota')::date;
  v_estado_prev text;
  v_confirmadas int;
  v_espera      int;
  v_estado      text;
  v_pos         int;
begin
  select * into v_clase from public.clases where id = p_id_clase for update;
  if not found then
    return jsonb_build_object('resultado', 'clase_no_encontrada');
  end if;

  select * into v_socio from public.socios where documento = p_documento;
  if not found then
    return jsonb_build_object('resultado', 'socio_no_encontrado');
  end if;

  -- Regla de vigencia: el día del vencimiento todavía cuenta.
  if v_socio.fecha_vencimiento < v_hoy then
    return jsonb_build_object('resultado', 'membresia_vencida',
                              'fecha_vencimiento', v_socio.fecha_vencimiento);
  end if;

  -- Una reserva 'cancelada' no cuenta: el socio puede volver a reservar la misma clase.
  select estado into v_estado_prev from public.reservas
   where id_clase = p_id_clase and documento = p_documento and estado <> 'cancelada' limit 1;
  if found then
    return jsonb_build_object('resultado', 'ya_reservada', 'estado_actual', v_estado_prev);
  end if;

  select count(*) filter (where estado = 'confirmada'),
         count(*) filter (where estado = 'espera')
    into v_confirmadas, v_espera
    from public.reservas where id_clase = p_id_clase;

  if v_confirmadas < v_clase.cupo_maximo then
    v_estado := 'confirmada'; v_pos := null;
  else
    v_estado := 'espera';     v_pos := v_espera + 1;
  end if;

  insert into public.reservas (id_clase, documento, estado)
  values (p_id_clase, p_documento, v_estado);

  return jsonb_build_object(
    'resultado', v_estado,
    'posicion_espera', v_pos,
    'cupo_ocupado', case when v_estado = 'confirmada' then v_confirmadas + 1 else v_confirmadas end,
    'cupo_maximo', v_clase.cupo_maximo
  );
end;
$$;

-- Seguridad: solo la clave de servicio puede ejecutarla (permisos mínimos).
revoke execute on function public.reservar_clase_atomica(text, bigint) from public, anon, authenticated;
grant  execute on function public.reservar_clase_atomica(text, bigint) to service_role;
