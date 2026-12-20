drop trigger kucedr_create_account on auth.users;
drop function public.kucedr_account();
drop function public.kucedr_account_of(uuid);
drop function public.kucedr_create_account();

alter table public.kucedr_accounts rename to accounts;
alter table public.kucedr_usage rename to usage;
alter sequence public.kucedr_usage_id_seq rename to usage_id_seq;
alter index public.kucedr_usage_owner_created rename to usage_owner_created;
alter policy kucedr_accounts_read on public.accounts rename to accounts_read;
alter policy kucedr_usage_read on public.usage rename to usage_read;

create function public.create_account()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.accounts(owner_id) values (new.id) on conflict do nothing;
  return new;
end $$;
revoke all on function public.create_account() from public, anon, authenticated;

create trigger create_account after insert on auth.users
  for each row execute function public.create_account();

create function public.account_of(p_owner_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with period as (
    select date_trunc('month', now() at time zone 'utc') at time zone 'utc' as start_at
  ), used as (
    select u.kind, sum(u.credits)::bigint as credits
    from public.usage u, period p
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
  from public.accounts a, total t, period p
  where a.owner_id = p_owner_id
$$;
revoke all on function public.account_of(uuid) from public, anon;
grant execute on function public.account_of(uuid) to authenticated, service_role;

create function public.account()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select public.account_of((select auth.uid()))
$$;
revoke all on function public.account() from public, anon;
grant execute on function public.account() to authenticated;
