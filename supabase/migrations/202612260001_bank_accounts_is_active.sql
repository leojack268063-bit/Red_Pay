do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'bank_accounts'
      and column_name = 'active'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'bank_accounts'
      and column_name = 'is_active'
  ) then
    alter table public.bank_accounts rename column active to is_active;
  elsif not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'bank_accounts'
      and column_name = 'is_active'
  ) then
    alter table public.bank_accounts
      add column is_active boolean not null default true;
  end if;
end;
$$;

drop policy if exists "Active bank accounts are public" on public.bank_accounts;
create policy "Active bank accounts are public"
  on public.bank_accounts
  for select
  to anon, authenticated
  using (is_active = true);

notify pgrst, 'reload schema';
