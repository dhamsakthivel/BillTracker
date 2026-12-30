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
