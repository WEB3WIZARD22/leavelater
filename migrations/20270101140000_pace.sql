-- The page tells patients when to leave home. For that it needs to know how fast the line really moves today:
-- the middle value of the last 10 visits. Before 3 visits we don't know, and the clinic's own guess is used.

-- It also says since when the person inside is there, so that the time to leave doesn't jump.
create or replace function private.show(line uuid) returns json language sql stable set search_path = '' as $$
  select json_build_object(
    'clinic', c.name, 'code', c.code, 'timezone', c.timezone, 'day', l.day, 'size', l.size, 'minutes', l.minutes,
    'keptOpen', l.kept_open, 'stopped', l.stopped,
    'full', private.free_number(l, false) is null,
    'inside', (select number from public.tickets where line_id = l.id and status = 'inside'),
    'waiting', coalesce((select json_agg(json_build_object('number', number, 'here', status = 'here') order by place, number)
                         from public.tickets where line_id = l.id and status in ('home', 'here')), '[]'),
    'seen', (select count(*) from public.tickets where line_id = l.id and status = 'done'),
    'moved', (select count(*) from public.records where line_id = l.id and kind in ('forward', 'back')),
    'record', coalesce((select json_agg(json_build_object('at', at, 'kind', kind, 'number', number, 'reason', reason)
                                        order by id desc) from public.records where line_id = l.id), '[]'),
    'calledAt', (select called_at from public.tickets where line_id = l.id and status = 'inside'),
    'pace', (select case when count(*) >= 3 then round((percentile_cont(0.5) within group (order by spent))::numeric, 1) end
             from (select extract(epoch from done_at - called_at) / 60 as spent from public.tickets
                   where line_id = l.id and status = 'done' order by done_at desc limit 10) lately),
    'now', now())
  from public.lines l join public.clinics c on c.id = l.clinic_id where l.id = line
$$;
