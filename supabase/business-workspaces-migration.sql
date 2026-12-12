-- Joebz multi-business workspace migration
-- Run in Supabase SQL Editor before publishing the updated app.js.
-- Keeps existing records. Existing records with business_id IS NULL are deliberately
-- left unassigned so they are not silently placed in the wrong business.

begin;

-- The business table already exists in the current Joebz Supabase project.
-- These statements are safe if the table and columns are already present.
create table if not exists public.joebz_businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  entity_type text,
  accounting_framework text,
  created_at timestamptz not null default now()
);

create unique index if not exists joebz_businesses_name_uidx
  on public.joebz_businesses (name);

do $$
begin
  if (
    select count(*) from public.joebz_businesses
    where name in ('B Computer Sales','A Computer Sales','A Corporation')
  ) <> 3 then
    raise exception 'Expected all three businesses: B Computer Sales, A Computer Sales, and A Corporation. Check joebz_businesses before continuing.';
  end if;
end;
$$;

alter table public.joebz_records
  add column if not exists business_id uuid
  references public.joebz_businesses(id) on delete restrict;

create index if not exists joebz_records_business_module_date_idx
  on public.joebz_records (business_id, module, created_at desc);

create table if not exists public.joebz_business_access (
  user_id uuid not null references auth.users(id) on delete cascade,
  business_id uuid not null references public.joebz_businesses(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, business_id)
);

create index if not exists joebz_business_access_business_idx
  on public.joebz_business_access (business_id);

-- Administrators automatically have access to all three workspaces.
insert into public.joebz_business_access (user_id, business_id)
select p.id, b.id
from public.profiles p
cross join public.joebz_businesses b
where p.role = 'admin' and p.active = true
on conflict do nothing;

create or replace function public.joebz_can_access_business(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.joebz_is_active()
     and (
       public.joebz_is_admin()
       or exists (
         select 1
         from public.joebz_business_access a
         where a.user_id = auth.uid()
           and a.business_id = p_business_id
       )
     );
$$;

alter table public.joebz_businesses enable row level security;
alter table public.joebz_business_access enable row level security;
alter table public.joebz_records enable row level security;
alter table public.joebz_attachments enable row level security;

-- Business list: administrators see all; staff see only assigned businesses.
drop policy if exists joebz_businesses_read_assigned on public.joebz_businesses;
create policy joebz_businesses_read_assigned
on public.joebz_businesses for select to authenticated
using (public.joebz_can_access_business(id));

drop policy if exists joebz_businesses_admin_manage on public.joebz_businesses;
create policy joebz_businesses_admin_manage
on public.joebz_businesses for all to authenticated
using (public.joebz_is_admin())
with check (public.joebz_is_admin());

-- Users can see their own assignments; administrators can manage assignments.
drop policy if exists joebz_business_access_read_self_admin on public.joebz_business_access;
create policy joebz_business_access_read_self_admin
on public.joebz_business_access for select to authenticated
using (user_id = auth.uid() or public.joebz_is_admin());

drop policy if exists joebz_business_access_admin_manage on public.joebz_business_access;
create policy joebz_business_access_admin_manage
on public.joebz_business_access for all to authenticated
using (public.joebz_is_admin())
with check (public.joebz_is_admin());

-- Replace broad record policies with business-aware policies.
drop policy if exists records_read_active_users on public.joebz_records;
drop policy if exists records_insert_active_users on public.joebz_records;
drop policy if exists records_update_owner_or_admin on public.joebz_records;
drop policy if exists records_delete_owner_or_admin on public.joebz_records;
drop policy if exists joebz_records_read_business on public.joebz_records;
drop policy if exists joebz_records_insert_business on public.joebz_records;
drop policy if exists joebz_records_update_business on public.joebz_records;
drop policy if exists joebz_records_delete_business on public.joebz_records;

create policy joebz_records_read_business
on public.joebz_records for select to authenticated
using (public.joebz_is_active() and public.joebz_can_access_business(business_id));

create policy joebz_records_insert_business
on public.joebz_records for insert to authenticated
with check (
  public.joebz_is_active()
  and business_id is not null
  and public.joebz_can_access_business(business_id)
  and created_by = auth.uid()
);

create policy joebz_records_update_business
on public.joebz_records for update to authenticated
using (
  public.joebz_is_active()
  and public.joebz_can_access_business(business_id)
  and (created_by = auth.uid() or public.joebz_is_admin())
)
with check (
  public.joebz_is_active()
  and business_id is not null
  and public.joebz_can_access_business(business_id)
  and (created_by = auth.uid() or public.joebz_is_admin())
);

create policy joebz_records_delete_business
on public.joebz_records for delete to authenticated
using (
  public.joebz_is_active()
  and public.joebz_can_access_business(business_id)
  and (created_by = auth.uid() or public.joebz_is_admin())
);

-- Attachments inherit access from their parent record's business.
drop policy if exists attachments_read_active on public.joebz_attachments;
drop policy if exists attachments_insert_owner on public.joebz_attachments;
drop policy if exists attachments_delete_owner_or_admin on public.joebz_attachments;
drop policy if exists joebz_attachments_read_business on public.joebz_attachments;
drop policy if exists joebz_attachments_insert_business on public.joebz_attachments;
drop policy if exists joebz_attachments_delete_business on public.joebz_attachments;

create policy joebz_attachments_read_business
on public.joebz_attachments for select to authenticated
using (
  public.joebz_is_active()
  and exists (
    select 1 from public.joebz_records r
    where r.id = record_id
      and public.joebz_can_access_business(r.business_id)
  )
);

create policy joebz_attachments_insert_business
on public.joebz_attachments for insert to authenticated
with check (
  public.joebz_is_active()
  and uploaded_by = auth.uid()
  and exists (
    select 1 from public.joebz_records r
    where r.id = record_id
      and r.business_id is not null
      and public.joebz_can_access_business(r.business_id)
  )
);

create policy joebz_attachments_delete_business
on public.joebz_attachments for delete to authenticated
using (
  public.joebz_is_active()
  and (uploaded_by = auth.uid() or public.joebz_is_admin())
  and exists (
    select 1 from public.joebz_records r
    where r.id = record_id
      and public.joebz_can_access_business(r.business_id)
  )
);

grant select, insert, update, delete on public.joebz_businesses to authenticated;
grant select, insert, update, delete on public.joebz_business_access to authenticated;
grant select, insert, update, delete on public.joebz_records to authenticated;
grant select, insert, delete on public.joebz_attachments to authenticated;

commit;

-- Check seeded business rows:
-- select id, name, entity_type, accounting_framework
-- from public.joebz_businesses order by name;

-- Check old records that still need an individual business assignment:
-- select id, module, title, reference_no, created_at
-- from public.joebz_records where business_id is null order by created_at;

-- Assign one old record after reviewing its business:
-- update public.joebz_records
-- set business_id = (select id from public.joebz_businesses where name = 'B Computer Sales')
-- where id = 'PASTE-RECORD-UUID-HERE';


-- Private file access is also scoped to the business of the parent record.
drop policy if exists joebz_files_read_active on storage.objects;
drop policy if exists joebz_files_upload_active on storage.objects;
drop policy if exists joebz_files_update_owner_or_admin on storage.objects;
drop policy if exists joebz_files_delete_owner_or_admin on storage.objects;
drop policy if exists joebz_files_read_business on storage.objects;
drop policy if exists joebz_files_upload_business on storage.objects;
drop policy if exists joebz_files_update_business on storage.objects;
drop policy if exists joebz_files_delete_business on storage.objects;

create policy joebz_files_read_business
on storage.objects for select to authenticated
using (
  bucket_id = 'joebz-documents'
  and exists (
    select 1 from public.joebz_records r
    where r.id = ((storage.foldername(name))[3])::uuid
      and public.joebz_can_access_business(r.business_id)
  )
);

create policy joebz_files_upload_business
on storage.objects for insert to authenticated
with check (
  bucket_id = 'joebz-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.joebz_records r
    where r.id = ((storage.foldername(name))[3])::uuid
      and r.business_id is not null
      and public.joebz_can_access_business(r.business_id)
  )
);

create policy joebz_files_update_business
on storage.objects for update to authenticated
using (
  bucket_id = 'joebz-documents'
  and exists (
    select 1 from public.joebz_records r
    where r.id = ((storage.foldername(name))[3])::uuid
      and public.joebz_can_access_business(r.business_id)
  )
)
with check (
  bucket_id = 'joebz-documents'
  and exists (
    select 1 from public.joebz_records r
    where r.id = ((storage.foldername(name))[3])::uuid
      and public.joebz_can_access_business(r.business_id)
  )
);

create policy joebz_files_delete_business
on storage.objects for delete to authenticated
using (
  bucket_id = 'joebz-documents'
  and exists (
    select 1 from public.joebz_records r
    where r.id = ((storage.foldername(name))[3])::uuid
      and public.joebz_can_access_business(r.business_id)
  )
);
