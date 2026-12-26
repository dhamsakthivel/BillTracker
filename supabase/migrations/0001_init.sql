-- Bill Tracker schema. Safe to run on Supabase and on plain Postgres 16
-- after supabase/local/bootstrap.sql has created auth.users and auth.uid().

create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant usage on schema private to authenticated;
  end if;
end $$;

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  timezone text not null default 'America/Halifax',
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  primary key (household_id, user_id)
);

create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  email text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.inbound_addresses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  local_part text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  retired_at timestamptz
);

create table if not exists public.inbound_emails (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households(id) on delete cascade,
  svix_id text not null unique,
  resend_email_id text not null unique,
  from_domain text,
  from_address text,
  subject text,
  auth_result text,
  trust text check (trust in ('trusted', 'new_sender', 'unverified')),
  state text not null default 'received',
  attempts int not null default 0,
  clean_text text,
  delete_text_after timestamptz,
  hand_forwarded boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.forwarding_confirmations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  confirm_url text not null,
  confirmation_code text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.billers (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  display_name text not null,
  website text,
  kind text,
  trusted_domains text[] not null default '{}',
  autopay boolean not null default false
);

create table if not exists public.biller_aliases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  biller_id uuid not null references public.billers(id) on delete cascade,
  normalized_name text not null
);

create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  biller_id uuid references public.billers(id) on delete set null,
  biller_name text not null,
  amount_due_cents bigint check (amount_due_cents is null or amount_due_cents >= 0),
  minimum_due_cents bigint check (minimum_due_cents is null or minimum_due_cents >= 0),
  currency char(3) not null default 'CAD',
  due_on date,
  payment_state text not null default 'unconfirmed'
    check (payment_state in ('unconfirmed', 'autopay_expected', 'confirmed', 'matched')),
  source text not null default 'manual',
  needs_review boolean not null default false,
  review_reason text,
  source_quote text,
  assignee_id uuid,
  confirmed_by uuid,
  confirmed_at timestamptz,
  dismissed_at timestamptz,
  autopay boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, household_id),
  foreign key (household_id, assignee_id)
    references public.household_members (household_id, user_id)
    on delete set null (assignee_id)
);

create table if not exists public.statements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  account_label text not null,
  period_start date,
  period_end date,
  file_hash text,
  state text not null default 'uploaded',
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  statement_id uuid not null references public.statements(id) on delete cascade,
  posted_on date not null,
  description text not null,
  normalized_name text not null,
  amount_cents bigint not null,
  currency char(3) not null default 'CAD',
  direction text not null check (direction in ('out', 'in')),
  row_hash text not null,
  unique (statement_id, row_hash)
);

create table if not exists public.payment_matches (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  bill_id uuid not null,
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  score int not null,
  state text not null check (state in ('suggested', 'confirmed', 'rejected')),
  decided_by uuid,
  foreign key (bill_id, household_id) references public.bills (id, household_id) on delete cascade
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  biller_id uuid references public.billers(id) on delete set null,
  name text not null,
  amount_cents bigint not null check (amount_cents >= 0),
  currency char(3) not null default 'CAD',
  cadence text not null check (cadence in ('weekly', 'monthly', 'quarterly', 'yearly')),
  next_expected_on date,
  trial_ends_on date,
  previous_amount_cents bigint,
  state text not null default 'active'
);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  bill_id uuid not null,
  user_id uuid not null,
  kind text not null,
  channel text not null,
  send_on date not null,
  sent_at timestamptz,
  unique (bill_id, user_id, kind, channel),
  foreign key (bill_id, household_id) references public.bills (id, household_id) on delete cascade
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  keys jsonb not null
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households(id) on delete cascade,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  at timestamptz not null default now()
);

-- Local sign-in tables. Supabase Auth replaces these in production.
create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.sign_in_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create or replace function private.is_member(hid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_member(uuid) from public;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.invites enable row level security;
alter table public.inbound_addresses enable row level security;
alter table public.inbound_emails enable row level security;
alter table public.forwarding_confirmations enable row level security;
alter table public.billers enable row level security;
alter table public.biller_aliases enable row level security;
alter table public.bills enable row level security;
alter table public.statements enable row level security;
alter table public.transactions enable row level security;
alter table public.payment_matches enable row level security;
alter table public.subscriptions enable row level security;
alter table public.reminders enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.audit_log enable row level security;
alter table public.app_users enable row level security;
alter table public.sign_in_codes enable row level security;
alter table public.sessions enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function private.is_member(uuid) to authenticated;
    revoke all on public.households, public.household_members, public.bills,
      public.billers, public.subscriptions, public.statements, public.transactions,
      public.payment_matches, public.inbound_addresses from anon, authenticated;
    grant select on public.households, public.household_members, public.bills,
      public.billers, public.subscriptions, public.statements, public.transactions,
      public.payment_matches, public.inbound_addresses to authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.households, public.household_members, public.bills from anon;
  end if;
end $$;

drop policy if exists "members read household" on public.households;
create policy "members read household" on public.households
  for select to authenticated using (private.is_member(id));

drop policy if exists "members read members" on public.household_members;
create policy "members read members" on public.household_members
  for select to authenticated using (private.is_member(household_id));

drop policy if exists "members read bills" on public.bills;
create policy "members read bills" on public.bills
  for select to authenticated using (private.is_member(household_id));

drop policy if exists "members read billers" on public.billers;
create policy "members read billers" on public.billers
  for select to authenticated using (private.is_member(household_id));

drop policy if exists "members read subscriptions" on public.subscriptions;
create policy "members read subscriptions" on public.subscriptions
  for select to authenticated using (private.is_member(household_id));

drop policy if exists "members read statements" on public.statements;
create policy "members read statements" on public.statements
  for select to authenticated using (private.is_member(household_id));

drop policy if exists "members read transactions" on public.transactions;
create policy "members read transactions" on public.transactions
  for select to authenticated using (private.is_member(household_id));

drop policy if exists "members read matches" on public.payment_matches;
create policy "members read matches" on public.payment_matches
  for select to authenticated using (private.is_member(household_id));

drop policy if exists "members read addresses" on public.inbound_addresses;
create policy "members read addresses" on public.inbound_addresses
  for select to authenticated using (private.is_member(household_id));
