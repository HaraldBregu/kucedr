alter table public.accounts rename constraint kucedr_accounts_pkey to accounts_pkey;
alter table public.accounts rename constraint kucedr_accounts_owner_id_fkey to accounts_owner_id_fkey;
alter table public.accounts rename constraint kucedr_accounts_monthly_tokens_check to accounts_monthly_tokens_check;
alter table public.usage rename constraint kucedr_usage_pkey to usage_pkey;
alter table public.usage rename constraint kucedr_usage_owner_id_fkey to usage_owner_id_fkey;
alter table public.usage rename constraint kucedr_usage_kind_check to usage_kind_check;
alter table public.usage rename constraint kucedr_usage_credits_check to usage_credits_check;
alter table public.usage rename constraint kucedr_usage_cost_micros_check to usage_cost_micros_check;
