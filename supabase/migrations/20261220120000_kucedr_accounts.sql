create table public.kucedr_accounts (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  monthly_tokens bigint not null default 2000000 check (monthly_tokens >= 0),
  created_at timestamptz not null default now()
);

create table public.kucedr_usage (
  id bigserial primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('llm', 'tts', 'stt', 'image')),
  model text not null,
  credits bigint not null check (credits >= 0),
  cost_micros bigint not null check (cost_micros >= 0),
  created_at timestamptz not null default now()
);

create index kucedr_usage_owner_created on public.kucedr_usage(owner_id, created_at);

alter table public.kucedr_accounts enable row level security;
alter table public.kucedr_usage enable row level security;

create policy kucedr_accounts_read on public.kucedr_accounts for select to authenticated using (owner_id = (select auth.uid()));
create policy kucedr_usage_read on public.kucedr_usage for select to authenticated using (owner_id = (select auth.uid()));

revoke all on public.kucedr_accounts, public.kucedr_usage from anon, authenticated;
grant select on public.kucedr_accounts, public.kucedr_usage to authenticated;
grant all on public.kucedr_accounts, public.kucedr_usage to service_role;
grant usage, select on sequence public.kucedr_usage_id_seq to service_role;

create function public.kucedr_create_account()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.kucedr_accounts(owner_id) values (new.id) on conflict do nothing;
  return new;
end $$;
revoke all on function public.kucedr_create_account() from public, anon, authenticated;

create trigger kucedr_create_account after insert on auth.users
  for each row execute function public.kucedr_create_account();

insert into public.kucedr_accounts(owner_id) select id from auth.users on conflict do nothing;

create function public.kucedr_account_of(p_owner_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with period as (
    select date_trunc('month', now() at time zone 'utc') at time zone 'utc' as start_at
  ), used as (
    select u.kind, sum(u.credits)::bigint as credits
    from public.kucedr_usage u, period p
    where u.owner_id = p_owner_id and u.created_at >= p.start_at
    group by u.kind
  ), total as (
    select coalesce(sum(credits), 0)::bigint as credits from used
  )
  select jsonb_build_object(
    'monthlyTokens', a.monthly_tokens,
    'used', t.credits,
    'remaining', greatest(a.monthly_tokens - t.credits, 0),
    'periodStart', p.start_at,
    'periodEnd', p.start_at + interval '1 month',
    'byKind', jsonb_build_object(
      'llm', coalesce((select credits from used where kind = 'llm'), 0),
      'tts', coalesce((select credits from used where kind = 'tts'), 0),
      'stt', coalesce((select credits from used where kind = 'stt'), 0),
      'image', coalesce((select credits from used where kind = 'image'), 0)
    )
  )
  from public.kucedr_accounts a, total t, period p
  where a.owner_id = p_owner_id
$$;
revoke all on function public.kucedr_account_of(uuid) from public, anon, authenticated;
grant execute on function public.kucedr_account_of(uuid) to service_role;

create function public.kucedr_account()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select public.kucedr_account_of((select auth.uid()))
$$;
revoke all on function public.kucedr_account() from public, anon;
grant execute on function public.kucedr_account() to authenticated;
