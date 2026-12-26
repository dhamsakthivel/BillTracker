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
