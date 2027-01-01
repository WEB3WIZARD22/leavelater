-- Patients choose their clinic from a list, so nobody has to know a code.
-- The list has only what patients need: the name, and if the line is open. A clinic can hide itself.

alter table public.clinics add column listed boolean not null default true;

create function public.list_clinics() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('name', name, 'code', code, 'state', state, 'waiting', waiting)
                           order by state = 'closed', lower(name), code), '[]')
  from (
    select c.name, c.code,
      case when l.id is null or not l.opened then 'closed'
           when private.free_number(l, false) is null then 'full' else 'open' end as state,
      (select count(*) from public.tickets t where t.line_id = l.id and t.status in ('home', 'here')) as waiting
    from public.clinics c
    left join public.lines l on l.clinic_id = c.id and l.day = private.today(c.timezone)
    -- A clinic that was not used for 30 days is not shown any more. It comes back when it opens a line.
    where c.listed and (c.created_at > now() - interval '30 days'
      or exists (select 1 from public.lines x where x.clinic_id = c.id and x.day >= current_date - 30))
    order by (l.id is null), lower(c.name) limit 300
  ) found
$$;

create or replace function public.my_clinic() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('name', name, 'code', code, 'gateCode', gate_code, 'timezone', timezone, 'listed', listed)
  from public.clinics where owner_id = auth.uid()
$$;

create function public.show_in_list(show boolean) returns json
language plpgsql security definer set search_path = '' as $$
begin
  update public.clinics set listed = coalesce(show, true) where owner_id = auth.uid();
  if not found then raise exception 'no_clinic_yet'; end if;
  return public.my_clinic();
end $$;

revoke all on function public.list_clinics(), public.show_in_list(boolean) from public, anon, authenticated;
grant execute on function public.list_clinics() to anon, authenticated;
grant execute on function public.show_in_list(boolean) to authenticated;
