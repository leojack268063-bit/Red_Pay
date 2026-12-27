begin;

drop policy if exists "Admins read withdrawal history"
  on public.withdrawal_history;
create policy "Admins read withdrawal history"
  on public.withdrawal_history
  for select
  to authenticated
  using (public.get_current_admin_role() in ('admin', 'owner'));

drop policy if exists "Admins read withdrawal fee proofs"
  on public.withdrawal_fee_proofs;
drop policy if exists "Admins manage withdrawal fee proofs"
  on public.withdrawal_fee_proofs;
create policy "Admins read withdrawal fee proofs"
  on public.withdrawal_fee_proofs
  for select
  to authenticated
  using (public.get_current_admin_role() in ('admin', 'owner'));

notify pgrst, 'reload schema';

commit;
