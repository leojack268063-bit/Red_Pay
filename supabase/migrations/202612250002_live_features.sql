alter table public.profiles add column if not exists is_verified boolean not null default false;
alter table public.user_memberships add column if not exists approved_by uuid references public.profiles(id);
alter table public.user_memberships add column if not exists approved_at timestamptz;

create table if not exists public.access_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  payment_submission_id uuid references public.payment_submissions(id),
  code text unique not null,
  status text not null default 'active',
  valid_until timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.withdrawal_fee_proofs (
  id uuid primary key default gen_random_uuid(),
  withdrawal_id uuid not null references public.withdrawal_requests(id) on delete cascade,
  proof_url text not null,
  status text not null default 'pending',
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.support_assignments (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid unique not null references public.support_conversations(id) on delete cascade,
  agent_id uuid references public.profiles(id),
  status text not null default 'needs_human',
  created_at timestamptz not null default now()
);

alter table public.support_conversations add column if not exists needs_human boolean not null default false;
alter table public.support_messages add column if not exists sender_role text;
alter table public.bank_accounts add column if not exists created_at timestamptz not null default now();
alter table public.access_products add column if not exists created_at timestamptz not null default now();

alter table public.access_keys enable row level security;
alter table public.withdrawal_fee_proofs enable row level security;
alter table public.support_assignments enable row level security;

create policy "Users read own access keys" on public.access_keys for select using (auth.uid() = user_id);
create policy "Users read own fee proofs" on public.withdrawal_fee_proofs for select using (
  exists (select 1 from public.withdrawal_requests w where w.id=withdrawal_id and w.user_id=auth.uid())
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.admin_users
    where user_id=auth.uid() and active=true
  );
$$;

create policy "Admins manage profiles" on public.profiles for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage wallets" on public.wallets for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage transactions" on public.wallet_transactions for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage tasks" on public.daily_tasks for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage memberships" on public.membership_plans for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage products" on public.access_products for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage keys" on public.access_keys for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage payments" on public.payment_submissions for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage withdrawals" on public.withdrawal_requests for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage bank accounts" on public.bank_accounts for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage user memberships" on public.user_memberships for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage support conversations" on public.support_conversations for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage support messages" on public.support_messages for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage support assignments" on public.support_assignments for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins read audit logs" on public.audit_logs for select using (public.is_admin());

insert into storage.buckets (id, name, public)
values ('payment-proofs','payment-proofs',false)
on conflict (id) do nothing;

create or replace function public.validate_withdrawal_key(p_user_id uuid, p_code text)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  return exists (
    select 1 from public.access_keys
    where user_id=p_user_id
      and code=upper(trim(p_code))
      and status='active'
      and (valid_until is null or valid_until > now())
  );
end;
$$;
