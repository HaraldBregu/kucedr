alter function public.kucedr_account_of(uuid) security invoker;
alter function public.kucedr_account() security invoker;
grant execute on function public.kucedr_account_of(uuid) to authenticated;
