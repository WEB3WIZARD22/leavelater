-- Our own server may make a test clinic and read. It may never change or delete anything in a line.
revoke update, delete, truncate on public.clinics, public.lines, public.tickets, public.records from service_role;
revoke insert on public.tickets, public.records from service_role;
