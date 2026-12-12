-- Joebz PFRS Ledger backend schema for Supabase (PostgreSQL)
-- Run this entire file in Supabase Dashboard > SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role text not null default 'staff' check (role in ('admin','staff')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.joebz_records (
  id uuid primary key default gen_random_uuid(),
  module text not null,
  title text not null,
  reference_no text,
  record_date date,
  amount numeric(18,2) not null default 0,
  status text not null default 'Open',
  data jsonb not null default '{}'::jsonb,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists joebz_records_module_date_idx on public.joebz_records(module, record_date desc);
create index if not exists joebz_records_created_by_idx on public.joebz_records(created_by);

create table if not exists public.joebz_attachments (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.joebz_records(id) on delete cascade,
  module text not null,
  file_name text not null,
  storage_path text not null unique,
  uploaded_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists joebz_attachments_record_idx on public.joebz_attachments(record_id);

create or replace function public.joebz_is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.active = true); $$;

create or replace function public.joebz_is_active()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.active = true); $$;

create or replace function public.joebz_create_profile()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id,email,full_name,role,active)
  values(new.id, coalesce(new.email,''), coalesce(new.raw_user_meta_data->>'full_name',''), 'staff', true)
  on conflict (id) do update set email=excluded.email;
  return new;
end;
$$;
drop trigger if exists joebz_auth_user_profile on auth.users;
create trigger joebz_auth_user_profile after insert on auth.users
for each row execute procedure public.joebz_create_profile();

alter table public.profiles enable row level security;
alter table public.joebz_records enable row level security;
alter table public.joebz_attachments enable row level security;

drop policy if exists "profiles_select_self_or_admin" on public.profiles;
create policy "profiles_select_self_or_admin" on public.profiles
for select to authenticated using (id = auth.uid() or public.joebz_is_admin());
drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update" on public.profiles
for update to authenticated using (public.joebz_is_admin()) with check (public.joebz_is_admin());

drop policy if exists "records_read_active_users" on public.joebz_records;
create policy "records_read_active_users" on public.joebz_records
for select to authenticated using (public.joebz_is_active());
drop policy if exists "records_insert_active_users" on public.joebz_records;
create policy "records_insert_active_users" on public.joebz_records
for insert to authenticated with check (public.joebz_is_active() and created_by = auth.uid());
drop policy if exists "records_update_owner_or_admin" on public.joebz_records;
create policy "records_update_owner_or_admin" on public.joebz_records
for update to authenticated using (public.joebz_is_active() and (created_by = auth.uid() or public.joebz_is_admin()))
with check (public.joebz_is_active() and (created_by = auth.uid() or public.joebz_is_admin()));
drop policy if exists "records_delete_owner_or_admin" on public.joebz_records;
create policy "records_delete_owner_or_admin" on public.joebz_records
for delete to authenticated using (public.joebz_is_active() and (created_by = auth.uid() or public.joebz_is_admin()));

drop policy if exists "attachments_read_active" on public.joebz_attachments;
create policy "attachments_read_active" on public.joebz_attachments
for select to authenticated using (public.joebz_is_active());
drop policy if exists "attachments_insert_owner" on public.joebz_attachments;
create policy "attachments_insert_owner" on public.joebz_attachments
for insert to authenticated with check (public.joebz_is_active() and uploaded_by=auth.uid());
drop policy if exists "attachments_delete_owner_or_admin" on public.joebz_attachments;
create policy "attachments_delete_owner_or_admin" on public.joebz_attachments
for delete to authenticated using (public.joebz_is_active() and (uploaded_by=auth.uid() or public.joebz_is_admin()));

-- Private document bucket. Files are not publicly accessible.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('joebz-documents','joebz-documents',false,10485760,
       array['application/pdf','image/png','image/jpeg','image/webp','text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;

drop policy if exists "joebz_files_read_active" on storage.objects;
create policy "joebz_files_read_active" on storage.objects
for select to authenticated using (bucket_id='joebz-documents' and public.joebz_is_active());
drop policy if exists "joebz_files_upload_active" on storage.objects;
create policy "joebz_files_upload_active" on storage.objects
for insert to authenticated with check (bucket_id='joebz-documents' and public.joebz_is_active() and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "joebz_files_update_owner_or_admin" on storage.objects;
create policy "joebz_files_update_owner_or_admin" on storage.objects
for update to authenticated using (bucket_id='joebz-documents' and public.joebz_is_active() and ((storage.foldername(name))[1]=auth.uid()::text or public.joebz_is_admin()));
drop policy if exists "joebz_files_delete_owner_or_admin" on storage.objects;
create policy "joebz_files_delete_owner_or_admin" on storage.objects
for delete to authenticated using (bucket_id='joebz-documents' and public.joebz_is_active() and ((storage.foldername(name))[1]=auth.uid()::text or public.joebz_is_admin()));

-- IMPORTANT: after creating your first user in Authentication, run this once,
-- replacing the email address. This makes that account the first administrator:
-- update public.profiles set role='admin' where email='YOUR-ADMIN-EMAIL@example.com';
