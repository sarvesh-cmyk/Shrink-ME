-- Shrink Me — core schema
-- Privacy model:
--   * Patients are anonymous by default (display name only).
--   * Professionals see a patient's mood / journal / screenings ONLY with an
--     active, revocable consent for that professional AND a booking between them.
--   * Admins verify professionals and review crisis flags; they never see
--     journal text or session notes.
--   * Fees, commission and slot locking are computed on the server (RPCs),
--     never trusted from the browser.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- enums
create type user_role as enum ('patient', 'professional', 'admin');
create type pro_kind as enum ('psychologist', 'psychiatrist', 'counsellor',
                              'relationship_counsellor', 'career_counsellor');
create type verification_status as enum ('pending', 'approved', 'rejected');
create type booking_status as enum ('pending_payment', 'confirmed', 'completed',
                                    'cancelled', 'no_show');
create type consent_scope as enum ('mood', 'journal', 'screenings');
create type screening_tool as enum ('phq9', 'gad7');
create type crisis_status as enum ('open', 'in_progress', 'closed');
create type sponsorship_status as enum ('pending_verification', 'listed',
                                        'funded', 'used', 'rejected');

-- ---------------------------------------------------------------- settings
create table platform_settings (
  id              boolean primary key default true check (id),
  commission_pct  numeric(5,2) not null default 20 check (commission_pct between 0 and 50),
  donation_fee_pct numeric(5,2) not null default 7.5 check (donation_fee_pct between 0 and 20),
  payments_mode   text not null default 'demo' check (payments_mode in ('demo', 'razorpay')),
  hold_minutes    int  not null default 15
);
insert into platform_settings default values;

-- ---------------------------------------------------------------- profiles
create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  role          user_role not null default 'patient',
  display_name  text not null check (char_length(display_name) between 2 and 40),
  languages     text[] not null default '{}',
  created_at    timestamptz not null default now()
);

-- Helper role checks (security definer avoids RLS recursion on profiles)
create or replace function public.my_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from profiles where id = auth.uid()), false)
$$;

-- New auth user -> profile. Role can only be patient or professional from signup.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r user_role := case when new.raw_user_meta_data->>'role' = 'professional'
                      then 'professional'::user_role else 'patient'::user_role end;
  dn text := coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
                      'Friend-' || substr(md5(new.id::text), 1, 5));
begin
  insert into profiles (id, role, display_name) values (new.id, r, left(dn, 40));
  if r = 'professional' then
    insert into professionals (id, full_name)
    values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), dn), 80));
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- professionals
create table professionals (
  id               uuid primary key references profiles(id) on delete cascade,
  full_name        text not null,
  kind             pro_kind not null default 'counsellor',
  gender           text check (gender in ('female', 'male', 'non_binary', 'prefer_not')),
  bio              text not null default '' check (char_length(bio) <= 1500),
  languages        text[] not null default '{English}',
  specializations  text[] not null default '{}',
  years_experience int check (years_experience between 0 and 60),
  fee_inr          int not null default 800 check (fee_inr between 0 and 20000),
  verification     verification_status not null default 'pending',
  verified_at      timestamptz,
  verified_by      uuid references profiles(id),
  rejection_reason text,
  created_at       timestamptz not null default now()
);

-- Licence details kept apart from the public profile
create table professional_credentials (
  professional_id   uuid primary key references professionals(id) on delete cascade,
  registration_body text not null check (registration_body in ('RCI', 'NMC', 'State Medical Council', 'Other')),
  registration_no   text not null check (char_length(registration_no) between 3 and 40),
  qualification     text not null,
  licence_doc_path  text,           -- path in private storage bucket 'licences'
  submitted_at      timestamptz not null default now()
);

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- availability & bookings
create table availability_slots (
  id              uuid primary key default gen_random_uuid(),
  professional_id uuid not null references professionals(id) on delete cascade,
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  is_booked       boolean not null default false,
  check (ends_at > starts_at and ends_at - starts_at <= interval '3 hours'),
  unique (professional_id, starts_at)
);
create index on availability_slots (professional_id, starts_at);

create table packages (
  id              uuid primary key default gen_random_uuid(),
  slug            text unique not null,
  title           text not null,
  summary         text not null,
  session_count   int not null check (session_count between 1 and 30),
  weeks           int not null check (weeks between 1 and 52),
  discount_pct    numeric(5,2) not null default 10 check (discount_pct between 0 and 60),
  pro_kinds       pro_kind[] not null default '{}',
  exercises       jsonb not null default '[]',   -- self-guided steps between sessions
  active          boolean not null default true,
  created_at      timestamptz not null default now()
);

create table package_enrolments (
  id              uuid primary key default gen_random_uuid(),
  package_id      uuid not null references packages(id),
  patient_id      uuid not null references profiles(id) on delete cascade,
  professional_id uuid not null references professionals(id),
  sessions_used   int not null default 0,
  status          text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  created_at      timestamptz not null default now()
);

create table sponsorship_requests (
  id              uuid primary key default gen_random_uuid(),
  patient_id      uuid not null references profiles(id) on delete cascade,
  need_category   text not null check (need_category in
                  ('student_stress', 'relationship', 'gender_affirming', 'postpartum',
                   'grief', 'workplace', 'general')),
  amount_inr      int not null default 1000 check (amount_inr between 300 and 3000),
  verifier_id     uuid not null references professionals(id),  -- pro chosen by patient to confirm need
  note_to_verifier text check (char_length(note_to_verifier) <= 600),
  status          sponsorship_status not null default 'pending_verification',
  verified_by     uuid references professionals(id),
  verified_at     timestamptz,
  funded_at       timestamptz,
  created_at      timestamptz not null default now()
);

create table bookings (
  id                 uuid primary key default gen_random_uuid(),
  patient_id         uuid not null references profiles(id) on delete cascade,
  professional_id    uuid not null references professionals(id),
  slot_id            uuid not null references availability_slots(id),
  starts_at          timestamptz not null,
  ends_at            timestamptz not null,
  status             booking_status not null default 'pending_payment',
  fee_inr            int not null,
  commission_inr     int not null,
  payout_inr         int not null,
  sponsorship_id     uuid references sponsorship_requests(id) on delete set null,
  enrolment_id       uuid references package_enrolments(id) on delete set null,
  room_name          text not null default ('shrinkme-' || encode(gen_random_bytes(12), 'hex')),
  razorpay_order_id  text unique,
  razorpay_payment_id text,
  hold_expires_at    timestamptz,
  patient_rating     int check (patient_rating between 1 and 5),
  patient_feedback   text check (char_length(patient_feedback) <= 1000),
  created_at         timestamptz not null default now()
);
create unique index bookings_one_live_per_slot on bookings (slot_id)
  where status <> 'cancelled';
create index on bookings (patient_id, starts_at);
create index on bookings (professional_id, starts_at);

create table session_notes (
  booking_id      uuid primary key references bookings(id) on delete cascade,
  professional_id uuid not null references professionals(id),
  body            text not null default '',
  updated_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------- self-care & screening
create table mood_entries (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references profiles(id) on delete cascade default auth.uid(),
  mood        int not null check (mood between 1 and 5),
  tags        text[] not null default '{}',
  note        text check (char_length(note) <= 500),
  created_at  timestamptz not null default now()
);
create index on mood_entries (patient_id, created_at desc);

create table journal_entries (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references profiles(id) on delete cascade default auth.uid(),
  body        text not null check (char_length(body) between 1 and 10000),
  created_at  timestamptz not null default now()
);
create index on journal_entries (patient_id, created_at desc);

create table screenings (
  id            uuid primary key default gen_random_uuid(),
  patient_id    uuid not null references profiles(id) on delete cascade default auth.uid(),
  tool          screening_tool not null,
  answers       int[] not null,
  score         int not null,
  severity      text not null,
  risk_item_positive boolean not null default false,
  created_at    timestamptz not null default now()
);

-- Score is computed in the database so it can't be tampered with
create or replace function public.score_screening() returns trigger
language plpgsql as $$
declare s int; n int := array_length(new.answers, 1);
begin
  if (new.tool = 'phq9' and n <> 9) or (new.tool = 'gad7' and n <> 7) then
    raise exception 'wrong number of answers for %', new.tool;
  end if;
  if exists (select 1 from unnest(new.answers) a where a not between 0 and 3) then
    raise exception 'answers must be 0-3';
  end if;
  select sum(a) into s from unnest(new.answers) a;
  new.score := s;
  if new.tool = 'phq9' then
    new.severity := case when s <= 4 then 'minimal' when s <= 9 then 'mild'
                         when s <= 14 then 'moderate' when s <= 19 then 'moderately severe'
                         else 'severe' end;
    new.risk_item_positive := new.answers[9] > 0;
  else
    new.severity := case when s <= 4 then 'minimal' when s <= 9 then 'mild'
                         when s <= 14 then 'moderate' else 'severe' end;
    new.risk_item_positive := false;
  end if;
  return new;
end $$;
create trigger trg_score before insert on screenings
  for each row execute function public.score_screening();

-- ---------------------------------------------------------------- consent
create table consents (
  id              uuid primary key default gen_random_uuid(),
  patient_id      uuid not null references profiles(id) on delete cascade default auth.uid(),
  professional_id uuid not null references professionals(id) on delete cascade,
  scope           consent_scope not null,
  granted_at      timestamptz not null default now(),
  revoked_at      timestamptz
);
create unique index consents_one_active on consents (patient_id, professional_id, scope)
  where revoked_at is null;

create or replace function public.pro_can_see(p_patient uuid, p_scope consent_scope)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from consents c
    where c.patient_id = p_patient and c.professional_id = auth.uid()
      and c.scope = p_scope and c.revoked_at is null)
  and exists (
    select 1 from bookings b
    where b.patient_id = p_patient and b.professional_id = auth.uid()
      and b.status in ('confirmed', 'completed'))
$$;

-- ---------------------------------------------------------------- crisis
create table crisis_flags (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid references profiles(id) on delete set null default auth.uid(),
  source      text not null check (source in ('companion', 'phq9', 'journal', 'button')),
  level       text not null default 'high' check (level in ('medium', 'high')),
  status      crisis_status not null default 'open',
  wants_callback boolean not null default false,
  callback_phone text check (callback_phone ~ '^[0-9+ ]{8,16}$'),
  handled_by  uuid references profiles(id),
  admin_notes text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- donations
create table donations (
  id                  uuid primary key default gen_random_uuid(),
  donor_id            uuid references profiles(id) on delete set null,
  donor_email         text,
  request_id          uuid references sponsorship_requests(id) on delete set null,
  amount_inr          int not null,
  platform_fee_inr    int not null,
  status              text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  razorpay_order_id   text unique,
  razorpay_payment_id text,
  created_at          timestamptz not null default now()
);

-- Public, anonymised view of requests donors can fund (no patient id)
create view public_sponsorship_needs with (security_invoker = false) as
  select id, need_category, amount_inr, created_at
  from sponsorship_requests where status = 'listed';

create view impact_summary with (security_invoker = false) as
  select need_category, count(*) as sessions_funded, sum(amount_inr) as inr_funded
  from sponsorship_requests where status in ('funded', 'used')
  group by need_category;
