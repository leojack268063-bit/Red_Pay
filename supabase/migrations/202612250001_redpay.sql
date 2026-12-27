create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  username text unique not null,
  phone text,
  location text,
  avatar_url text,
  account_status text not null default 'active',
  membership_level text not null default 'starter',
  referral_code text unique not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  promotional_balance numeric(14,2) not null default 35000,
  verified_earnings numeric(14,2) not null default 0,
  pending_earnings numeric(14,2) not null default 0,
  withdrawable_balance numeric(14,2) not null default 0,
  pending_withdrawals numeric(14,2) not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  amount numeric(14,2) not null,
  balance_type text not null,
  description text not null,
  reference text unique not null,
  status text not null default 'completed',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.reward_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(14,2) not null,
  next_claim_at timestamptz not null,
  last_claimed_at timestamptz,
  unique(user_id)
);

create table if not exists public.daily_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  reward numeric(14,2) not null,
  completion_limit integer not null default 1,
  eligibility jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  start_at timestamptz,
  end_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.user_task_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid not null references public.daily_tasks(id) on delete cascade,
  status text not null default 'pending',
  reward numeric(14,2) not null,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  completion_day date not null default (timezone('UTC', now()))::date
);
create unique index if not exists user_task_completions_once_per_day
  on public.user_task_completions (user_id, task_id, completion_day);

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles(id) on delete cascade,
  referred_id uuid references public.profiles(id) on delete set null,
  status text not null default 'registered',
  reward_status text not null default 'pending',
  reward numeric(14,2),
  created_at timestamptz not null default now()
);

create table if not exists public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  price numeric(14,2) not null,
  daily_withdrawal_limit numeric(14,2) not null,
  benefits jsonb not null default '[]'::jsonb,
  active boolean not null default true
);

create table if not exists public.user_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid not null references public.membership_plans(id),
  status text not null default 'pending',
  starts_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.access_products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price numeric(14,2),
  validity text,
  uses integer not null default 1,
  description text,
  active boolean not null default true
);

create table if not exists public.product_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.access_products(id),
  status text not null default 'pending',
  payment_reference text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists public.payment_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null,
  amount numeric(14,2) not null,
  payment_method text,
  payment_reference text not null,
  proof_url text,
  status text not null default 'pending',
  decided_by uuid references public.profiles(id),
  decision_at timestamptz,
  created_at timestamptz not null default now(),
  unique(payment_reference)
);

create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reference text unique not null,
  requested_amount numeric(14,2) not null,
  fee numeric(14,2) not null,
  net_payout numeric(14,2) not null,
  bank_name text not null,
  account_name text not null,
  account_number text not null,
  status text not null default 'pending',
  rejection_reason text,
  decided_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  account_name text not null,
  bank_name text not null,
  account_number text not null,
  payment_purpose text not null,
  active boolean not null default true
);

create table if not exists public.support_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'open',
  ai_enabled boolean not null default true,
  assigned_agent uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.support_conversations(id) on delete cascade,
  sender_id uuid,
  role text not null,
  body text not null,
  attachment_url text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.support_agents (
  id uuid primary key references public.profiles(id) on delete cascade,
  available boolean not null default true
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text,
  type text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null
);

create table if not exists public.admin_users (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role text not null default 'admin',
  permissions jsonb not null default '{}'::jsonb,
  active boolean not null default true
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.reward_schedules enable row level security;
alter table public.daily_tasks enable row level security;
alter table public.user_task_completions enable row level security;
alter table public.referrals enable row level security;
alter table public.membership_plans enable row level security;
alter table public.user_memberships enable row level security;
alter table public.access_products enable row level security;
alter table public.product_purchases enable row level security;
alter table public.payment_submissions enable row level security;
alter table public.withdrawal_requests enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.support_conversations enable row level security;
alter table public.support_messages enable row level security;
alter table public.notifications enable row level security;
alter table public.app_settings enable row level security;
alter table public.audit_logs enable row level security;

create policy "Users read own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "Users read own wallet" on public.wallets for select using (auth.uid() = user_id);
create policy "Users read own transactions" on public.wallet_transactions for select using (auth.uid() = user_id);
create policy "Users read own completions" on public.user_task_completions for select using (auth.uid() = user_id);
create policy "Users read own referrals" on public.referrals for select using (auth.uid() = referrer_id);
create policy "Users read own memberships" on public.user_memberships for select using (auth.uid() = user_id);
create policy "Users read own purchases" on public.product_purchases for select using (auth.uid() = user_id);
create policy "Users read own payments" on public.payment_submissions for select using (auth.uid() = user_id);
create policy "Users create own payments" on public.payment_submissions for insert with check (auth.uid() = user_id);
create policy "Users read own withdrawals" on public.withdrawal_requests for select using (auth.uid() = user_id);
create policy "Users create own withdrawals" on public.withdrawal_requests for insert with check (auth.uid() = user_id);
create policy "Users read own conversations" on public.support_conversations for select using (auth.uid() = user_id);
create policy "Users read own messages" on public.support_messages for select using (exists (select 1 from public.support_conversations c where c.id=conversation_id and c.user_id=auth.uid()));
create policy "Users read own notifications" on public.notifications for select using (auth.uid() = user_id);
create policy "Users update own notifications" on public.notifications for update using (auth.uid() = user_id);
create policy "Active public tasks" on public.daily_tasks for select using (active = true);
create policy "Active public plans" on public.membership_plans for select using (active = true);
create policy "Active public products" on public.access_products for select using (active = true);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id, full_name, username, phone, referral_code)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name','New User'),
    coalesce(new.raw_user_meta_data->>'username','user_' || substr(new.id::text,1,8)),
    new.raw_user_meta_data->>'phone',
    'RP' || upper(substr(md5(random()::text),1,8))
  );
  insert into public.wallets(user_id) values (new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
