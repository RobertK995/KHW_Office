-- Additive migration. Run once before publishing the Hallenmiete app update.
-- Keep RLS and the caller's existing permissions; never runs as the owner.
create or replace function public.khw_commit_venue_stand(p_checks jsonb, p_rows jsonb, p_tab text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if jsonb_typeof(p_checks) is distinct from 'array' or jsonb_typeof(p_rows) is distinct from 'array'
    or jsonb_array_length(p_checks) > 4000 or jsonb_array_length(p_rows) > 4000 then
    raise exception 'Ungültige Spielstandsänderung';
  end if;
  -- Serialize against other requests, including normal stand upserts.
  lock table public.khw_stand in share row exclusive mode;
  if exists (
    select 1 from jsonb_to_recordset(p_checks) as e(k text, present boolean, v jsonb)
    left join public.khw_stand s on s.schluessel = e.k
    where (s.schluessel is not null) is distinct from e.present
       or (e.present and s.daten::jsonb is distinct from e.v)
  ) then return false; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_rows) as n(k text, present boolean)
    where not exists (select 1 from jsonb_to_recordset(p_checks) as e(k text) where e.k = n.k)
  ) then raise exception 'Spielstandsänderung ohne Vergleich'; end if;
  delete from public.khw_stand s using jsonb_to_recordset(p_rows) as n(k text, present boolean)
    where not n.present and s.schluessel = n.k;
  insert into public.khw_stand (schluessel, daten, geaendert_am, geaendert_von)
    select n.k, n.v, statement_timestamp(), p_tab
    from jsonb_to_recordset(p_rows) as n(k text, present boolean, v jsonb) where n.present
    on conflict (schluessel) do update set daten = excluded.daten, geaendert_am = excluded.geaendert_am, geaendert_von = excluded.geaendert_von;
  return true;
end;
$$;
revoke all on function public.khw_commit_venue_stand(jsonb,jsonb,text) from public, anon;
grant execute on function public.khw_commit_venue_stand(jsonb,jsonb,text) to authenticated;
