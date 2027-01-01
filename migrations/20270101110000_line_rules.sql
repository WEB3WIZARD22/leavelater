-- The rules of the line.
--
-- Nobody gets direct access to the tables. Phones and staff can only call the functions at the end of this file.
-- The triggers are a second lock: a change in the order needs a reason, and the public record is written by the database
-- itself. So the line can't be changed without everybody seeing it.

create schema private;

-- Tables ----------------------------------------------------------------------------------------------------------------

create table public.clinics (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text unique references auth."user"(id) on delete set null,
  name       text not null check (char_length(name) between 2 and 80),
  timezone   text not null default 'Africa/Lagos',
  code       text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
  gate_code  text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  created_at timestamptz not null default now()
);

create table public.lines (
  id           uuid primary key default gen_random_uuid(),
  clinic_id    uuid not null references public.clinics(id) on delete cascade,
  day          date not null,
  size         int not null check (size between 1 and 300),
  minutes      int not null check (minutes between 1 and 120),
  kept_open    boolean not null default false,  -- true: the numbers kept for the desk are open to everybody
  stopped      boolean not null default false,  -- true: no new numbers today
  called_place numeric not null default 0,      -- the furthest place in the line that was called
  opened_at    timestamptz not null default now(),
  unique (clinic_id, day)
);

create table public.tickets (
  id         bigint generated always as identity primary key,
  line_id    uuid not null references public.lines(id) on delete cascade,
  number     int not null check (number > 0),
  place      numeric not null,                   -- the order in the line; it starts equal to the number
  status     text not null default 'home' check (status in ('home', 'here', 'inside', 'done', 'closed', 'returned')),
  from_desk  boolean not null default false,
  phone_hash bytea,                              -- we never keep the phone's own code, only a fingerprint for this line
  missed     int not null default 0,
  taken_at   timestamptz not null default now(),
  here_at    timestamptz,
  called_at  timestamptz,
  done_at    timestamptz,
  unique (line_id, number),
  unique (line_id, phone_hash)
);
create index tickets_order_idx on public.tickets (line_id, status, place);
create unique index tickets_one_inside_idx on public.tickets (line_id) where status = 'inside';

create table public.records (
  id      bigint generated always as identity primary key,
  line_id uuid not null references public.lines(id) on delete cascade,
  at      timestamptz not null default clock_timestamp(),
  kind    text not null check (kind in
            ('forward', 'back', 'missed', 'closed', 'reopened', 'desk', 'returned', 'opened', 'stopped', 'restarted')),
  number  int,
  reason  text check (reason in ('urgent', 'late', 'missed', 'opened', 'mistake'))
);
create index records_line_idx on public.records (line_id, id);

alter table public.clinics enable row level security;
alter table public.lines   enable row level security;
alter table public.tickets enable row level security;
alter table public.records enable row level security;
revoke all on public.clinics, public.lines, public.tickets, public.records from anon, authenticated;

-- The second lock: triggers ---------------------------------------------------------------------------------------------

create function private.reason() returns text language sql stable set search_path = '' as
$$ select nullif(current_setting('leavelater.reason', true), '') $$;

create function private.guard_ticket_insert() returns trigger language plpgsql set search_path = '' as $$
declare l public.lines;
begin
  select * into l from public.lines where id = new.line_id;
  if new.place <> new.number or new.missed <> 0 or new.status not in ('home', 'here') then
    raise exception 'new_numbers_start_in_their_own_place';
  end if;
  if l.stopped or new.number > l.size or new.number <= l.called_place then
    raise exception 'number_not_available';
  end if;
  if new.number % 3 = 0 and not new.from_desk and not l.kept_open then
    raise exception 'number_is_kept_for_the_desk';
  end if;
  return new;
end $$;
create trigger guard_insert before insert on public.tickets for each row execute function private.guard_ticket_insert();

create function private.guard_ticket_update() returns trigger language plpgsql set search_path = '' as $$
declare why text := private.reason();
begin
  if (new.id, new.line_id, new.number, new.from_desk) is distinct from (old.id, old.line_id, old.number, old.from_desk)
     or new.phone_hash is distinct from old.phone_hash then
    raise exception 'a_number_cannot_change_owner';
  end if;

  -- Every change in the order needs a reason. Only two reasons can move somebody forward.
  if (new.place <> old.place or new.missed <> old.missed or (new.status = 'closed' and old.status <> 'closed')
      or (old.status in ('inside', 'done', 'closed', 'returned') and new.status in ('home', 'here'))) and why is null then
    raise exception 'reason_needed';
  end if;
  if new.place < old.place and why not in ('urgent', 'mistake') then
    raise exception 'this_reason_cannot_move_forward';
  end if;

  if new.status = 'inside' and old.status <> 'inside' then
    if old.status <> 'here' or exists (
      select 1 from public.tickets t
      where t.line_id = new.line_id and t.status = 'here' and t.id <> new.id
        and (t.place, t.number) < (new.place, new.number)
    ) then
      raise exception 'somebody_else_is_next';
    end if;
  end if;
  if new.status in ('done', 'closed') and old.status not in ('inside', new.status) then
    raise exception 'this_number_was_not_called';
  end if;
  if new.status = 'returned' and old.status not in ('home', 'here', 'returned') then
    raise exception 'this_number_was_already_used';
  end if;
  return new;
end $$;
create trigger guard_update before update on public.tickets for each row execute function private.guard_ticket_update();

create function private.record_ticket() returns trigger language plpgsql set search_path = '' as $$
declare what text;
begin
  if tg_op = 'INSERT' then
    if new.from_desk then
      insert into public.records (line_id, kind, number) values (new.line_id, 'desk', new.number);
    end if;
    return null;
  end if;
  what := case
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
create trigger record_change after insert or update on public.tickets for each row execute function private.record_ticket();

create function private.guard_line_update() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.id, new.clinic_id, new.day, new.size) is distinct from (old.id, old.clinic_id, old.day, old.size)
     or new.called_place < old.called_place or (old.kept_open and not new.kept_open) then
    raise exception 'this_part_of_the_line_cannot_change';
  end if;
  if new.kept_open and not old.kept_open then
    insert into public.records (line_id, kind, reason) values (new.id, 'opened', 'opened');
  end if;
  if new.stopped <> old.stopped then
    insert into public.records (line_id, kind) values (new.id, case when new.stopped then 'stopped' else 'restarted' end);
  end if;
  return new;
end $$;
create trigger guard_update before update on public.lines for each row execute function private.guard_line_update();

-- The record: only the triggers above can write it, and nobody can change it.
create function private.guard_record() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and pg_trigger_depth() > 1 then return new; end if;
  raise exception 'the_record_cannot_be_changed';
end $$;
create trigger guard_write before insert or update on public.records for each row execute function private.guard_record();

-- Deleting: only whole lines that are more than 30 days old. Their numbers and records go with them.
create function private.guard_line_delete() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.day >= current_date - 30 then raise exception 'too_new_to_delete'; end if;
  return old;
end $$;
create trigger guard_delete before delete on public.lines for each row execute function private.guard_line_delete();

create function private.guard_child_delete() returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.lines where id = old.line_id) then raise exception 'the_record_cannot_be_changed'; end if;
  return old;
end $$;
create trigger guard_delete before delete on public.tickets for each row execute function private.guard_child_delete();
create trigger guard_delete before delete on public.records for each row execute function private.guard_child_delete();

create function private.refuse_truncate() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'the_record_cannot_be_changed'; end $$;
create trigger guard_truncate before truncate on public.lines   for each statement execute function private.refuse_truncate();
create trigger guard_truncate before truncate on public.tickets for each statement execute function private.refuse_truncate();
create trigger guard_truncate before truncate on public.records for each statement execute function private.refuse_truncate();

-- Helpers ---------------------------------------------------------------------------------------------------------------

create function private.today(tz text) returns date language sql stable set search_path = '' as
$$ select (now() at time zone tz)::date $$;

create function private.hash(line uuid, phone uuid) returns bytea language sql immutable set search_path = '' as
$$ select sha256(convert_to(line::text || ':' || phone::text, 'UTF8')) $$;

-- Today's line of a clinic. Locked, so that two people can't change it in the same moment.
create function private.lock_line(clinic uuid) returns public.lines language plpgsql set search_path = '' as $$
declare l public.lines;
begin
  select x.* into l from public.lines x join public.clinics c on c.id = x.clinic_id
  where c.id = clinic and x.day = private.today(c.timezone) for update of x;
  if not found then raise exception 'no_line_today'; end if;
  return l;
end $$;

create function private.line_by_code(clinic_code text) returns public.lines language plpgsql set search_path = '' as $$
declare c uuid;
begin
  select id into c from public.clinics where code = lower(clinic_code);
  if not found then raise exception 'no_such_clinic'; end if;
  return private.lock_line(c);
end $$;

-- The line of the clinic that the signed-in person owns. There is no way to name another clinic.
create function private.my_line() returns public.lines language plpgsql set search_path = '' as $$
declare c uuid;
begin
  select id into c from public.clinics where owner_id = auth.uid();
  if not found then raise exception 'no_clinic_yet'; end if;
  return private.lock_line(c);
end $$;

-- The place right behind the next "people" who are at the clinic; 0 means the very front. Null: nobody else is waiting.
create function private.place_after(line uuid, ticket bigint, people int) returns numeric
language plpgsql stable set search_path = '' as $$
declare p numeric; following numeric;
begin
  if people = 0 then
    select least(min(place), 1) * 0.5 into p from public.tickets
    where line_id = line and status in ('home', 'here') and id <> ticket;
    return p;
  end if;
  select max(place) into p from (
    select place from public.tickets where line_id = line and status = 'here' and id <> ticket
    order by place, number limit people
  ) ahead;
  if p is null then return null; end if;
  select least(min(place), floor(p) + 1) into following from public.tickets
  where line_id = line and status in ('home', 'here') and id <> ticket and place > p;
  return (p + following) * 0.5;
end $$;

-- Phones get the lowest free number that isn't kept. The desk gets a kept number first.
create function private.free_number(l public.lines, desk boolean) returns int language sql stable set search_path = '' as $$
  select n from generate_series(floor(l.called_place)::int + 1, l.size) n
  where not l.stopped and (desk or l.kept_open or n % 3 <> 0)
    and not exists (select 1 from public.tickets t where t.line_id = l.id and t.number = n)
  order by (desk and not l.kept_open and n % 3 <> 0), n limit 1
$$;

create function private.arrive(l public.lines, t public.tickets) returns void language plpgsql set search_path = '' as $$
declare target numeric;
begin
  if t.status <> 'home' then return; end if;
  if t.place < l.called_place then
    target := private.place_after(l.id, t.id, 3);
  end if;
  perform set_config('leavelater.reason', 'late', true);
  update public.tickets set status = 'here', here_at = now(), place = greatest(place, target) where id = t.id;
  perform set_config('leavelater.reason', '', true);
end $$;

-- What everybody can see: numbers only.
create function private.show(line uuid) returns json language sql stable set search_path = '' as $$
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
    'now', now())
  from public.lines l join public.clinics c on c.id = l.clinic_id where l.id = line
$$;

-- What a phone can do, without an account -------------------------------------------------------------------------------

create function public.get_line(clinic_code text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare c public.clinics; line uuid;
begin
  select * into c from public.clinics where code = lower(clinic_code);
  if not found then return null; end if;
  select id into line from public.lines where clinic_id = c.id and day = private.today(c.timezone);
  if not found then return json_build_object('clinic', c.name, 'code', c.code, 'day', null); end if;
  return private.show(line);
end $$;

create function public.my_number(clinic_code text, phone uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('number', t.number, 'status', t.status, 'missed', t.missed)
  from public.clinics c
  join public.lines l on l.clinic_id = c.id and l.day = private.today(c.timezone)
  join public.tickets t on t.line_id = l.id and t.phone_hash = private.hash(l.id, phone)
  where c.code = lower(clinic_code)
$$;

create function public.take_number(clinic_code text, phone uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare l public.lines; n int;
begin
  if phone is null then raise exception 'phone_needed'; end if;
  l := private.line_by_code(clinic_code);
  if not exists (select 1 from public.tickets where line_id = l.id and phone_hash = private.hash(l.id, phone)) then
    n := private.free_number(l, false);
    if n is null then raise exception 'no_numbers_left'; end if;
    insert into public.tickets (line_id, number, place, phone_hash) values (l.id, n, n, private.hash(l.id, phone));
  end if;
  return public.my_number(clinic_code, phone);
end $$;

create function public.i_am_here(clinic_code text, phone uuid, gate text) returns json
language plpgsql security definer set search_path = '' as $$
declare l public.lines; t public.tickets;
begin
  l := private.line_by_code(clinic_code);
  if not exists (select 1 from public.clinics where id = l.clinic_id and gate_code = lower(gate)) then
    raise exception 'wrong_gate_code';
  end if;
  select * into t from public.tickets where line_id = l.id and phone_hash = private.hash(l.id, phone);
  if not found then raise exception 'no_number_yet'; end if;
  perform private.arrive(l, t);
  return public.my_number(clinic_code, phone);
end $$;

create function public.give_back(clinic_code text, phone uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare l public.lines;
begin
  l := private.line_by_code(clinic_code);
  update public.tickets set status = 'returned'
  where line_id = l.id and phone_hash = private.hash(l.id, phone) and status in ('home', 'here');
  return public.my_number(clinic_code, phone);
end $$;

-- What the staff can do, signed in --------------------------------------------------------------------------------------

create function public.my_clinic() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('name', name, 'code', code, 'gateCode', gate_code, 'timezone', timezone)
  from public.clinics where owner_id = auth.uid()
$$;

create function public.create_clinic(name text, timezone text default 'Africa/Lagos') returns json
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign_in_first'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = create_clinic.timezone) then
    raise exception 'unknown_timezone';
  end if;
  insert into public.clinics (owner_id, name, timezone)
  values (auth.uid(), btrim(create_clinic.name), create_clinic.timezone) on conflict (owner_id) do nothing;
  return public.my_clinic();
end $$;

create function public.open_line(size int, minutes int) returns json
language plpgsql security definer set search_path = '' as $$
declare c public.clinics;
begin
  select * into c from public.clinics where owner_id = auth.uid();
  if not found then raise exception 'no_clinic_yet'; end if;
  delete from public.lines where day < current_date - 30;
  insert into public.lines (clinic_id, day, size, minutes)
  values (c.id, private.today(c.timezone), open_line.size, open_line.minutes) on conflict (clinic_id, day) do nothing;
  return public.get_line(c.code);
end $$;

create function public.next_number() returns json language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); t public.tickets;
begin
  update public.tickets set status = 'done', done_at = now() where line_id = l.id and status = 'inside';
  select * into t from public.tickets where line_id = l.id and status = 'here' order by place, number limit 1;
  if found then
    update public.tickets set status = 'inside', called_at = now() where id = t.id;
    update public.lines set called_place = greatest(called_place, t.place) where id = l.id;
  end if;
  return private.show(l.id);
end $$;

create function public.not_here() returns json language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); t public.tickets;
begin
  select * into t from public.tickets where line_id = l.id and status = 'inside';
  if not found then raise exception 'nobody_was_called'; end if;
  perform set_config('leavelater.reason', 'missed', true);
  if t.missed >= 1 then
    update public.tickets set status = 'closed', missed = missed + 1 where id = t.id;
  else
    update public.tickets set status = 'here', missed = 1, place = greatest(place, private.place_after(l.id, t.id, 3))
    where id = t.id;
  end if;
  perform set_config('leavelater.reason', '', true);
  return private.show(l.id);
end $$;

-- "urgent" puts a number at the front. "mistake" puts it behind as many people as the staff say.
create function public.move_number(number int, reason text, people_ahead int default 0) returns json
language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); t public.tickets;
begin
  if reason is null or reason not in ('urgent', 'mistake') then raise exception 'reason_needed'; end if;
  if people_ahead is null or people_ahead < 0 or (reason = 'urgent' and people_ahead <> 0) then
    raise exception 'wrong_place';
  end if;
  select * into t from public.tickets x where x.line_id = l.id and x.number = move_number.number;
  if not found then raise exception 'no_such_number'; end if;
  if reason = 'urgent' and t.status not in ('home', 'here') then raise exception 'not_waiting'; end if;
  perform set_config('leavelater.reason', reason, true);
  update public.tickets set status = 'here', here_at = coalesce(here_at, now()),
    place = case when reason = 'urgent' then least(place, private.place_after(l.id, t.id, 0))
                 else coalesce(private.place_after(l.id, t.id, people_ahead), place) end where id = t.id;
  perform set_config('leavelater.reason', '', true);
  return private.show(l.id);
end $$;

-- For somebody who came without a phone, or whose phone is off.
create function public.desk_number() returns json language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); n int := private.free_number(l, true);
begin
  if n is null then raise exception 'no_numbers_left'; end if;
  insert into public.tickets (line_id, number, place, from_desk, status, here_at) values (l.id, n, n, true, 'here', now());
  return json_build_object('number', n, 'line', private.show(l.id));
end $$;

create function public.desk_arrival(number int) returns json language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); t public.tickets;
begin
  select * into t from public.tickets x where x.line_id = l.id and x.number = desk_arrival.number;
  if not found then raise exception 'no_such_number'; end if;
  perform private.arrive(l, t);
  return private.show(l.id);
end $$;

create function public.open_kept_numbers() returns json language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line();
begin
  update public.lines set kept_open = true where id = l.id;
  return private.show(l.id);
end $$;

create function public.stop_numbers(stop boolean) returns json language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line();
begin
  update public.lines set stopped = coalesce(stop, true) where id = l.id;
  return private.show(l.id);
end $$;

-- Who may call what -----------------------------------------------------------------------------------------------------

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant execute on function public.get_line(text), public.my_number(text, uuid), public.take_number(text, uuid),
  public.i_am_here(text, uuid, text), public.give_back(text, uuid) to anon, authenticated;

grant execute on function public.my_clinic(), public.create_clinic(text, text), public.open_line(int, int),
  public.next_number(), public.not_here(), public.move_number(int, text, int), public.desk_number(),
  public.desk_arrival(int), public.open_kept_numbers(), public.stop_numbers(boolean) to authenticated;

-- Our own server tests make a test clinic and read the result. They can't change a line.
grant select on public.clinics, public.lines, public.tickets, public.records to service_role;
grant insert on public.clinics, public.lines to service_role;
