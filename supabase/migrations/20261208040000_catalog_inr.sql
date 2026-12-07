-- The shop shows rupees. Stored amounts stay the same integers (paise). No exchange rate is applied.

alter table public.store_settings
  alter column currency set default 'INR';

update public.store_settings
set
  currency = 'INR',
  announcement = replace(announcement, 'over $75', 'over ₹75')
where id = 1;
