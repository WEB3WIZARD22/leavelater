-- Pressing "Next" twice must not skip anybody, for example when the internet is slow or two people work at the desk.
-- Each press now says which number was inside on that screen. If the line has moved since then, nothing happens.

drop function public.next_number();
drop function public.not_here();

create function public.next_number(after int) returns json language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); t public.tickets; current int;
begin
  select number into current from public.tickets where line_id = l.id and status = 'inside';
  if current is distinct from after then return private.show(l.id); end if;
  update public.tickets set status = 'done', done_at = now() where line_id = l.id and status = 'inside';
  select * into t from public.tickets where line_id = l.id and status = 'here' order by place, number limit 1;
  if found then
    update public.tickets set status = 'inside', called_at = now() where id = t.id;
    update public.lines set called_place = greatest(called_place, t.place) where id = l.id;
  end if;
  return private.show(l.id);
end $$;

create function public.not_here(called int) returns json language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); t public.tickets;
begin
  select * into t from public.tickets where line_id = l.id and status = 'inside' and number = called;
  if not found then return private.show(l.id); end if;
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

revoke all on function public.next_number(int), public.not_here(int) from public, anon;
grant execute on function public.next_number(int), public.not_here(int) to authenticated;
