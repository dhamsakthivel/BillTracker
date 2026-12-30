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
