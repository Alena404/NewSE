
create extension if not exists pg_trgm with schema extensions;

-- ===== Roles & permissions =====
create type public.app_role as enum ('super_admin','medical_director','administrator','doctor','nurse','lab_technician','pharmacist','cashier');

create table public.roles (
  code public.app_role primary key,
  name text not null,
  description text
);
grant select on public.roles to authenticated;
grant all on public.roles to service_role;
alter table public.roles enable row level security;
create policy "Signed-in users read roles" on public.roles for select to authenticated using (true);
insert into public.roles (code,name,description) values
 ('super_admin','Super Administrator','Manage system settings, users, roles and configuration'),
 ('medical_director','Medical Director','Management dashboards, reports and operational oversight'),
 ('administrator','Administrator','Billing, financial records and administrative operations'),
 ('doctor','Doctor','Patient records, consultations, diagnoses and prescriptions'),
 ('nurse','Nurse','Registration, triage, vital signs and maternity follow-up'),
 ('lab_technician','Laboratory Technician','Laboratory requests and results'),
 ('pharmacist','Pharmacist','Dispensing, stock management and expiry tracking'),
 ('cashier','Cashier','Invoices, payments and daily cash reconciliation');

create table public.permissions (
  code text primary key,
  module text not null,
  description text not null
);
create table public.role_permissions (
  role public.app_role not null references public.roles(code) on delete cascade,
  permission_code text not null references public.permissions(code) on delete cascade,
  primary key (role, permission_code)
);
create index role_permissions_perm_idx on public.role_permissions(permission_code);
grant select on public.permissions, public.role_permissions to authenticated;
grant all on public.permissions, public.role_permissions to service_role;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
create policy "Signed-in users read permissions" on public.permissions for select to authenticated using (true);
create policy "Signed-in users read role permissions" on public.role_permissions for select to authenticated using (true);
insert into public.permissions (code,module,description) values
 ('users.manage','administration','Manage staff accounts and roles'),
 ('audit.view','security','View audit logs'),
 ('patients.view','patients','View patient records'),
 ('patients.write','patients','Register and edit patients'),
 ('appointments.manage','appointments','Schedule and manage appointments'),
 ('queue.manage','queue','Check in patients and update queue status'),
 ('emr.write','consultations','Record consultations, diagnoses and prescriptions'),
 ('vitals.write','consultations','Record vital signs'),
 ('lab.manage','laboratory','Manage laboratory requests and results'),
 ('pharmacy.manage','pharmacy','Manage inventory and dispensing'),
 ('billing.manage','billing','Manage invoices and payments'),
 ('maternity.manage','maternity','Manage antenatal care'),
 ('reports.view','reports','View reports and analytics');
insert into public.role_permissions (role, permission_code)
select 'super_admin', code from public.permissions;
insert into public.role_permissions (role, permission_code) values
 ('medical_director','audit.view'),('medical_director','patients.view'),('medical_director','reports.view'),('medical_director','appointments.manage'),('medical_director','queue.manage'),
 ('administrator','patients.view'),('administrator','billing.manage'),('administrator','reports.view'),('administrator','appointments.manage'),
 ('doctor','patients.view'),('doctor','patients.write'),('doctor','emr.write'),('doctor','vitals.write'),('doctor','queue.manage'),('doctor','appointments.manage'),('doctor','maternity.manage'),
 ('nurse','patients.view'),('nurse','patients.write'),('nurse','vitals.write'),('nurse','queue.manage'),('nurse','appointments.manage'),('nurse','maternity.manage'),
 ('lab_technician','patients.view'),('lab_technician','lab.manage'),
 ('pharmacist','patients.view'),('pharmacist','pharmacy.manage'),
 ('cashier','patients.view'),('cashier','billing.manage');

-- ===== Profiles & user roles =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  phone text,
  department text,
  preferred_language text not null default 'en' check (preferred_language in ('en','fr')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  assigned_by uuid,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
create index user_roles_user_idx on public.user_roles(user_id);
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
grant select, insert, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.has_any_role(_user_id uuid, _roles public.app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles ur join public.profiles p on p.id = ur.user_id
                 where ur.user_id = _user_id and ur.role = any(_roles) and p.is_active)
$$;
create or replace function public.is_staff(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles ur join public.profiles p on p.id = ur.user_id
                 where ur.user_id = _user_id and p.is_active)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.has_any_role(uuid, public.app_role[]) from public, anon;
revoke execute on function public.is_staff(uuid) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
grant execute on function public.has_any_role(uuid, public.app_role[]) to authenticated, service_role;
grant execute on function public.is_staff(uuid) to authenticated, service_role;

create policy "Read own or staff profiles" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Update own or admin profiles" on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select public.has_role((select auth.uid()),'super_admin')))
  with check (id = (select auth.uid()) or (select public.has_role((select auth.uid()),'super_admin')));

create policy "Read own or admin roles" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()),'super_admin')));
create policy "Super admins assign roles" on public.user_roles for insert to authenticated
  with check ((select public.has_role((select auth.uid()),'super_admin')));
create policy "Super admins remove roles" on public.user_roles for delete to authenticated
  using ((select public.has_role((select auth.uid()),'super_admin')));

-- Prevent non-admins from deactivating themselves / changing is_active
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_active is distinct from old.is_active and not public.has_role(auth.uid(),'super_admin') then
    raise exception 'Only a Super Administrator can change account status';
  end if;
  if new.id = auth.uid() and new.is_active = false and old.is_active = true then
    raise exception 'You cannot deactivate your own account';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_protect before update on public.profiles for each row execute function public.protect_profile_fields();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email,'@',1)), new.email);
  -- Bootstrap: the first account becomes Super Administrator
  if not exists (select 1 from public.user_roles where role = 'super_admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'super_admin');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ===== Audit logs =====
create table public.audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid,
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create index audit_logs_record_idx on public.audit_logs(table_name, record_id);
create index audit_logs_user_idx on public.audit_logs(user_id);
grant select on public.audit_logs to authenticated;
grant all on public.audit_logs to service_role;
alter table public.audit_logs enable row level security;
create policy "Admins and directors read audit logs" on public.audit_logs for select to authenticated
  using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director']::public.app_role[])));

create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare rid text;
begin
  if tg_op = 'DELETE' then rid := (to_jsonb(old)->>'id'); else rid := (to_jsonb(new)->>'id'); end if;
  insert into public.audit_logs (user_id, action, table_name, record_id, old_data, new_data)
  values (auth.uid(), lower(tg_op), tg_table_name, rid,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create or replace function public.log_record_access(_table text, _record_id text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff(auth.uid()) then raise exception 'Not authorised'; end if;
  insert into public.audit_logs (user_id, action, table_name, record_id) values (auth.uid(), 'view', _table, _record_id);
end $$;
revoke execute on function public.log_record_access(text, text) from public, anon;
grant execute on function public.log_record_access(text, text) to authenticated;

create trigger audit_user_roles after insert or update or delete on public.user_roles for each row execute function public.audit_row_change();
create trigger audit_profiles after update on public.profiles for each row execute function public.audit_row_change();

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;

-- ===== Patients =====
create sequence public.patient_number_seq;
create table public.patients (
  id uuid primary key default gen_random_uuid(),
  patient_number text not null unique,
  first_name text not null check (length(trim(first_name)) > 0),
  last_name text not null check (length(trim(last_name)) > 0),
  other_names text,
  date_of_birth date not null,
  sex text not null check (sex in ('male','female')),
  phone text,
  phone_normalized text generated always as (regexp_replace(coalesce(phone,''), '\D', '', 'g')) stored,
  email text,
  address text,
  city text,
  national_id text,
  occupation text,
  marital_status text check (marital_status in ('single','married','divorced','widowed')),
  blood_group text check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  insurance_provider text,
  insurance_number text,
  notes text,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index patients_last_first_idx on public.patients(lower(last_name), lower(first_name));
create index patients_phone_idx on public.patients(phone_normalized);
create index patients_dob_idx on public.patients(date_of_birth);
create index patients_name_trgm on public.patients using gin ((lower(first_name || ' ' || last_name)) extensions.gin_trgm_ops);
create index patients_created_idx on public.patients(created_at desc);

create or replace function public.assign_patient_number()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.patient_number is null or new.patient_number = '' then
    new.patient_number := 'CC-' || to_char(now(),'YYYY') || '-' || lpad(nextval('public.patient_number_seq')::text, 6, '0');
  end if;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end $$;
create trigger patients_number before insert on public.patients for each row execute function public.assign_patient_number();
create trigger patients_updated before update on public.patients for each row execute function public.set_updated_at();
create trigger audit_patients after insert or update or delete on public.patients for each row execute function public.audit_row_change();

grant select, insert, update, delete on public.patients to authenticated;
grant usage on sequence public.patient_number_seq to authenticated;
grant all on public.patients to service_role;
alter table public.patients enable row level security;
create policy "Staff view patients" on public.patients for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "Clinical staff register patients" on public.patients for insert to authenticated
  with check ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])));
create policy "Clinical staff edit patients" on public.patients for update to authenticated
  using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])))
  with check ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])));
create policy "Super admins delete patients" on public.patients for delete to authenticated using ((select public.has_role((select auth.uid()),'super_admin')));

create table public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  full_name text not null,
  relationship text,
  phone text not null,
  address text,
  is_primary boolean not null default true,
  created_at timestamptz not null default now()
);
create index emergency_contacts_patient_idx on public.emergency_contacts(patient_id);
grant select, insert, update, delete on public.emergency_contacts to authenticated;
grant all on public.emergency_contacts to service_role;
alter table public.emergency_contacts enable row level security;
create policy "Staff view emergency contacts" on public.emergency_contacts for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "Clinical staff add emergency contacts" on public.emergency_contacts for insert to authenticated
  with check ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])));
create policy "Clinical staff edit emergency contacts" on public.emergency_contacts for update to authenticated
  using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])))
  with check ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])));
create policy "Clinical staff delete emergency contacts" on public.emergency_contacts for delete to authenticated
  using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])));
create trigger audit_emergency_contacts after insert or update or delete on public.emergency_contacts for each row execute function public.audit_row_change();

create or replace function public.find_potential_duplicates(_first_name text, _last_name text, _dob date, _phone text, _exclude uuid default null)
returns table (id uuid, patient_number text, first_name text, last_name text, date_of_birth date, phone text, reason text)
language plpgsql stable security invoker set search_path = public, extensions as $$
declare p text := regexp_replace(coalesce(_phone,''), '\D', '', 'g');
begin
  return query
  select pt.id, pt.patient_number, pt.first_name, pt.last_name, pt.date_of_birth, pt.phone,
    case
      when length(p) >= 8 and pt.phone_normalized = p then 'Same telephone number'
      when pt.date_of_birth = _dob and lower(pt.first_name)=lower(trim(_first_name)) and lower(pt.last_name)=lower(trim(_last_name)) then 'Same name and date of birth'
      else 'Similar name and same date of birth'
    end
  from public.patients pt
  where (_exclude is null or pt.id <> _exclude)
    and (
      (length(p) >= 8 and pt.phone_normalized = p)
      or (pt.date_of_birth = _dob and similarity(lower(pt.first_name || ' ' || pt.last_name), lower(trim(_first_name) || ' ' || trim(_last_name))) > 0.45)
    )
  limit 10;
end $$;
revoke execute on function public.find_potential_duplicates(text,text,date,text,uuid) from public, anon;
grant execute on function public.find_potential_duplicates(text,text,date,text,uuid) to authenticated;

-- ===== Appointments =====
create type public.appointment_status as enum ('scheduled','checked_in','completed','cancelled','no_show');
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  doctor_id uuid references public.profiles(id) on delete set null,
  department text not null default 'general',
  scheduled_at timestamptz not null,
  duration_minutes int not null default 15 check (duration_minutes between 5 and 240),
  reason text,
  status public.appointment_status not null default 'scheduled',
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index appointments_patient_idx on public.appointments(patient_id);
create index appointments_doctor_idx on public.appointments(doctor_id);
create index appointments_scheduled_idx on public.appointments(scheduled_at);
grant select, insert, update, delete on public.appointments to authenticated;
grant all on public.appointments to service_role;
alter table public.appointments enable row level security;
create policy "Staff view appointments" on public.appointments for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "Front desk creates appointments" on public.appointments for insert to authenticated
  with check ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])));
create policy "Front desk updates appointments" on public.appointments for update to authenticated
  using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])))
  with check ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])));
create policy "Admins delete appointments" on public.appointments for delete to authenticated using ((select public.has_role((select auth.uid()),'super_admin')));
create trigger appointments_updated before update on public.appointments for each row execute function public.set_updated_at();
create trigger audit_appointments after insert or update or delete on public.appointments for each row execute function public.audit_row_change();

-- ===== Visits =====
create sequence public.visit_number_seq;
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  visit_number text not null unique,
  billing_reference text not null unique,
  patient_id uuid not null references public.patients(id) on delete cascade,
  appointment_id uuid references public.appointments(id) on delete set null,
  department text not null default 'general',
  visit_type text not null default 'outpatient' check (visit_type in ('outpatient','inpatient','emergency','antenatal','laboratory','pharmacy')),
  status text not null default 'open' check (status in ('open','closed','cancelled')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index visits_patient_idx on public.visits(patient_id, started_at desc);
create index visits_appointment_idx on public.visits(appointment_id);
create index visits_started_idx on public.visits(started_at desc);
create or replace function public.assign_visit_number()
returns trigger language plpgsql set search_path = public as $$
declare n text := lpad(nextval('public.visit_number_seq')::text, 6, '0');
begin
  if new.visit_number is null or new.visit_number = '' then new.visit_number := 'V-' || to_char(now(),'YYYYMMDD') || '-' || n; end if;
  if new.billing_reference is null or new.billing_reference = '' then new.billing_reference := 'BR-' || to_char(now(),'YYYY') || '-' || n; end if;
  return new;
end $$;
create trigger visits_number before insert on public.visits for each row execute function public.assign_visit_number();
create trigger visits_updated before update on public.visits for each row execute function public.set_updated_at();
create trigger audit_visits after insert or update or delete on public.visits for each row execute function public.audit_row_change();
grant select, insert, update on public.visits to authenticated;
grant usage on sequence public.visit_number_seq to authenticated;
grant all on public.visits to service_role;
alter table public.visits enable row level security;
create policy "Staff view visits" on public.visits for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "Clinical staff open visits" on public.visits for insert to authenticated
  with check ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])));
create policy "Clinical staff update visits" on public.visits for update to authenticated
  using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])))
  with check ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])));

-- ===== Queue =====
create type public.queue_status as enum ('waiting','in_triage','awaiting_consultation','in_consultation','completed','cancelled');
create table public.queue_entries (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  visit_id uuid references public.visits(id) on delete set null,
  appointment_id uuid references public.appointments(id) on delete set null,
  queue_date date not null default ((now() at time zone 'Africa/Douala')::date),
  department text not null default 'general',
  queue_number int not null default 0,
  priority text not null default 'normal' check (priority in ('normal','urgent','emergency')),
  status public.queue_status not null default 'waiting',
  assigned_to uuid references public.profiles(id) on delete set null,
  checked_in_at timestamptz not null default now(),
  called_at timestamptz,
  completed_at timestamptz,
  notified_at timestamptz,
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  unique (queue_date, department, queue_number)
);
create index queue_entries_day_idx on public.queue_entries(queue_date, department, status);
create index queue_entries_patient_idx on public.queue_entries(patient_id);
create index queue_entries_visit_idx on public.queue_entries(visit_id);
create index queue_entries_appt_idx on public.queue_entries(appointment_id);
create index queue_entries_assigned_idx on public.queue_entries(assigned_to);

create or replace function public.assign_queue_number()
returns trigger language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('queue:' || new.queue_date::text || ':' || new.department));
  select coalesce(max(queue_number),0) + 1 into new.queue_number
    from public.queue_entries where queue_date = new.queue_date and department = new.department;
  return new;
end $$;
create trigger queue_number before insert on public.queue_entries for each row execute function public.assign_queue_number();

create or replace function public.queue_status_timestamps()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    if new.status in ('in_triage','in_consultation') and new.called_at is null then new.called_at := now(); end if;
    if new.status in ('completed','cancelled') then new.completed_at := now(); end if;
  end if;
  return new;
end $$;
create trigger queue_status_ts before update on public.queue_entries for each row execute function public.queue_status_timestamps();
create trigger audit_queue after insert or update or delete on public.queue_entries for each row execute function public.audit_row_change();

grant select, insert, update on public.queue_entries to authenticated;
grant all on public.queue_entries to service_role;
alter table public.queue_entries enable row level security;
create policy "Staff view queue" on public.queue_entries for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "Clinical staff check in" on public.queue_entries for insert to authenticated
  with check ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])));
create policy "Clinical staff update queue" on public.queue_entries for update to authenticated
  using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])))
  with check ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','administrator']::public.app_role[])));

alter publication supabase_realtime add table public.queue_entries;

-- ===== Notifications (SMS outbox / in-app) =====
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  channel text not null default 'sms' check (channel in ('sms','in_app','email')),
  patient_id uuid references public.patients(id) on delete cascade,
  recipient_user_id uuid references public.profiles(id) on delete cascade,
  phone text,
  message text not null,
  status text not null default 'pending' check (status in ('pending','sent','failed','cancelled')),
  provider text,
  provider_reference text,
  related_table text,
  related_id uuid,
  error text,
  read_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index notifications_patient_idx on public.notifications(patient_id);
create index notifications_recipient_idx on public.notifications(recipient_user_id, created_at desc);
create index notifications_status_idx on public.notifications(status, created_at);
create unique index notifications_queue_once on public.notifications(related_table, related_id, channel) where related_table = 'queue_entries';
grant select, insert, update on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "Staff view notifications" on public.notifications for select to authenticated
  using (recipient_user_id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Staff create notifications" on public.notifications for insert to authenticated with check ((select public.is_staff((select auth.uid()))));
create policy "Staff update notifications" on public.notifications for update to authenticated
  using (recipient_user_id = (select auth.uid()) or (select public.has_any_role((select auth.uid()), array['super_admin','nurse','doctor','administrator']::public.app_role[])))
  with check (recipient_user_id = (select auth.uid()) or (select public.has_any_role((select auth.uid()), array['super_admin','nurse','doctor','administrator']::public.app_role[])));

-- Turn-approaching notification: when a patient is called, queue SMS for the next 2 waiting patients
create or replace function public.notify_upcoming_patients()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('in_triage','in_consultation','completed') then
    insert into public.notifications (channel, patient_id, phone, message, related_table, related_id)
    select 'sms', q.patient_id, p.phone,
      'ClinicCare: Bonjour/Hello ' || p.first_name || ', your turn (No. ' || q.queue_number || ') is approaching. Please stay near reception. Santé Plus Polyclinic.',
      'queue_entries', q.id
    from public.queue_entries q join public.patients p on p.id = q.patient_id
    where q.queue_date = new.queue_date and q.department = new.department and q.status = 'waiting'
      and q.notified_at is null and coalesce(p.phone,'') <> ''
    order by case q.priority when 'emergency' then 0 when 'urgent' then 1 else 2 end, q.queue_number
    limit 2
    on conflict do nothing;
    update public.queue_entries q set notified_at = now()
    where q.id in (select related_id from public.notifications n where n.related_table='queue_entries' and n.created_at > now() - interval '5 seconds')
      and q.notified_at is null;
  end if;
  return new;
end $$;
create trigger queue_notify after update on public.queue_entries for each row execute function public.notify_upcoming_patients();

-- ===== Offline sync operations =====
create table public.offline_sync_operations (
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null unique,
  user_id uuid not null default auth.uid(),
  device_id text,
  table_name text not null,
  operation text not null check (operation in ('insert','update','delete')),
  record_id uuid,
  payload jsonb not null default '{}'::jsonb,
  base_version timestamptz,
  status text not null default 'pending' check (status in ('pending','applied','conflict','rejected')),
  conflict_details jsonb,
  created_at timestamptz not null default now(),
  synced_at timestamptz
);
create index offline_sync_user_idx on public.offline_sync_operations(user_id, created_at desc);
grant select, insert, update on public.offline_sync_operations to authenticated;
grant all on public.offline_sync_operations to service_role;
alter table public.offline_sync_operations enable row level security;
create policy "Users read own or admin sync ops" on public.offline_sync_operations for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()),'super_admin')));
create policy "Staff queue own sync ops" on public.offline_sync_operations for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_staff((select auth.uid()))));
create policy "Users update own sync ops" on public.offline_sync_operations for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
