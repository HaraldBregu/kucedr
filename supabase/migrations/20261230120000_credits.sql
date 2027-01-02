create table public.purchases (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  payment_intent text not null,
  credits bigint not null check (credits > 0),
  reversed bigint not null default 0 check (reversed between 0 and credits),
  amount bigint not null check (amount >= 0),
  currency text not null,
  checked_at timestamptz not null default '-infinity',
  created_at timestamptz not null default now()
);

create index purchases_owner_created on public.purchases(owner_id, created_at);

alter table public.purchases enable row level security;

create policy purchases_read on public.purchases for select to authenticated using (owner_id = (select auth.uid()));

revoke all on public.purchases from anon, authenticated;
grant select on public.purchases to authenticated;
grant all on public.purchases to service_role;

alter table public.usage add column paid bigint not null default 0;
alter table public.usage add column held boolean not null default false;
alter table public.usage add constraint usage_paid_check check (paid between 0 and credits);

create index usage_owner_held on public.usage(owner_id) where held;
create index usage_owner_paid on public.usage(owner_id) include (paid, held) where paid > 0;

create function public.purchased_of(p_owner_id uuid)
returns bigint language sql stable security invoker set search_path = '' as $$
  select (
    coalesce((select sum(p.credits - p.reversed) from public.purchases p where p.owner_id = p_owner_id), 0)
    - coalesce((select sum(u.paid) from public.usage u where u.owner_id = p_owner_id and u.paid > 0), 0)
  )::bigint
$$;
revoke all on function public.purchased_of(uuid) from public, anon;
grant execute on function public.purchased_of(uuid) to authenticated, service_role;

create or replace function public.account_of(p_owner_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with period as (
    select date_trunc('month', now() at time zone 'utc') at time zone 'utc' as start_at
  ), used as (
    select u.kind, sum(u.credits)::bigint as credits, sum(u.paid)::bigint as paid
    from public.usage u, period p
    where u.owner_id = p_owner_id and u.created_at >= p.start_at
    group by u.kind
  ), total as (
    select coalesce(sum(credits), 0)::bigint as credits, coalesce(sum(paid), 0)::bigint as paid from used
  )
  select jsonb_build_object(
    'monthlyTokens', a.monthly_tokens,
    'used', t.credits,
    'remaining', greatest(a.monthly_tokens - (t.credits - t.paid), 0),
    'purchased', greatest(public.purchased_of(p_owner_id), 0),
    'periodStart', p.start_at,
    'periodEnd', p.start_at + interval '1 month',
    'byKind', jsonb_build_object(
      'llm', coalesce((select credits from used where kind = 'llm'), 0),
      'tts', coalesce((select credits from used where kind = 'tts'), 0),
      'stt', coalesce((select credits from used where kind = 'stt'), 0),
      'image', coalesce((select credits from used where kind = 'image'), 0)
    )
  )
  from public.accounts a, total t, period p
  where a.owner_id = p_owner_id
$$;

create function public.record_usage(
  p_owner_id uuid,
  p_kind text,
  p_model text,
  p_credits bigint,
  p_cost_micros bigint,
  p_id bigint default null,
  p_hold boolean default false
)
returns bigint language plpgsql security invoker set search_path = '' as $$
declare
  v_id bigint;
  v_at timestamptz;
  v_monthly bigint;
  v_free bigint;
  v_bought bigint;
begin
  select monthly_tokens into strict v_monthly from public.accounts where owner_id = p_owner_id for update;

  if p_id is null then
    perform public.record_usage(u.owner_id, u.kind, u.model, least(u.credits, 30000), u.cost_micros, u.id)
    from public.usage u
    where u.owner_id = p_owner_id and u.held and u.created_at < now() - interval '10 minutes';

    insert into public.usage(owner_id, kind, model, credits, cost_micros, held)
    values (p_owner_id, p_kind, p_model, 0, 0, p_hold)
    returning id, created_at into v_id, v_at;
  else
    update public.usage set credits = 0, paid = 0, held = false
    where id = p_id and owner_id = p_owner_id
    returning id, created_at into strict v_id, v_at;
  end if;

  select greatest(v_monthly - coalesce(sum(u.credits - u.paid), 0), 0) into v_free
  from public.usage u, (select date_trunc('month', v_at at time zone 'utc') as start_at) p
  where u.owner_id = p_owner_id
    and (p_hold or not u.held)
    and u.created_at >= p.start_at at time zone 'utc'
    and u.created_at < (p.start_at + interval '1 month') at time zone 'utc';

  select greatest(public.purchased_of(p_owner_id) + coalesce(sum(u.paid), 0), 0) into v_bought
  from public.usage u
  where u.owner_id = p_owner_id and u.paid > 0 and u.held and not p_hold;

  if p_hold then
    if v_free + v_bought = 0 then
      delete from public.usage where id = v_id;
      return null;
    end if;
    p_credits := least(p_credits, v_free + v_bought);
  end if;

  update public.usage
  set credits = p_credits,
    cost_micros = p_cost_micros,
    paid = least(greatest(p_credits - v_free, 0), v_bought)
  where id = v_id;

  return v_id;
end $$;
revoke all on function public.record_usage(uuid, text, text, bigint, bigint, bigint, boolean) from public, anon, authenticated;
grant execute on function public.record_usage(uuid, text, text, bigint, bigint, bigint, boolean) to service_role;
