create or replace function public.get_current_admin_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select admin.role
  from public.admin_users as admin
  where admin.user_id = auth.uid()
    and admin.active = true
    and admin.role in ('owner', 'super_admin', 'admin', 'finance', 'support')
  limit 1;
$$;

revoke all on function public.get_current_admin_role() from public;
revoke all on function public.get_current_admin_role() from anon;
grant execute on function public.get_current_admin_role() to authenticated;
