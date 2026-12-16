-- Madneshwar Logistics — Supabase Schema (Fresh Start, Option A)
-- Run this entire script in the Supabase SQL Editor (Mumbai / ap-south-1 project).
-- After running:
--   1. Authentication -> Providers -> Email: Enable Email/Password.
--   2. Authentication -> Sign In / Providers -> Disable "Allow new users to sign up".
--   3. Authentication -> Users -> Add User: Create the single owner account.

create extension if not exists pgcrypto;

-- 1. Shipments table
create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  consignment_number text not null unique,
  invoice_number text,
  status text not null default 'Pending'
    check (status in ('Pending', 'Picked Up', 'In Transit', 'Out for Delivery', 'Arrived', 'Delivered', 'Cancelled')),
  origin text,
  destination text,
  from_city text,
  to_city text,
  current_location text,
  package_count integer check (package_count is null or package_count >= 0),
  chargeable_weight text,
  edd date,
  booking_date date,
  unloading_date date,
  pod_url text,
  -- Private fields (never exposed to public tracking RPC)
  consignor text,
  consignee text,
  phone text,
  shipment_value text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shipments_consignment_upper check (consignment_number = upper(trim(consignment_number)) and length(trim(consignment_number)) > 0)
);

create index if not exists idx_shipments_invoice_upper
  on public.shipments (upper(trim(invoice_number)))
  where invoice_number is not null and trim(invoice_number) <> '';

create index if not exists idx_shipments_updated_at
  on public.shipments (updated_at desc);

-- 2. Tracking updates (status timeline)
create table if not exists public.tracking_updates (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  status text not null
    check (status in ('Pending', 'Picked Up', 'In Transit', 'Out for Delivery', 'Arrived', 'Delivered', 'Cancelled')),
  location text not null,
  note text,
  event_time timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_tracking_updates_shipment_time
  on public.tracking_updates (shipment_id, event_time asc);

-- 3. Inquiries (B2B Quotes & Contact Form)
create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'Contact Inquiry',
  name text not null,
  company text,
  phone text,
  email text,
  origin text,
  destination text,
  cargo text,
  service_mode text,
  message text,
  status text not null default 'New'
    check (status in ('New', 'Contacted', 'Resolved')),
  created_at timestamptz not null default now()
);

create index if not exists idx_inquiries_created_at
  on public.inquiries (created_at desc);

-- 4. Triggers: normalize consignment/invoice & auto-sync shipment status on timeline insert
create or replace function public.before_shipment_write()
returns trigger
language plpgsql
as $$
begin
  new.consignment_number := upper(trim(new.consignment_number));
  if new.invoice_number is not null then
    new.invoice_number := nullif(trim(new.invoice_number), '');
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_before_shipment_write on public.shipments;
create trigger trg_before_shipment_write
before insert or update on public.shipments
for each row execute function public.before_shipment_write();

create or replace function public.after_tracking_update_insert()
returns trigger
language plpgsql
as $$
begin
  update public.shipments
  set
    status = new.status,
    current_location = new.location,
    updated_at = greatest(updated_at, new.event_time, now())
  where id = new.shipment_id;
  return new;
end;
$$;

drop trigger if exists trg_after_tracking_update_insert on public.tracking_updates;
create trigger trg_after_tracking_update_insert
after insert on public.tracking_updates
for each row execute function public.after_tracking_update_insert();

-- 5. Row Level Security (RLS)
alter table public.shipments enable row level security;
alter table public.tracking_updates enable row level security;
alter table public.inquiries enable row level security;

-- Shipments: owner (authenticated) full access; anon has NO direct access
drop policy if exists "Admin full access on shipments" on public.shipments;
create policy "Admin full access on shipments"
  on public.shipments
  for all
  to authenticated
  using (true)
  with check (true);

-- Tracking updates: owner (authenticated) full access; anon has NO direct access
drop policy if exists "Admin full access on tracking_updates" on public.tracking_updates;
create policy "Admin full access on tracking_updates"
  on public.tracking_updates
  for all
  to authenticated
  using (true)
  with check (true);

-- Inquiries: anon can INSERT only; owner (authenticated) can read/update/delete
drop policy if exists "Public can submit inquiries" on public.inquiries;
create policy "Public can submit inquiries"
  on public.inquiries
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Admin read inquiries" on public.inquiries;
create policy "Admin read inquiries"
  on public.inquiries
  for select
  to authenticated
  using (true);

drop policy if exists "Admin update inquiries" on public.inquiries;
create policy "Admin update inquiries"
  on public.inquiries
  for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Admin delete inquiries" on public.inquiries;
create policy "Admin delete inquiries"
  on public.inquiries
  for delete
  to authenticated
  using (true);

-- 4. Page views (public traffic analytics)
create table if not exists public.page_views (
  id uuid primary key default gen_random_uuid(),
  page text not null,
  referrer text not null default 'Direct',
  device text not null default 'Desktop',
  created_at timestamptz not null default now()
);

create index if not exists idx_page_views_created_at
  on public.page_views (created_at desc);

alter table public.page_views enable row level security;

drop policy if exists "Anon insert page views" on public.page_views;
create policy "Anon insert page views"
  on public.page_views
  for insert
  to anon
  with check (true);

drop policy if exists "Admin read page views" on public.page_views;
create policy "Admin read page views"
  on public.page_views
  for select
  to authenticated
  using (true);

-- Explicit table & sequence grants (RLS alone is not enough without table grants)
revoke all on public.shipments, public.tracking_updates, public.page_views from anon;
grant select, insert, update, delete on public.shipments, public.tracking_updates, public.inquiries to authenticated;
grant select on public.page_views to authenticated;
grant insert on public.inquiries, public.page_views to anon;
grant usage, select on all sequences in schema public to authenticated;

-- 6. Public Tracking RPC (SECURITY DEFINER)
-- Returns ONLY safe tracking fields for an exact consignment OR invoice number match.
-- Never returns consignor, consignee, shipment_value, notes, or any other rows.
create or replace function public.track_shipment_public(
  p_query text,
  p_type text default 'consignment'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_query text := upper(trim(coalesce(p_query, '')));
  v_type text := lower(trim(coalesce(p_type, 'consignment')));
  v_shipment public.shipments%rowtype;
  v_updates jsonb;
begin
  if v_query = '' then
    return null;
  end if;

  if v_type = 'invoice' then
    select * into v_shipment
    from public.shipments
    where upper(trim(invoice_number)) = v_query
    order by created_at desc
    limit 1;
  else
    select * into v_shipment
    from public.shipments
    where consignment_number = v_query
    limit 1;
  end if;

  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'status', tu.status,
        'location', tu.location,
        'note', tu.note,
        'event_time', tu.event_time
      )
      order by tu.event_time asc, tu.created_at asc
    ),
    '[]'::jsonb
  )
  into v_updates
  from public.tracking_updates tu
  where tu.shipment_id = v_shipment.id;

  return jsonb_build_object(
    'consignment_number', v_shipment.consignment_number,
    'invoice_number', v_shipment.invoice_number,
    'status', v_shipment.status,
    'origin', v_shipment.origin,
    'destination', v_shipment.destination,
    'from_city', v_shipment.from_city,
    'to_city', v_shipment.to_city,
    'current_location', v_shipment.current_location,
    'package_count', v_shipment.package_count,
    'chargeable_weight', v_shipment.chargeable_weight,
    'edd', v_shipment.edd,
    'booking_date', v_shipment.booking_date,
    'unloading_date', v_shipment.unloading_date,
    'pod_url', v_shipment.pod_url,
    'updated_at', v_shipment.updated_at,
    'updates', v_updates
  );
end;
$$;

revoke all on function public.track_shipment_public(text, text) from public;
grant execute on function public.track_shipment_public(text, text) to anon, authenticated;

-- 7. Storage bucket for Proof of Delivery (POD) files
insert into storage.buckets (id, name, public)
values ('pods', 'pods', true)
on conflict (id) do nothing;

drop policy if exists "Admin read pods" on storage.objects;
create policy "Admin read pods"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'pods');

drop policy if exists "Admin upload pods" on storage.objects;
create policy "Admin upload pods"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'pods');

drop policy if exists "Admin update pods" on storage.objects;
create policy "Admin update pods"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'pods')
  with check (bucket_id = 'pods');

drop policy if exists "Admin delete pods" on storage.objects;
create policy "Admin delete pods"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'pods');
