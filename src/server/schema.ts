export const INIT_MIGRATION = "001_init.sql";
export const INBOUND_MIGRATION = "002_inbound.sql";
export const BILL_MAIL_MIGRATION = "003_bill_mail.sql";
export const BILL_CATEGORY_MIGRATION = "004_bill_category.sql";
export const GMAIL_CONNECT_MIGRATION = "005_gmail_connect.sql";
export const ACCOUNTS_MIGRATION = "006_accounts.sql";

export const INIT_SQL = `
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  timezone text not null default 'America/Halifax',
  stage text not null default 'production',
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id text not null,
  email text not null,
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

create table if not exists public.forwarding_confirmations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  confirm_url text not null,
  confirmation_code text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  biller_name text not null,
  amount_due_cents bigint check (amount_due_cents is null or amount_due_cents >= 0),
  currency char(3) not null default 'CAD',
  due_on date,
  payment_state text not null default 'unconfirmed'
    check (payment_state in ('unconfirmed', 'autopay_expected', 'confirmed', 'matched')),
  source text not null default 'manual',
  needs_review boolean not null default false,
  review_reason text,
  source_quote text,
  assignee_id text,
  confirmed_by text,
  confirmed_at timestamptz,
  dismissed_at timestamptz,
  autopay boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, household_id),
  foreign key (household_id, assignee_id)
    references public.household_members (household_id, user_id)
    on delete set null (assignee_id)
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  amount_cents bigint not null check (amount_cents >= 0),
  currency char(3) not null default 'CAD',
  cadence text not null check (cadence in ('weekly', 'monthly', 'quarterly', 'yearly')),
  state text not null default 'active'
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households(id) on delete cascade,
  actor_id text,
  action text not null,
  entity text not null,
  entity_id uuid,
  at timestamptz not null default now()
);
`;

export const INBOUND_SQL = `
create table if not exists public.inbound_emails (
  id uuid primary key default gen_random_uuid(),
  resend_email_id text not null unique,
  svix_id text unique,
  household_id uuid references public.households(id) on delete cascade,
  from_address text,
  subject text,
  auth_result text,
  trust text,
  state text not null default 'received',
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);
`;

export const BILL_MAIL_SQL = `
alter table public.inbound_emails add column if not exists body_text text;
alter table public.bills add column if not exists inbound_email_id uuid;
`;

export const BILL_CATEGORY_SQL = `
alter table public.bills add column if not exists category text;
alter table public.bills add column if not exists category_locked boolean not null default false;

alter table public.bills drop constraint if exists bills_category_check;
alter table public.bills add constraint bills_category_check
  check (
    category is null
    or category in (
      'housing',
      'utilities',
      'phone_internet',
      'insurance',
      'transport',
      'tax',
      'subscriptions',
      'other'
    )
  );
`;

export const GMAIL_CONNECT_SQL = `
create table if not exists public.app_keys (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.gmail_oauth_states (
  state_hash text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  user_id text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.gmail_connections (
  household_id uuid primary key references public.households(id) on delete cascade,
  google_email text not null,
  refresh_token_enc text not null,
  setup_status text not null default 'needs_forwarding_approval'
    check (setup_status in (
      'needs_forwarding_approval',
      'waiting_for_confirmation',
      'filter_ready',
      'error'
    )),
  setup_detail text,
  filter_id text,
  updated_at timestamptz not null default now()
);
`;

export const ACCOUNTS_SQL = `
create table if not exists public.accounts (
  id text primary key,
  google_sub text not null unique,
  email text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.account_sessions (
  token_hash text primary key,
  account_id text not null references public.accounts(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.login_oauth_states (
  state_hash text primary key,
  intent text not null check (intent in ('login', 'signup')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
`;
