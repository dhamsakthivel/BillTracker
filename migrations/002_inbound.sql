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
