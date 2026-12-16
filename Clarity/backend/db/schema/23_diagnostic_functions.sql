-- Cola de trabajos de IA del examen diagnóstico.

-- Crea un trabajo salvo que ya haya uno activo con la misma llave (en ese caso devuelve null).
create function public.enqueue_diagnostic_job(p_kind text, p_company_id uuid, p_bank_id uuid, p_variant_no integer, p_user_id uuid,
  p_position_key text, p_dedupe_key text, p_priority integer, p_requested_by uuid, p_requested_via text, p_correlation_id uuid)
returns uuid language plpgsql set search_path = public as $$
declare v_id uuid;
begin
  insert into public.diagnostic_generation_jobs
    (kind, company_id, bank_id, variant_no, user_id, position_key, dedupe_key, priority, requested_by, requested_via, correlation_id)
  values
    (p_kind, p_company_id, p_bank_id, p_variant_no, p_user_id, p_position_key, p_dedupe_key, p_priority, p_requested_by, p_requested_via, p_correlation_id)
  on conflict (dedupe_key) where status in ('queued', 'running', 'waiting_quota', 'retrying', 'held') do nothing
  returning id into v_id;
  return v_id;
end;
$$;

-- Toma el siguiente trabajo listo (prioridad 0 primero, luego por antigüedad) y lo arrienda unos segundos.
-- Recupera los que quedaron "en curso" con el arriendo vencido (el proceso se cayó): eso cuenta como un intento.
-- `for update skip locked`: dos procesos nunca toman el mismo trabajo.
create function public.claim_diagnostic_job(p_worker text, p_lease_seconds integer)
returns setof public.diagnostic_generation_jobs language plpgsql set search_path = public as $$
begin
  return query
  with next as (
    select id, status as previous_status from public.diagnostic_generation_jobs
     where (status in ('queued', 'retrying', 'waiting_quota') and next_attempt_at <= now())
        or (status = 'running' and locked_until < now())
     order by priority, created_at
     limit 1
     for update skip locked
  )
  update public.diagnostic_generation_jobs j
     set status = 'running', locked_by = p_worker, locked_until = now() + make_interval(secs => p_lease_seconds),
         started_at = coalesce(j.started_at, now()),
         attempts = case when next.previous_status = 'running' then j.attempts + 1 else j.attempts end
    from next
   where j.id = next.id
  returning j.*;
end;
$$;
