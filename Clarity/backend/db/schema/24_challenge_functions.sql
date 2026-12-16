-- Desafíos: guardar el avance con su historial y publicar o retirar un desafío.

-- `p_expected_revision` es la revisión que leyó el servidor (0 si la persona no había empezado). Si otra petición la
-- cambió entretanto, no se guarda nada y se responde CHALLENGE_CONFLICT para que el servidor vuelva a leer.
create function public.save_challenge_progress(p_user_id uuid, p_company_id uuid, p_challenge_id text, p_expected_revision integer,
  p_progress jsonb, p_events jsonb)
returns public.challenge_progress language plpgsql set search_path = public as $$
declare saved public.challenge_progress;
begin
  if jsonb_typeof(p_events) is distinct from 'array' then raise exception 'CHALLENGE_EVENTS_INVALID'; end if;
  if p_expected_revision = 0 then
    insert into public.challenge_progress (user_id, company_id, challenge_id, version, state, runs, first_score, best_score, completed_at)
    values (p_user_id, p_company_id, p_challenge_id, (p_progress->>'version')::integer, p_progress->'state',
            (p_progress->>'runs')::integer, (p_progress->>'first_score')::integer, (p_progress->>'best_score')::integer,
            (p_progress->>'completed_at')::timestamptz)
    on conflict do nothing
    returning * into saved;
  else
    update public.challenge_progress
       set version = (p_progress->>'version')::integer, state = p_progress->'state', runs = (p_progress->>'runs')::integer,
           first_score = (p_progress->>'first_score')::integer, best_score = (p_progress->>'best_score')::integer,
           completed_at = (p_progress->>'completed_at')::timestamptz, revision = revision + 1, updated_at = now()
     where user_id = p_user_id and company_id = p_company_id and challenge_id = p_challenge_id and revision = p_expected_revision
    returning * into saved;
  end if;
  if saved is null then raise exception 'CHALLENGE_CONFLICT'; end if;

  insert into public.challenge_events (user_id, company_id, challenge_id, version, kind, payload)
  select p_user_id, p_company_id, p_challenge_id, saved.version, event->>'kind', coalesce(event->'payload', '{}'::jsonb)
    from jsonb_array_elements(p_events) as event;
  return saved;
end;
$$;

create function public.set_challenge_publication(p_challenge_id text, p_status text, p_version integer, p_changed_by uuid)
returns public.challenge_publications language plpgsql set search_path = public as $$
declare saved public.challenge_publications;
begin
  insert into public.challenge_publications (challenge_id, status, version, changed_by, changed_at)
  values (p_challenge_id, p_status, p_version, p_changed_by, now())
  on conflict (challenge_id) do update
    set status = excluded.status, version = excluded.version, changed_by = excluded.changed_by, changed_at = excluded.changed_at
  returning * into saved;
  insert into public.challenge_publication_log (challenge_id, status, version, changed_by) values (p_challenge_id, p_status, p_version, p_changed_by);
  return saved;
end;
$$;
