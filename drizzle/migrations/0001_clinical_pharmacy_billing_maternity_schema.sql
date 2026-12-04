
-- helper arrays
create or replace function public.clinical_roles() returns public.app_role[] language sql immutable as $$ select array['super_admin','medical_director','doctor','nurse']::public.app_role[] $$;

-- ===== EMR =====
create table public.consultations (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  doctor_id uuid references public.profiles(id) on delete set null default auth.uid(),
  chief_complaint text,
  symptoms text,
  history_of_present_illness text,
  medical_history text,
  examination_findings text,
  doctor_notes text,
  status text not null default 'in_progress' check (status in ('in_progress','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index consultations_visit_idx on public.consultations(visit_id);
create index consultations_patient_idx on public.consultations(patient_id, created_at desc);
create index consultations_doctor_idx on public.consultations(doctor_id);

create table public.vital_signs (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid references public.visits(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  recorded_by uuid references public.profiles(id) on delete set null default auth.uid(),
  temperature_c numeric(4,1) check (temperature_c between 25 and 45),
  systolic_bp int check (systolic_bp between 40 and 300),
  diastolic_bp int check (diastolic_bp between 20 and 200),
  pulse_rate int check (pulse_rate between 20 and 250),
  respiratory_rate int check (respiratory_rate between 4 and 80),
  oxygen_saturation int check (oxygen_saturation between 40 and 100),
  weight_kg numeric(5,2) check (weight_kg between 0.3 and 400),
  height_cm numeric(5,1) check (height_cm between 20 and 260),
  notes text,
  recorded_at timestamptz not null default now()
);
create index vital_signs_patient_idx on public.vital_signs(patient_id, recorded_at desc);
create index vital_signs_visit_idx on public.vital_signs(visit_id);
create index vital_signs_recorder_idx on public.vital_signs(recorded_by);

create table public.diagnoses (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references public.consultations(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  icd10_code text not null check (icd10_code ~ '^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$'),
  description text not null,
  diagnosis_type text not null default 'primary' check (diagnosis_type in ('primary','secondary','provisional','differential')),
  diagnosed_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index diagnoses_consultation_idx on public.diagnoses(consultation_id);
create index diagnoses_patient_idx on public.diagnoses(patient_id);
create index diagnoses_code_idx on public.diagnoses(icd10_code);
create index diagnoses_by_idx on public.diagnoses(diagnosed_by);

-- ===== Pharmacy master data =====
create table public.medicine_units (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  created_at timestamptz not null default now()
);
insert into public.medicine_units (code, name) values
 ('tablet','Tablet'),('capsule','Capsule'),('bottle','Bottle'),('box','Box'),('strip','Strip'),('vial','Vial'),('ampoule','Ampoule'),('sachet','Sachet'),('tube','Tube'),('ml','Millilitre');

create table public.medicines (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  generic_name text,
  form text,
  strength text,
  base_unit_id uuid not null references public.medicine_units(id),
  reorder_level numeric(12,2) not null default 0 check (reorder_level >= 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  requires_prescription boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (name, strength)
);
create index medicines_base_unit_idx on public.medicines(base_unit_id);

create table public.medicine_unit_conversions (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  unit_id uuid not null references public.medicine_units(id),
  factor_to_base numeric(12,4) not null check (factor_to_base > 0),
  unique (medicine_id, unit_id)
);
create index muc_unit_idx on public.medicine_unit_conversions(unit_id);

create table public.inventory_batches (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  batch_number text not null,
  expiry_date date not null,
  quantity_on_hand numeric(14,2) not null default 0 check (quantity_on_hand >= 0),
  cost_price numeric(12,2) check (cost_price >= 0),
  supplier text,
  received_at timestamptz not null default now(),
  received_by uuid references public.profiles(id) on delete set null default auth.uid(),
  unique (medicine_id, batch_number)
);
create index inventory_batches_medicine_idx on public.inventory_batches(medicine_id, expiry_date);
create index inventory_batches_expiry_idx on public.inventory_batches(expiry_date);
create index inventory_batches_received_by_idx on public.inventory_batches(received_by);

-- ===== Prescriptions =====
create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references public.consultations(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  prescribed_by uuid references public.profiles(id) on delete set null default auth.uid(),
  status text not null default 'active' check (status in ('active','partially_dispensed','dispensed','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index prescriptions_consultation_idx on public.prescriptions(consultation_id);
create index prescriptions_patient_idx on public.prescriptions(patient_id, created_at desc);
create index prescriptions_by_idx on public.prescriptions(prescribed_by);

create table public.prescription_items (
  id uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references public.prescriptions(id) on delete cascade,
  medicine_id uuid not null references public.medicines(id),
  unit_id uuid not null references public.medicine_units(id),
  dosage text not null,
  frequency text not null,
  duration_days int check (duration_days > 0),
  quantity numeric(12,2) not null check (quantity > 0),
  quantity_dispensed numeric(12,2) not null default 0 check (quantity_dispensed >= 0),
  instructions text,
  check (quantity_dispensed <= quantity)
);
create index prescription_items_rx_idx on public.prescription_items(prescription_id);
create index prescription_items_med_idx on public.prescription_items(medicine_id);
create index prescription_items_unit_idx on public.prescription_items(unit_id);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines(id),
  batch_id uuid references public.inventory_batches(id),
  movement_type text not null check (movement_type in ('purchase','dispense','adjustment','return','expired','transfer')),
  quantity_base numeric(14,2) not null check (quantity_base <> 0),
  unit_id uuid references public.medicine_units(id),
  quantity_in_unit numeric(14,2),
  prescription_item_id uuid references public.prescription_items(id),
  reference text,
  notes text,
  performed_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index stock_movements_medicine_idx on public.stock_movements(medicine_id, created_at desc);
create index stock_movements_batch_idx on public.stock_movements(batch_id);
create index stock_movements_unit_idx on public.stock_movements(unit_id);
create index stock_movements_rx_item_idx on public.stock_movements(prescription_item_id);
create index stock_movements_by_idx on public.stock_movements(performed_by);

-- ===== Laboratory =====
create table public.laboratory_requests (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  visit_id uuid references public.visits(id) on delete set null,
  consultation_id uuid references public.consultations(id) on delete set null,
  requested_by uuid not null references public.profiles(id) default auth.uid(),
  assigned_to uuid references public.profiles(id) on delete set null,
  test_code text,
  test_name text not null,
  priority text not null default 'routine' check (priority in ('routine','urgent','stat')),
  clinical_notes text,
  status text not null default 'requested' check (status in ('requested','sample_collected','in_progress','completed','approved','cancelled')),
  requested_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lab_requests_patient_idx on public.laboratory_requests(patient_id, requested_at desc);
create index lab_requests_status_idx on public.laboratory_requests(status, requested_at);
create index lab_requests_visit_idx on public.laboratory_requests(visit_id);
create index lab_requests_consult_idx on public.laboratory_requests(consultation_id);
create index lab_requests_req_by_idx on public.laboratory_requests(requested_by);
create index lab_requests_assigned_idx on public.laboratory_requests(assigned_to);

create table public.laboratory_results (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.laboratory_requests(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  parameter text not null,
  result_value text not null,
  unit text,
  reference_range text,
  is_abnormal boolean not null default false,
  comments text,
  status text not null default 'draft' check (status in ('draft','submitted','approved','rejected')),
  recorded_by uuid references public.profiles(id) on delete set null default auth.uid(),
  reviewed_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
create index lab_results_request_idx on public.laboratory_results(request_id);
create index lab_results_patient_idx on public.laboratory_results(patient_id);
create index lab_results_recorded_idx on public.laboratory_results(recorded_by);
create index lab_results_reviewed_idx on public.laboratory_results(reviewed_by);

-- Results must belong to the same patient as their request
create or replace function public.check_lab_result_patient()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.laboratory_requests r where r.id = new.request_id and r.patient_id = new.patient_id) then
    raise exception 'Laboratory result patient does not match the request patient';
  end if;
  return new;
end $$;
create trigger lab_result_patient_check before insert or update on public.laboratory_results for each row execute function public.check_lab_result_patient();

-- ===== Billing =====
create sequence public.invoice_number_seq;
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  visit_id uuid references public.visits(id) on delete restrict,
  patient_id uuid not null references public.patients(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft','issued','partially_paid','paid','cancelled')),
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0),
  balance numeric(14,2) generated always as (total_amount - amount_paid) stored,
  currency text not null default 'XAF',
  notes text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index invoices_one_active_per_visit on public.invoices(visit_id) where status <> 'cancelled' and visit_id is not null;
create index invoices_patient_idx on public.invoices(patient_id, created_at desc);
create index invoices_status_idx on public.invoices(status, created_at desc);
create index invoices_created_by_idx on public.invoices(created_by);
create or replace function public.assign_invoice_number()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.invoice_number is null or new.invoice_number = '' then
    new.invoice_number := 'INV-' || to_char(now(),'YYYY') || '-' || lpad(nextval('public.invoice_number_seq')::text, 6, '0');
  end if;
  return new;
end $$;
create trigger invoices_number before insert on public.invoices for each row execute function public.assign_invoice_number();

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  item_type text not null check (item_type in ('consultation','laboratory','pharmacy','procedure','bed','other')),
  description text not null,
  reference_id uuid,
  quantity numeric(12,2) not null default 1 check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(14,2) generated always as (quantity * unit_price) stored,
  created_at timestamptz not null default now()
);
create index invoice_items_invoice_idx on public.invoice_items(invoice_id);
create unique index invoice_items_one_consultation on public.invoice_items(invoice_id) where item_type = 'consultation';
create unique index invoice_items_unique_reference on public.invoice_items(invoice_id, item_type, reference_id) where reference_id is not null;

create or replace function public.recalc_invoice_total()
returns trigger language plpgsql security definer set search_path = public as $$
declare inv uuid := coalesce(new.invoice_id, old.invoice_id);
begin
  update public.invoices set total_amount = coalesce((select sum(line_total) from public.invoice_items where invoice_id = inv),0), updated_at = now() where id = inv;
  return null;
end $$;
create trigger invoice_items_total after insert or update or delete on public.invoice_items for each row execute function public.recalc_invoice_total();

create type public.payment_method as enum ('cash','mtn_momo','orange_money','insurance');
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  method public.payment_method not null,
  payment_reference text not null unique,
  idempotency_key uuid not null unique,
  provider_reference text,
  status text not null default 'completed' check (status in ('pending','completed','failed','refunded')),
  payer_phone text,
  received_by uuid references public.profiles(id) on delete set null default auth.uid(),
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index payments_invoice_idx on public.payments(invoice_id);
create index payments_paid_idx on public.payments(paid_at desc);
create index payments_received_by_idx on public.payments(received_by);

create or replace function public.apply_payment_to_invoice()
returns trigger language plpgsql security definer set search_path = public as $$
declare inv uuid := coalesce(new.invoice_id, old.invoice_id); paid numeric; total numeric;
begin
  select coalesce(sum(amount),0) into paid from public.payments where invoice_id = inv and status = 'completed';
  select total_amount into total from public.invoices where id = inv for update;
  if paid > total then raise exception 'Payment exceeds invoice balance'; end if;
  update public.invoices set amount_paid = paid,
    status = case when paid = 0 then status when paid >= total then 'paid' else 'partially_paid' end,
    updated_at = now() where id = inv;
  return null;
end $$;
create trigger payments_apply after insert or update on public.payments for each row execute function public.apply_payment_to_invoice();

-- ===== Maternity =====
create table public.antenatal_records (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  gravida int check (gravida >= 0),
  para int check (para >= 0),
  last_menstrual_period date,
  expected_delivery_date date,
  risk_flags text[] not null default '{}',
  status text not null default 'active' check (status in ('active','delivered','transferred','closed')),
  notes text,
  registered_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index antenatal_one_active on public.antenatal_records(patient_id) where status = 'active';
create index antenatal_records_patient_idx on public.antenatal_records(patient_id);
create index antenatal_records_by_idx on public.antenatal_records(registered_by);

create table public.antenatal_visits (
  id uuid primary key default gen_random_uuid(),
  antenatal_record_id uuid not null references public.antenatal_records(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  visit_id uuid references public.visits(id) on delete set null,
  visit_date date not null default current_date,
  gestational_age_weeks int check (gestational_age_weeks between 0 and 45),
  weight_kg numeric(5,2),
  systolic_bp int,
  diastolic_bp int,
  fundal_height_cm numeric(4,1),
  fetal_heart_rate int,
  observations text,
  risk_flags text[] not null default '{}',
  next_visit_date date,
  recorded_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index antenatal_visits_record_idx on public.antenatal_visits(antenatal_record_id, visit_date desc);
create index antenatal_visits_patient_idx on public.antenatal_visits(patient_id);
create index antenatal_visits_next_idx on public.antenatal_visits(next_visit_date);
create index antenatal_visits_visit_idx on public.antenatal_visits(visit_id);
create index antenatal_visits_by_idx on public.antenatal_visits(recorded_by);

-- ===== Grants, RLS, policies =====
grant select, insert, update on public.consultations, public.vital_signs, public.diagnoses, public.prescriptions, public.prescription_items,
  public.laboratory_requests, public.laboratory_results, public.medicines, public.medicine_unit_conversions, public.inventory_batches,
  public.stock_movements, public.invoices, public.invoice_items, public.payments, public.antenatal_records, public.antenatal_visits to authenticated;
grant delete on public.diagnoses, public.prescription_items, public.invoice_items, public.medicine_unit_conversions to authenticated;
grant select, insert, update on public.medicine_units to authenticated;
grant usage on sequence public.invoice_number_seq to authenticated;
grant all on public.consultations, public.vital_signs, public.diagnoses, public.prescriptions, public.prescription_items,
  public.laboratory_requests, public.laboratory_results, public.medicines, public.medicine_units, public.medicine_unit_conversions, public.inventory_batches,
  public.stock_movements, public.invoices, public.invoice_items, public.payments, public.antenatal_records, public.antenatal_visits to service_role;

alter table public.consultations enable row level security;
alter table public.vital_signs enable row level security;
alter table public.diagnoses enable row level security;
alter table public.prescriptions enable row level security;
alter table public.prescription_items enable row level security;
alter table public.laboratory_requests enable row level security;
alter table public.laboratory_results enable row level security;
alter table public.medicine_units enable row level security;
alter table public.medicines enable row level security;
alter table public.medicine_unit_conversions enable row level security;
alter table public.inventory_batches enable row level security;
alter table public.stock_movements enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.antenatal_records enable row level security;
alter table public.antenatal_visits enable row level security;

-- Medical records: clinical staff read; doctors write
create policy "Clinical staff read consultations" on public.consultations for select to authenticated using ((select public.has_any_role((select auth.uid()), public.clinical_roles())));
create policy "Doctors create consultations" on public.consultations for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor']::public.app_role[])));
create policy "Doctors update consultations" on public.consultations for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','doctor']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor']::public.app_role[])));

create policy "Clinical staff read vitals" on public.vital_signs for select to authenticated using ((select public.has_any_role((select auth.uid()), public.clinical_roles())));
create policy "Nurses and doctors record vitals" on public.vital_signs for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','nurse']::public.app_role[])));
create policy "Nurses and doctors update vitals" on public.vital_signs for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','nurse']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','nurse']::public.app_role[])));

create policy "Clinical staff read diagnoses" on public.diagnoses for select to authenticated using ((select public.has_any_role((select auth.uid()), public.clinical_roles())));
create policy "Doctors add diagnoses" on public.diagnoses for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor']::public.app_role[])));
create policy "Doctors edit diagnoses" on public.diagnoses for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','doctor']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor']::public.app_role[])));
create policy "Doctors remove diagnoses" on public.diagnoses for delete to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','doctor']::public.app_role[])));

create policy "Clinical and pharmacy read prescriptions" on public.prescriptions for select to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','pharmacist']::public.app_role[])));
create policy "Doctors create prescriptions" on public.prescriptions for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor']::public.app_role[])));
create policy "Doctors and pharmacists update prescriptions" on public.prescriptions for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','pharmacist']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','pharmacist']::public.app_role[])));

create policy "Clinical and pharmacy read prescription items" on public.prescription_items for select to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','pharmacist']::public.app_role[])));
create policy "Doctors add prescription items" on public.prescription_items for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor']::public.app_role[])));
create policy "Doctors and pharmacists update prescription items" on public.prescription_items for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','pharmacist']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','pharmacist']::public.app_role[])));
create policy "Doctors remove prescription items" on public.prescription_items for delete to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','doctor']::public.app_role[])));

-- Laboratory
create policy "Clinical and lab read lab requests" on public.laboratory_requests for select to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','doctor','nurse','lab_technician']::public.app_role[])));
create policy "Doctors request lab tests" on public.laboratory_requests for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor']::public.app_role[])));
create policy "Doctors and lab update requests" on public.laboratory_requests for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','lab_technician']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','lab_technician']::public.app_role[])));

create policy "Lab sees all results, clinicians see approved" on public.laboratory_results for select to authenticated using (
  (select public.has_any_role((select auth.uid()), array['super_admin','lab_technician']::public.app_role[]))
  or (status = 'approved' and (select public.has_any_role((select auth.uid()), array['medical_director','doctor','nurse']::public.app_role[]))));
create policy "Lab records results" on public.laboratory_results for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','lab_technician']::public.app_role[])));
create policy "Lab updates results" on public.laboratory_results for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','lab_technician']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','lab_technician']::public.app_role[])));

-- Pharmacy
create policy "Staff read units" on public.medicine_units for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "Pharmacists add units" on public.medicine_units for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[])));
create policy "Pharmacists edit units" on public.medicine_units for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[])));

create policy "Staff read medicines" on public.medicines for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "Pharmacists add medicines" on public.medicines for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[])));
create policy "Pharmacists edit medicines" on public.medicines for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[])));

create policy "Staff read unit conversions" on public.medicine_unit_conversions for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "Pharmacists add unit conversions" on public.medicine_unit_conversions for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[])));
create policy "Pharmacists edit unit conversions" on public.medicine_unit_conversions for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[])));
create policy "Pharmacists remove unit conversions" on public.medicine_unit_conversions for delete to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[])));

create policy "Pharmacy and management read batches" on public.inventory_batches for select to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','pharmacist','doctor']::public.app_role[])));
create policy "Pharmacists receive batches" on public.inventory_batches for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[])));
create policy "Pharmacists update batches" on public.inventory_batches for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[])));

create policy "Pharmacy and management read stock movements" on public.stock_movements for select to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','pharmacist']::public.app_role[])));
create policy "Pharmacists record stock movements" on public.stock_movements for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','pharmacist']::public.app_role[])));

-- Billing
create policy "Finance and management read invoices" on public.invoices for select to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','administrator','cashier']::public.app_role[])));
create policy "Finance creates invoices" on public.invoices for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','administrator','cashier']::public.app_role[])));
create policy "Finance updates invoices" on public.invoices for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','administrator','cashier']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','administrator','cashier']::public.app_role[])));

create policy "Finance and management read invoice items" on public.invoice_items for select to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','administrator','cashier']::public.app_role[])));
create policy "Finance adds invoice items" on public.invoice_items for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','administrator','cashier']::public.app_role[])));
create policy "Finance edits invoice items" on public.invoice_items for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','administrator','cashier']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','administrator','cashier']::public.app_role[])));
create policy "Finance removes invoice items" on public.invoice_items for delete to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','administrator','cashier']::public.app_role[])));

create policy "Finance and management read payments" on public.payments for select to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','medical_director','administrator','cashier']::public.app_role[])));
create policy "Cashiers record payments" on public.payments for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','administrator','cashier']::public.app_role[])));
create policy "Admins update payments" on public.payments for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','administrator']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','administrator']::public.app_role[])));

-- Maternity
create policy "Clinical staff read antenatal records" on public.antenatal_records for select to authenticated using ((select public.has_any_role((select auth.uid()), public.clinical_roles())));
create policy "Nurses and doctors register antenatal" on public.antenatal_records for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','nurse']::public.app_role[])));
create policy "Nurses and doctors update antenatal" on public.antenatal_records for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','nurse']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','nurse']::public.app_role[])));

create policy "Clinical staff read antenatal visits" on public.antenatal_visits for select to authenticated using ((select public.has_any_role((select auth.uid()), public.clinical_roles())));
create policy "Nurses and doctors record antenatal visits" on public.antenatal_visits for insert to authenticated with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','nurse']::public.app_role[])));
create policy "Nurses and doctors update antenatal visits" on public.antenatal_visits for update to authenticated using ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','nurse']::public.app_role[]))) with check ((select public.has_any_role((select auth.uid()), array['super_admin','doctor','nurse']::public.app_role[])));

-- updated_at + audit triggers
create trigger consultations_updated before update on public.consultations for each row execute function public.set_updated_at();
create trigger prescriptions_updated before update on public.prescriptions for each row execute function public.set_updated_at();
create trigger lab_requests_updated before update on public.laboratory_requests for each row execute function public.set_updated_at();
create trigger medicines_updated before update on public.medicines for each row execute function public.set_updated_at();
create trigger invoices_updated before update on public.invoices for each row execute function public.set_updated_at();
create trigger antenatal_records_updated before update on public.antenatal_records for each row execute function public.set_updated_at();

create trigger audit_consultations after insert or update or delete on public.consultations for each row execute function public.audit_row_change();
create trigger audit_vital_signs after insert or update or delete on public.vital_signs for each row execute function public.audit_row_change();
create trigger audit_diagnoses after insert or update or delete on public.diagnoses for each row execute function public.audit_row_change();
create trigger audit_prescriptions after insert or update or delete on public.prescriptions for each row execute function public.audit_row_change();
create trigger audit_prescription_items after insert or update or delete on public.prescription_items for each row execute function public.audit_row_change();
create trigger audit_lab_requests after insert or update or delete on public.laboratory_requests for each row execute function public.audit_row_change();
create trigger audit_lab_results after insert or update or delete on public.laboratory_results for each row execute function public.audit_row_change();
create trigger audit_inventory_batches after insert or update or delete on public.inventory_batches for each row execute function public.audit_row_change();
create trigger audit_stock_movements after insert or update or delete on public.stock_movements for each row execute function public.audit_row_change();
create trigger audit_invoices after insert or update or delete on public.invoices for each row execute function public.audit_row_change();
create trigger audit_invoice_items after insert or update or delete on public.invoice_items for each row execute function public.audit_row_change();
create trigger audit_payments after insert or update or delete on public.payments for each row execute function public.audit_row_change();
create trigger audit_antenatal_records after insert or update or delete on public.antenatal_records for each row execute function public.audit_row_change();
create trigger audit_antenatal_visits after insert or update or delete on public.antenatal_visits for each row execute function public.audit_row_change();
