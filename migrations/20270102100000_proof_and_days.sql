-- Three things that our first tester missed:
-- 1. Proof: every number has a secret code. Only its phone and the desk see it, so nobody can say "that number is mine".
-- 2. A pause: the clinic says when the line goes on, and every phone counts from then.
-- 3. Another day: when the clinic can't see everybody, the people who wait keep their order and are first on the new day.

create function private.new_proof() returns int language sql volatile set search_path = '' as
$$ select 1000 + (('x' || substr(md5(gen_random_uuid()::text), 1, 7))::bit(28)::int % 9000) $$;

alter table public.tickets
  add column proof      int not null default private.new_proof() check (proof between 1000 and 9999),
  add column carried    boolean not null default false,  -- this person comes from an earlier day
  add column was        int,                             -- the number on that earlier day
  add column owner_line uuid;                            -- the line for which the fingerprint of the phone was made
alter table public.tickets drop constraint tickets_status_check;
alter table public.tickets add constraint tickets_status_check
  check (status in ('home', 'here', 'inside', 'done', 'closed', 'returned', 'moved'));

alter table public.lines
  add column opened       boolean not null default true,  -- false: planned for people from an earlier day, not open yet
  add column starts_at    timestamptz,
  add column paused_until timestamptz,
  add column carried      int not null default 0,         -- how many people came from an earlier day
  add column carried_from date,
  add column moved_people int not null default 0,         -- how many people went to another day
  add column moved_to     date;

alter table public.records
  add column day    date,
  add column people int,
  add column until  timestamptz;
alter table public.records drop constraint records_kind_check;
alter table public.records add constraint records_kind_check check (kind in
  ('forward', 'back', 'missed', 'closed', 'reopened', 'desk', 'returned', 'opened', 'stopped', 'restarted',
   'moved_day', 'carried', 'paused', 'resumed'));

-- The second lock ---------------------------------------------------------------------------------------------------------

create or replace function private.guard_ticket_insert() returns trigger language plpgsql set search_path = '' as $$
declare l public.lines;
begin
  select * into l from public.lines where id = new.line_id;
  if new.place <> new.number or new.missed <> 0 or new.status not in ('home', 'here') then
    raise exception 'new_numbers_start_in_their_own_place';
  end if;
  if new.carried then
    if l.opened or private.reason() is distinct from 'day' or new.status <> 'home' then
      raise exception 'only_a_planned_day_takes_people_over';
    end if;
    return new;
  end if;
  if l.stopped or new.number > l.size or new.number <= l.called_place then
    raise exception 'number_not_available';
  end if;
  if new.number % 3 = 0 and not new.from_desk and not l.kept_open then
    raise exception 'number_is_kept_for_the_desk';
  end if;
  return new;
end $$;

create function private.guard_ticket_day() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.proof, new.carried, new.was, new.owner_line) is distinct from (old.proof, old.carried, old.was, old.owner_line) then
    raise exception 'a_number_cannot_change_owner';
  end if;
  if old.status = 'moved' and new.status <> 'moved' then raise exception 'this_number_has_another_day'; end if;
  if new.status = 'moved' and old.status <> 'moved'
     and (old.status not in ('home', 'here') or private.reason() is distinct from 'day') then
    raise exception 'reason_needed';
  end if;
  return new;
end $$;
create trigger guard_day before update on public.tickets for each row execute function private.guard_ticket_day();

create or replace function private.record_ticket() returns trigger language plpgsql set search_path = '' as $$
declare what text;
begin
  if tg_op = 'INSERT' then
    if new.from_desk and not new.carried then
      insert into public.records (line_id, kind, number) values (new.line_id, 'desk', new.number);
    end if;
    return null;
  end if;
  what := case
    when new.status = 'moved' then null  -- the line itself records this, once for everybody
    when new.status = 'closed' and old.status <> 'closed' then 'closed'
    when new.status = 'returned' and old.status <> 'returned' then 'returned'
    when old.status in ('done', 'closed', 'returned') and new.status in ('home', 'here') then 'reopened'
    when new.place < old.place then 'forward'
    when new.place > old.place then 'back'
    when new.missed <> old.missed then 'missed'
    when old.status = 'inside' and new.status in ('home', 'here') then 'reopened'
  end;
  if what is not null then
    insert into public.records (line_id, kind, number, reason)
    values (new.line_id, what, new.number, case when what <> 'returned' then private.reason() end);
  end if;
  return null;
end $$;

-- A planned day can still change. From the moment it opens, its day and size are fixed, like every other line.
create or replace function private.guard_line_update() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.id, new.clinic_id) is distinct from (old.id, old.clinic_id)
     or (old.opened and ((new.day, new.size) is distinct from (old.day, old.size) or not new.opened))
     or new.called_place < old.called_place or (old.kept_open and not new.kept_open)
     or new.carried < old.carried or new.moved_people < old.moved_people then
    raise exception 'this_part_of_the_line_cannot_change';
  end if;
  if new.kept_open and not old.kept_open then
    insert into public.records (line_id, kind, reason) values (new.id, 'opened', 'opened');
  end if;
  if new.moved_to is distinct from old.moved_to or new.moved_people <> old.moved_people then
    insert into public.records (line_id, kind, day, people)
    values (new.id, 'moved_day', new.moved_to, new.moved_people);
  elsif new.stopped <> old.stopped and new.opened = old.opened then
    insert into public.records (line_id, kind) values (new.id, case when new.stopped then 'stopped' else 'restarted' end);
  end if;
  if new.carried <> old.carried then
    insert into public.records (line_id, kind, day, people) values (new.id, 'carried', new.carried_from, new.carried);
  end if;
  if new.paused_until is distinct from old.paused_until then
    if new.paused_until is not null then
      insert into public.records (line_id, kind, until) values (new.id, 'paused', new.paused_until);
    elsif old.paused_until > now() then
      insert into public.records (line_id, kind) values (new.id, 'resumed');
    end if;
  end if;
  return new;
end $$;

-- What everybody sees: still numbers only -----------------------------------------------------------------------------------

create or replace function private.show(line uuid) returns json language sql stable set search_path = '' as $$
  select json_build_object(
    'clinic', c.name, 'code', c.code, 'timezone', c.timezone, 'day', l.day, 'size', l.size, 'minutes', l.minutes,
    'keptOpen', l.kept_open, 'stopped', l.stopped,
    'full', private.free_number(l, false) is null,
    'planned', not l.opened, 'startsAt', l.starts_at, 'pausedUntil', l.paused_until,
    'movedTo', l.moved_to,
    'shifted', coalesce((select json_agg(number order by number) from public.tickets
                         where line_id = l.id and status = 'moved'), '[]'),
    'inside', (select number from public.tickets where line_id = l.id and status = 'inside'),
    'waiting', coalesce((select json_agg(case when was is null then json_build_object('number', number, 'here', status = 'here')
                                         else json_build_object('number', number, 'here', status = 'here', 'was', was) end
                                         order by place, number)
                         from public.tickets where line_id = l.id and status in ('home', 'here')), '[]'),
    'seen', (select count(*) from public.tickets where line_id = l.id and status = 'done'),
    'moved', (select count(*) from public.records where line_id = l.id and kind in ('forward', 'back')),
    'record', coalesce((select json_agg(case when kind in ('moved_day', 'carried', 'paused')
                          then json_build_object('at', at, 'kind', kind, 'number', number, 'reason', reason,
                                                 'day', day, 'people', people, 'until', until)
                          else json_build_object('at', at, 'kind', kind, 'number', number, 'reason', reason) end
                        order by id desc) from public.records where line_id = l.id), '[]'),
    'calledAt', (select called_at from public.tickets where line_id = l.id and status = 'inside'),
    'pace', (select case when count(*) >= 3 then round((percentile_cont(0.5) within group (order by spent))::numeric, 1) end
             from (select extract(epoch from done_at - called_at) / 60 as spent from public.tickets
                   where line_id = l.id and status = 'done' order by done_at desc limit 10) lately),
    'now', now())
  from public.lines l join public.clinics c on c.id = l.clinic_id where l.id = line
$$;

-- The phone ---------------------------------------------------------------------------------------------------------------

-- The number of this phone in one line. People from an earlier day are known by the fingerprint of that day.
create function private.mine(line uuid, phone uuid) returns setof public.tickets
language sql stable set search_path = '' as $$
  select * from public.tickets t where t.line_id = line
    and (t.phone_hash = private.hash(line, phone)
         or (t.owner_line is not null and t.phone_hash = private.hash(t.owner_line, phone)))
  order by t.id limit 1
$$;

create or replace function public.my_number(clinic_code text, phone uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('number', t.number, 'status', t.status, 'missed', t.missed, 'check', t.proof)
  from public.clinics c
  join public.lines l on l.clinic_id = c.id and l.day = private.today(c.timezone)
  cross join lateral private.mine(l.id, phone) t
  where c.code = lower(clinic_code)
$$;

-- The new day of this phone, when the clinic has moved it.
create function public.my_next_day(clinic_code text, phone uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('clinic', c.name, 'timezone', c.timezone, 'day', l.day, 'startsAt', l.starts_at, 'minutes', l.minutes,
                           'number', t.number, 'was', t.was, 'check', t.proof)
  from public.clinics c
  join public.lines l on l.clinic_id = c.id and l.day > private.today(c.timezone)
  cross join lateral private.mine(l.id, phone) t
  where c.code = lower(clinic_code) and t.status = 'home'
  order by l.day limit 1
$$;

create or replace function public.take_number(clinic_code text, phone uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare l public.lines; n int;
begin
  if phone is null then raise exception 'phone_needed'; end if;
  l := private.line_by_code(clinic_code);
  if not exists (select 1 from private.mine(l.id, phone)) then
    n := private.free_number(l, false);
    if n is null then raise exception 'no_numbers_left'; end if;
    insert into public.tickets (line_id, number, place, phone_hash) values (l.id, n, n, private.hash(l.id, phone));
  end if;
  return public.my_number(clinic_code, phone);
end $$;

create or replace function public.i_am_here(clinic_code text, phone uuid, gate text) returns json
language plpgsql security definer set search_path = '' as $$
declare l public.lines; t public.tickets;
begin
  l := private.line_by_code(clinic_code);
  if not exists (select 1 from public.clinics where id = l.clinic_id and gate_code = lower(gate)) then
    raise exception 'wrong_gate_code';
  end if;
  select * into t from private.mine(l.id, phone);
  if not found then raise exception 'no_number_yet'; end if;
  perform private.arrive(l, t);
  return public.my_number(clinic_code, phone);
end $$;

create or replace function public.give_back(clinic_code text, phone uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare l public.lines;
begin
  l := private.line_by_code(clinic_code);
  update public.tickets set status = 'returned'
  where id = (select id from private.mine(l.id, phone)) and status in ('home', 'here');
  return public.my_number(clinic_code, phone);
end $$;

-- "I can't come on the new day."
create function public.give_back_next_day(clinic_code text, phone uuid) returns json
language plpgsql security definer set search_path = '' as $$
begin
  update public.tickets set status = 'returned' where id in (
    select t.id from public.clinics c
    join public.lines l on l.clinic_id = c.id and l.day > private.today(c.timezone)
    cross join lateral private.mine(l.id, phone) t
    where c.code = lower(clinic_code) and t.status = 'home');
  return public.my_next_day(clinic_code, phone);
end $$;

-- The desk ------------------------------------------------------------------------------------------------------------------

-- The secret codes of the people who wait today. Only the clinic's own account gets them.
create function public.desk_checks() returns json language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line();
begin
  return (select coalesce(json_object_agg(number, proof), '{}') from public.tickets
          where line_id = l.id and status in ('home', 'here', 'inside'));
end $$;

create or replace function public.desk_number() returns json language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); n int := private.free_number(l, true); code int;
begin
  if n is null then raise exception 'no_numbers_left'; end if;
  insert into public.tickets (line_id, number, place, from_desk, status, here_at) values (l.id, n, n, true, 'here', now())
  returning proof into code;
  return json_build_object('number', n, 'check', code, 'line', private.show(l.id));
end $$;

create or replace function public.next_number(after int) returns json language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); t public.tickets; current int;
begin
  select number into current from public.tickets where line_id = l.id and status = 'inside';
  if current is distinct from after then return private.show(l.id); end if;
  update public.tickets set status = 'done', done_at = now() where line_id = l.id and status = 'inside';
  select * into t from public.tickets where line_id = l.id and status = 'here' order by place, number limit 1;
  if found then
    update public.tickets set status = 'inside', called_at = now() where id = t.id;
    -- Somebody goes in, so a pause is over.
    update public.lines set called_place = greatest(called_place, t.place), paused_until = null where id = l.id;
  end if;
  return private.show(l.id);
end $$;

create or replace function public.open_line(size int, minutes int) returns json
language plpgsql security definer set search_path = '' as $$
declare c public.clinics;
begin
  select * into c from public.clinics where owner_id = auth.uid();
  if not found then raise exception 'no_clinic_yet'; end if;
  delete from public.lines where day < current_date - 30;
  insert into public.lines as l (clinic_id, day, size, minutes)
  values (c.id, private.today(c.timezone), open_line.size, open_line.minutes)
  on conflict (clinic_id, day) do update
    set size = greatest(excluded.size, l.carried), minutes = excluded.minutes, opened = true, stopped = false, opened_at = now()
    where not l.opened;
  return public.get_line(c.code);
end $$;

-- "We go on at 14:00." Without a time, the line goes on now.
create function public.pause_line(until time default null) returns json
language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); zone text; moment timestamptz;
begin
  select timezone into zone from public.clinics where id = l.clinic_id;
  moment := (l.day + until) at time zone zone;
  if moment <= now() then raise exception 'time_is_over'; end if;
  update public.lines set paused_until = moment where id = l.id;
  return private.show(l.id);
end $$;

-- Everybody who still waits today goes to another day, in the same order. Pressed again, it corrects that day.
create function public.move_day(to_day date, starts time) returns json
language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); zone text; target public.lines; waiting int; already int; moment timestamptz;
begin
  if to_day is null or starts is null or to_day <= l.day or to_day > l.day + 60 then raise exception 'wrong_day'; end if;
  select timezone into zone from public.clinics where id = l.clinic_id;
  moment := (to_day + starts) at time zone zone;
  select count(*) into waiting from public.tickets where line_id = l.id and status in ('home', 'here');

  if waiting = 0 and l.moved_to is null then raise exception 'nobody_is_waiting'; end if;
  if l.moved_to is not null then
    if to_day <> l.moved_to and exists (select 1 from public.lines where clinic_id = l.clinic_id and day = to_day) then
      raise exception 'day_is_taken';
    end if;
    update public.lines set day = to_day, starts_at = moment where clinic_id = l.clinic_id and day = l.moved_to;
    if waiting = 0 then
      update public.lines set moved_to = to_day where id = l.id;
      return private.show(l.id);
    end if;
  end if;

  insert into public.lines (clinic_id, day, size, minutes, opened, stopped)
  values (l.clinic_id, to_day, l.size, l.minutes, false, true) on conflict (clinic_id, day) do nothing;
  select * into target from public.lines where clinic_id = l.clinic_id and day = to_day for update;
  select coalesce(max(number), 0) into already from public.tickets where line_id = target.id;
  if already + waiting > 300 then raise exception 'no_numbers_left'; end if;

  perform set_config('leavelater.reason', 'day', true);
  insert into public.tickets (line_id, number, place, from_desk, phone_hash, owner_line, proof, carried, was)
  select target.id, already + n, already + n, from_desk, phone_hash,
         case when phone_hash is not null then coalesce(owner_line, line_id) end, proof, true, number
  from (select *, row_number() over (order by place, number) as n from public.tickets
        where line_id = l.id and status in ('home', 'here')) t;
  update public.tickets set status = 'moved' where line_id = l.id and status in ('home', 'here');
  perform set_config('leavelater.reason', '', true);

  update public.lines set starts_at = moment, size = greatest(size, already + waiting), carried = carried + waiting,
    carried_from = l.day where id = target.id;
  update public.lines set moved_to = to_day, moved_people = moved_people + waiting, stopped = true, paused_until = null
  where id = l.id;
  return private.show(l.id);
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.my_next_day(text, uuid), public.give_back_next_day(text, uuid), public.desk_checks(),
  public.pause_line(time), public.move_day(date, time) from public, anon, authenticated;
grant execute on function public.my_next_day(text, uuid), public.give_back_next_day(text, uuid) to anon, authenticated;
grant execute on function public.desk_checks(), public.pause_line(time), public.move_day(date, time) to authenticated;
