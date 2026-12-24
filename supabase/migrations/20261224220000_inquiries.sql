-- Phase 3 Wave 3D PR 3D.5 — Contact / apothecary inquiry form + rate limit + admin inbox.
-- Separate table; never overload profiles/orders (Owner decision 1).
-- Public inserts go only through submit_inquiry (rate-limited SECURITY DEFINER).
-- Anon/customer cannot SELECT/UPDATE/DELETE. Admin SELECT + UPDATE via is_admin().
-- Local/CI until the owner applies on hosted Supabase (do not db push from this PR).

-- =============================================================================
-- TABLE: inquiries
-- =============================================================================

create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  order_number text,
  message text not null,
  status text not null default 'open'
    check (status in ('open', 'resolved')),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint inquiries_name_len_chk check (
    char_length(btrim(name)) between 2 and 80
  ),
  constraint inquiries_email_len_chk check (
    char_length(btrim(email)) between 3 and 254
  ),
  constraint inquiries_order_number_len_chk check (
    order_number is null or char_length(order_number) between 1 and 64
  ),
  constraint inquiries_message_len_chk check (
    char_length(btrim(message)) between 10 and 2000
  ),
  constraint inquiries_resolved_at_chk check (
    (status = 'open' and resolved_at is null)
    or (status = 'resolved' and resolved_at is not null)
  )
);

create index inquiries_status_created_idx
  on public.inquiries (status, created_at desc);

create index inquiries_created_idx
  on public.inquiries (created_at desc);

create index inquiries_email_idx
  on public.inquiries (email);

comment on table public.inquiries is
  'Public contact / apothecary inquiry intake. Inserts only via submit_inquiry; admin select/update via is_admin().';

comment on column public.inquiries.email is
  'Lowercased and trimmed at insert time.';

comment on column public.inquiries.order_number is
  'Optional customer-supplied order reference (UUID or free text).';

comment on column public.inquiries.status is
  'open (default) or resolved. resolved_at set when resolved, cleared when reopened.';

-- =============================================================================
-- TABLE: inquiry_attempts (rate-limit ledger; mirrors order_attempts)
-- =============================================================================

create table public.inquiry_attempts (
  id uuid primary key default gen_random_uuid(),
  rate_key text not null,
  attempted_at timestamptz not null default now(),
  constraint inquiry_attempts_rate_key_len_chk check (
    char_length(btrim(rate_key)) between 1 and 200
  )
);

create index inquiry_attempts_key_time_idx
  on public.inquiry_attempts (rate_key, attempted_at desc);

comment on table public.inquiry_attempts is
  'Rate-limit ledger for submit_inquiry (5 attempts per rate_key per 10 minutes). Internal only.';

-- =============================================================================
-- RLS
-- =============================================================================

alter table public.inquiries enable row level security;
alter table public.inquiry_attempts enable row level security;

-- No anon policies on inquiries. No public INSERT (bypasses rate limit).
-- Admin select
create policy inquiries_select_admin on public.inquiries
  for select to authenticated
  using ((select public.is_admin()));

-- Admin update (mark resolved / reopen)
create policy inquiries_update_admin on public.inquiries
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- inquiry_attempts: no policies — accessed only via SECURITY DEFINER functions.

grant select, update on public.inquiries to authenticated;
revoke all on public.inquiries from anon;
revoke insert, delete on public.inquiries from authenticated;

revoke all on public.inquiry_attempts from anon;
revoke all on public.inquiry_attempts from authenticated;

-- =============================================================================
-- FUNCTION: check_inquiry_rate_limit (internal; 5 / 10 min per rate_key)
-- =============================================================================

create or replace function public.check_inquiry_rate_limit(p_rate_key text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text := btrim(coalesce(p_rate_key, ''));
  v_recent_count integer;
  v_cutoff timestamptz;
begin
  if v_key = '' or char_length(v_key) > 200 then
    raise exception 'Inquiry rate key is required';
  end if;

  v_cutoff := now() - interval '10 minutes';

  delete from public.inquiry_attempts
  where rate_key = v_key
    and attempted_at < v_cutoff;

  select count(*) into v_recent_count
  from public.inquiry_attempts
  where rate_key = v_key
    and attempted_at >= v_cutoff;

  if v_recent_count >= 5 then
    raise exception 'Too many inquiries. Please wait before trying again.';
  end if;

  insert into public.inquiry_attempts (rate_key, attempted_at)
  values (v_key, now());
end;
$$;

revoke all on function public.check_inquiry_rate_limit(text) from public;
revoke all on function public.check_inquiry_rate_limit(text) from anon;
revoke all on function public.check_inquiry_rate_limit(text) from authenticated;

comment on function public.check_inquiry_rate_limit(text) is
  'Enforces 5 inquiries per rate_key per 10 minutes via inquiry_attempts. Internal use only.';

-- =============================================================================
-- FUNCTION: inquiry_client_ip_from_headers (internal; PostgREST request.headers)
-- =============================================================================

create or replace function public.inquiry_client_ip_from_headers()
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_headers json;
  v_raw text;
  v_first text;
begin
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::json;
  exception
    when others then
      return null;
  end;

  if v_headers is null then
    return null;
  end if;

  -- Prefer edge-set headers; first hop only. Validate as a simple IP token.
  v_raw := coalesce(
    nullif(btrim(coalesce(v_headers ->> 'cf-connecting-ip', '')), ''),
    nullif(btrim(coalesce(v_headers ->> 'x-real-ip', '')), ''),
    nullif(btrim(coalesce(v_headers ->> 'x-forwarded-for', '')), '')
  );
  if v_raw is null then
    return null;
  end if;

  v_first := lower(btrim(split_part(v_raw, ',', 1)));
  if v_first = '' or char_length(v_first) > 64 then
    return null;
  end if;
  if v_first !~ '^[0-9a-f:.]+$' then
    return null;
  end if;

  return v_first;
end;
$$;

revoke all on function public.inquiry_client_ip_from_headers() from public;
revoke all on function public.inquiry_client_ip_from_headers() from anon;
revoke all on function public.inquiry_client_ip_from_headers() from authenticated;

comment on function public.inquiry_client_ip_from_headers() is
  'Reads client IP from PostgREST request.headers (cf-connecting-ip, x-real-ip, x-forwarded-for). Internal use only.';

-- =============================================================================
-- FUNCTION: submit_inquiry (public insert path; rate-limited)
-- Zero overloads: single 5-arg signature.
-- p_rate_key is kept for the original signature; throttling ignores it.
-- Rate keys are derived in SQL from request IP and/or the submitted email.
-- =============================================================================

create or replace function public.submit_inquiry(
  p_name text,
  p_email text,
  p_order_number text,
  p_message text,
  p_rate_key text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_order text := nullif(btrim(coalesce(p_order_number, '')), '');
  v_message text := btrim(coalesce(p_message, ''));
  v_ip text := public.inquiry_client_ip_from_headers();
  v_email_key text;
  v_id uuid;
begin
  -- Ignore caller-supplied p_rate_key so a direct RPC cannot rotate past the limit.
  -- Always throttle by email; also throttle by request IP when PostgREST supplies one.
  v_email_key := 'email:' || left(coalesce(nullif(v_email, ''), 'missing'), 180);
  if v_ip is not null then
    perform public.check_inquiry_rate_limit('ip:' || v_ip);
  end if;
  perform public.check_inquiry_rate_limit(v_email_key);

  if char_length(v_name) < 2 then
    raise exception 'Enter your name.';
  end if;
  if char_length(v_name) > 80 then
    raise exception 'Keep the name under 80 characters.';
  end if;

  if char_length(v_email) < 3 or position('@' in v_email) < 2 then
    raise exception 'Enter a valid email address.';
  end if;
  if char_length(v_email) > 254 then
    raise exception 'That email address is too long.';
  end if;

  if v_order is not null and char_length(v_order) > 64 then
    raise exception 'Keep the order reference under 64 characters.';
  end if;

  if char_length(v_message) < 10 then
    raise exception 'Share a little more in your message.';
  end if;
  if char_length(v_message) > 2000 then
    raise exception 'Keep the message under 2000 characters.';
  end if;

  insert into public.inquiries (name, email, order_number, message, status)
  values (v_name, v_email, v_order, v_message, 'open')
  returning id into v_id;

  return v_id;
end;
$$;

comment on function public.submit_inquiry(text, text, text, text, text) is
  'Rate-limited public inquiry insert. Returns the new inquiry id. Throttle keys are derived from request IP and email; p_rate_key is ignored. Anon/authenticated/service_role may execute; table INSERT is not granted.';

revoke all on function public.submit_inquiry(text, text, text, text, text) from public;
grant execute on function public.submit_inquiry(text, text, text, text, text) to anon, authenticated, service_role;
