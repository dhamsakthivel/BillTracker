alter table public.inbound_emails add column if not exists body_text text;
alter table public.bills add column if not exists inbound_email_id uuid;
