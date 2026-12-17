create table public.bullion (
 at timestamptz not null,
 session text not null check(session in ('AM','PM')),
 trade_day date generated always as ((at at time zone 'Asia/Kolkata')::date) stored,
 g999 integer not null check(g999>0),
 g916 integer not null check(g916>0 and g916<=g999),
 g750 integer not null check(g750>0 and g750<=g916),
 s999 integer not null check(s999>0),
 demo boolean not null default false,
 primary key(demo,trade_day,session),
 unique(demo,at)
);
alter table public.bullion enable row level security;
revoke all on public.bullion from anon,authenticated;
