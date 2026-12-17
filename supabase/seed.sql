-- DEMONSTRATION ONLY. Excluded from live API.
insert into public.bullion(at,session,g999,g916,g750,s999,demo)
values ('2025-01-02 12:00+05:30','AM',80000,73280,60000,94000,true),
('2025-01-02 17:30+05:30','PM',80100,73372,60075,94300,true)
on conflict do nothing;
