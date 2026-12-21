alter table public.accounts alter column monthly_tokens set default 10000000;

update public.accounts set monthly_tokens = 10000000 where monthly_tokens < 10000000;
