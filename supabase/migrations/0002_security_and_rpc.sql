-- Shrink Me — row-level security, column grants and server-side actions

-- ================================================================ RLS on
alter table platform_settings        enable row level security;
alter table profiles                 enable row level security;
alter table professionals            enable row level security;
alter table professional_credentials enable row level security;
alter table availability_slots       enable row level security;
alter table packages                 enable row level security;
alter table package_enrolments       enable row level security;
alter table sponsorship_requests     enable row level security;
alter table bookings                 enable row level security;
alter table session_notes            enable row level security;
alter table mood_entries             enable row level security;
alter table journal_entries          enable row level security;
alter table screenings               enable row level security;
alter table consents                 enable row level security;
alter table crisis_flags             enable row level security;
alter table donations                enable row level security;

-- Lock down writes; re-grant only the columns users may change themselves.
revoke insert, update, delete on all tables in schema public from anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ================================================================ settings
create policy "settings readable" on platform_settings for select using (true);
create policy "admin edits settings" on platform_settings for update using (is_admin());
grant update (commission_pct, donation_fee_pct, payments_mode, hold_minutes)
  on platform_settings to authenticated;

-- ================================================================ profiles
create policy "profile visibility" on profiles for select using (
  id = auth.uid() or is_admin() or role = 'professional'
  or exists (select 1 from bookings b where b.patient_id = profiles.id
             and b.professional_id = auth.uid())
  or exists (select 1 from sponsorship_requests s where s.patient_id = profiles.id
             and s.verifier_id = auth.uid())
);
create policy "edit own profile" on profiles for update using (id = auth.uid());
grant update (display_name, languages) on profiles to authenticated;

-- ================================================================ professionals
create policy "approved pros are public" on professionals for select using (
  verification = 'approved' or id = auth.uid() or is_admin()
  or exists (select 1 from bookings b where b.professional_id = professionals.id
             and b.patient_id = auth.uid())
);
create policy "pro edits own profile" on professionals for update using (id = auth.uid());
grant update (full_name, kind, gender, bio, languages, specializations,
              years_experience, fee_inr) on professionals to authenticated;

create policy "own or admin credentials" on professional_credentials for select
  using (professional_id = auth.uid() or is_admin());
create policy "pro submits credentials" on professional_credentials for insert
  with check (professional_id = auth.uid());
create policy "pro updates credentials" on professional_credentials for update
  using (professional_id = auth.uid());
grant insert, update (professional_id, registration_body, registration_no, qualification, licence_doc_path)
  on professional_credentials to authenticated;
grant insert on professional_credentials to authenticated;

-- Resubmitting credentials after a rejection puts the pro back in the queue
create or replace function public.requeue_on_credentials() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update professionals set verification = 'pending', rejection_reason = null
   where id = new.professional_id and verification = 'rejected';
  return new;
end $$;
create trigger trg_requeue after insert or update on professional_credentials
  for each row execute function public.requeue_on_credentials();

-- ================================================================ slots
create policy "slots of approved pros" on availability_slots for select using (
  professional_id = auth.uid() or is_admin()
  or exists (select 1 from professionals p where p.id = professional_id
             and p.verification = 'approved')
);
create policy "pro adds slots" on availability_slots for insert with check (
  professional_id = auth.uid() and starts_at > now() and not is_booked
);
create policy "pro removes free slots" on availability_slots for delete using (
  professional_id = auth.uid() and not is_booked
);
grant insert (professional_id, starts_at, ends_at), delete on availability_slots to authenticated;

-- ================================================================ packages
create policy "active packages public" on packages for select using (active or is_admin());
create policy "admin manages packages" on packages for all using (is_admin()) with check (is_admin());
grant insert, update, delete on packages to authenticated;

create policy "enrolment visibility" on package_enrolments for select using (
  patient_id = auth.uid() or professional_id = auth.uid() or is_admin()
);

-- ================================================================ bookings
create policy "booking parties" on bookings for select using (
  patient_id = auth.uid() or professional_id = auth.uid() or is_admin()
);
create policy "patient leaves feedback" on bookings for update using (
  patient_id = auth.uid() and status = 'completed'
);
grant update (patient_rating, patient_feedback) on bookings to authenticated;

create policy "pro owns notes" on session_notes for all
  using (professional_id = auth.uid()) with check (
    professional_id = auth.uid()
    and exists (select 1 from bookings b where b.id = booking_id and b.professional_id = auth.uid())
  );
grant insert, update, delete on session_notes to authenticated;

-- ================================================================ self-care
create policy "own moods" on mood_entries for all
  using (patient_id = auth.uid()) with check (patient_id = auth.uid());
create policy "pro sees consented moods" on mood_entries for select
  using (pro_can_see(patient_id, 'mood'));
grant insert (mood, tags, note), delete on mood_entries to authenticated;

create policy "own journal" on journal_entries for all
  using (patient_id = auth.uid()) with check (patient_id = auth.uid());
create policy "pro sees consented journal" on journal_entries for select
  using (pro_can_see(patient_id, 'journal'));
grant insert (body), update (body), delete on journal_entries to authenticated;

create policy "own screenings" on screenings for all
  using (patient_id = auth.uid()) with check (patient_id = auth.uid());
create policy "pro sees consented screenings" on screenings for select
  using (pro_can_see(patient_id, 'screenings'));
grant insert (tool, answers), delete on screenings to authenticated;

-- ================================================================ consent
create policy "patient manages consent" on consents for all
  using (patient_id = auth.uid()) with check (patient_id = auth.uid());
create policy "pro sees own consents" on consents for select
  using (professional_id = auth.uid());
grant insert (professional_id, scope), update (revoked_at) on consents to authenticated;

-- ================================================================ crisis
create policy "raise own flag" on crisis_flags for insert
  with check (patient_id = auth.uid());
create policy "see own or admin" on crisis_flags for select
  using (patient_id = auth.uid() or is_admin());
create policy "admin handles flags" on crisis_flags for update using (is_admin());
grant insert (source, level, wants_callback, callback_phone) on crisis_flags to authenticated;
grant update (status, admin_notes, handled_by) on crisis_flags to authenticated;

-- ================================================================ sponsorship & donations
create policy "sponsorship visibility" on sponsorship_requests for select using (
  patient_id = auth.uid() or verifier_id = auth.uid() or is_admin()
);
create policy "patient applies" on sponsorship_requests for insert with check (
  patient_id = auth.uid() and status = 'pending_verification'
);
grant insert (need_category, amount_inr, verifier_id, note_to_verifier)
  on sponsorship_requests to authenticated;
alter table sponsorship_requests alter column patient_id set default auth.uid();

create policy "donor sees own" on donations for select
  using (donor_id = auth.uid() or is_admin());

grant select on public_sponsorship_needs, impact_summary to anon, authenticated;

-- ================================================================ server-side actions

create or replace function public.release_expired_holds() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with gone as (
    update bookings set status = 'cancelled'
    where status = 'pending_payment' and hold_expires_at < now()
    returning slot_id)
  update availability_slots s set is_booked = false
  from gone where s.id = gone.slot_id;
  get diagnostics n = row_count;
  return n;
end $$;

-- Patient books a slot. Fee/commission come from the database, not the browser.
create or replace function public.book_slot(
  p_slot uuid, p_sponsorship uuid default null, p_enrolment uuid default null)
returns bookings
language plpgsql security definer set search_path = public as $$
declare
  s   availability_slots;
  pro professionals;
  st  platform_settings;
  sp  sponsorship_requests;
  en  package_enrolments;
  pk  packages;
  fee int; comm int; b bookings;
begin
  if my_role() is distinct from 'patient' then
    raise exception 'Only patient accounts can book sessions';
  end if;
  perform release_expired_holds();

  select * into s from availability_slots where id = p_slot for update;
  if not found or s.is_booked then raise exception 'This slot is no longer available'; end if;
  if s.starts_at < now() + interval '30 minutes' then
    raise exception 'Please pick a slot at least 30 minutes from now';
  end if;
  select * into pro from professionals where id = s.professional_id;
  if pro.verification <> 'approved' then raise exception 'Professional is not verified'; end if;
  select * into st from platform_settings;

  fee := pro.fee_inr;
  if p_enrolment is not null then
    select * into en from package_enrolments
      where id = p_enrolment and patient_id = auth.uid() and status = 'active' for update;
    if not found then raise exception 'Package not found'; end if;
    if en.professional_id <> pro.id then raise exception 'This package is with a different professional'; end if;
    select * into pk from packages where id = en.package_id;
    if en.sessions_used >= pk.session_count then raise exception 'All package sessions are used'; end if;
    fee := round(fee * (1 - pk.discount_pct / 100.0));
  end if;
  comm := round(fee * st.commission_pct / 100.0);

  if p_sponsorship is not null then
    select * into sp from sponsorship_requests
      where id = p_sponsorship and patient_id = auth.uid() and status = 'funded' for update;
    if not found then raise exception 'Sponsorship is not available'; end if;
    if sp.amount_inr < fee then
      raise exception 'Your sponsored session covers up to Rs %. Please choose a professional within that fee.', sp.amount_inr;
    end if;
  end if;

  insert into bookings (patient_id, professional_id, slot_id, starts_at, ends_at,
                        status, fee_inr, commission_inr, payout_inr,
                        sponsorship_id, enrolment_id, hold_expires_at)
  values (auth.uid(), pro.id, s.id, s.starts_at, s.ends_at,
          case when p_sponsorship is not null or fee = 0 then 'confirmed'::booking_status
               else 'pending_payment' end,
          fee, comm, fee - comm, p_sponsorship, p_enrolment,
          now() + make_interval(mins => st.hold_minutes))
  returning * into b;

  update availability_slots set is_booked = true where id = s.id;
  if p_sponsorship is not null then
    update sponsorship_requests set status = 'used' where id = p_sponsorship;
  end if;
  if b.status = 'confirmed' and p_enrolment is not null then
    update package_enrolments set sessions_used = sessions_used + 1 where id = p_enrolment;
  end if;
  return b;
end $$;

-- Called by the payments edge function (service role) or, in demo mode, by the patient.
create or replace function public.mark_booking_paid(p_booking uuid, p_order text, p_payment text)
returns bookings language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if not found then raise exception 'Booking not found'; end if;
  -- Paid just after the hold expired: reinstate if nobody else took the slot
  if b.status = 'cancelled' and b.razorpay_payment_id is null
     and not exists (select 1 from bookings x where x.slot_id = b.slot_id and x.id <> b.id and x.status <> 'cancelled') then
    update availability_slots set is_booked = true where id = b.slot_id;
    b.status := 'pending_payment';
  end if;
  if b.status <> 'pending_payment' then
    raise exception 'Booking not awaiting payment (status %). Contact support for a refund.', b.status;
  end if;
  update bookings set status = 'confirmed', razorpay_order_id = coalesce(p_order, razorpay_order_id),
         razorpay_payment_id = p_payment
   where id = p_booking
  returning * into b;
  if b.enrolment_id is not null then
    update package_enrolments set sessions_used = sessions_used + 1 where id = b.enrolment_id;
  end if;
  return b;
end $$;
revoke all on function public.mark_booking_paid(uuid, text, text) from public, anon, authenticated;

create or replace function public.confirm_demo_payment(p_booking uuid)
returns bookings language plpgsql security definer set search_path = public as $$
begin
  if (select payments_mode from platform_settings) <> 'demo' then
    raise exception 'Demo payments are switched off';
  end if;
  if not exists (select 1 from bookings where id = p_booking and patient_id = auth.uid()) then
    raise exception 'Not your booking';
  end if;
  return mark_booking_paid(p_booking, null, 'demo_' || substr(md5(random()::text), 1, 10));
end $$;

create or replace function public.cancel_booking(p_booking uuid)
returns bookings language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking
    and (patient_id = auth.uid() or professional_id = auth.uid()) for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.status not in ('pending_payment', 'confirmed') then raise exception 'Booking cannot be cancelled'; end if;
  if auth.uid() = b.patient_id and b.status = 'confirmed' and b.starts_at < now() + interval '24 hours' then
    raise exception 'Sessions can be cancelled up to 24 hours before start. Please message your professional.';
  end if;
  update bookings set status = 'cancelled' where id = b.id returning * into b;
  update availability_slots set is_booked = false where id = b.slot_id and starts_at > now();
  if b.sponsorship_id is not null then
    update sponsorship_requests set status = 'funded' where id = b.sponsorship_id;
  end if;
  if b.enrolment_id is not null and b.razorpay_payment_id is not null then
    update package_enrolments set sessions_used = greatest(sessions_used - 1, 0) where id = b.enrolment_id;
  end if;
  return b;
end $$;

create or replace function public.close_booking(p_booking uuid, p_status booking_status)
returns bookings language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if p_status not in ('completed', 'no_show') then raise exception 'Invalid status'; end if;
  update bookings set status = p_status
   where id = p_booking and professional_id = auth.uid() and status = 'confirmed'
     and starts_at < now()
  returning * into b;
  if not found then raise exception 'Only a confirmed, started session can be closed'; end if;
  return b;
end $$;

create or replace function public.enrol_package(p_package uuid, p_professional uuid)
returns package_enrolments language plpgsql security definer set search_path = public as $$
declare e package_enrolments;
begin
  if my_role() is distinct from 'patient' then raise exception 'Only patients can enrol'; end if;
  if not exists (select 1 from packages where id = p_package and active) then
    raise exception 'Package not available'; end if;
  if not exists (select 1 from professionals where id = p_professional and verification = 'approved') then
    raise exception 'Professional not available'; end if;
  insert into package_enrolments (package_id, patient_id, professional_id)
  values (p_package, auth.uid(), p_professional) returning * into e;
  return e;
end $$;

create or replace function public.review_professional(p_pro uuid, p_approve boolean, p_reason text default null)
returns professionals language plpgsql security definer set search_path = public as $$
declare p professionals;
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if p_approve and not exists (select 1 from professional_credentials where professional_id = p_pro) then
    raise exception 'No licence details submitted';
  end if;
  update professionals set
    verification = case when p_approve then 'approved'::verification_status else 'rejected' end,
    verified_at = now(), verified_by = auth.uid(),
    rejection_reason = case when p_approve then null else p_reason end
  where id = p_pro returning * into p;
  return p;
end $$;

create or replace function public.review_sponsorship(p_request uuid, p_approve boolean)
returns sponsorship_requests language plpgsql security definer set search_path = public as $$
declare r sponsorship_requests;
begin
  update sponsorship_requests set
    status = case when p_approve then 'listed'::sponsorship_status else 'rejected' end,
    verified_by = auth.uid(), verified_at = now()
  where id = p_request and status = 'pending_verification'
    and (verifier_id = auth.uid() or is_admin())
    and exists (select 1 from professionals where id = auth.uid() and verification = 'approved'
                union all select 1 where is_admin())
  returning * into r;
  if not found then raise exception 'Request not found or not yours to verify'; end if;
  return r;
end $$;

-- Records a donation and funds the request (service role after Razorpay, or demo mode)
create or replace function public.record_donation(
  p_request uuid, p_donor uuid, p_email text, p_order text, p_payment text)
returns donations language plpgsql security definer set search_path = public as $$
declare r sponsorship_requests; d donations; feepct numeric;
begin
  select * into r from sponsorship_requests where id = p_request and status = 'listed' for update;
  if not found then raise exception 'This need has already been sponsored'; end if;
  select donation_fee_pct into feepct from platform_settings;
  insert into donations (donor_id, donor_email, request_id, amount_inr, platform_fee_inr,
                         status, razorpay_order_id, razorpay_payment_id)
  values (p_donor, p_email, r.id, r.amount_inr,
          ceil(r.amount_inr * feepct / 100.0), 'paid', p_order, p_payment)
  returning * into d;
  update sponsorship_requests set status = 'funded', funded_at = now() where id = r.id;
  return d;
end $$;
revoke all on function public.record_donation(uuid, uuid, text, text, text) from public, anon, authenticated;

create or replace function public.donate_demo(p_request uuid, p_email text default null)
returns donations language plpgsql security definer set search_path = public as $$
begin
  if (select payments_mode from platform_settings) <> 'demo' then
    raise exception 'Demo payments are switched off';
  end if;
  return record_donation(p_request, auth.uid(), p_email, null,
                         'demo_' || substr(md5(random()::text), 1, 10));
end $$;

-- Professional earnings summary
create or replace function public.my_earnings()
returns table (month date, sessions bigint, gross_inr bigint, payout_inr bigint)
language sql stable security definer set search_path = public as $$
  select date_trunc('month', starts_at)::date, count(*), sum(fee_inr), sum(payout_inr)
  from bookings where professional_id = auth.uid() and status in ('confirmed', 'completed')
  group by 1 order by 1 desc
$$;

-- Admin dashboard counts (aggregate only)
create or replace function public.admin_stats()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  return json_build_object(
    'patients',      (select count(*) from profiles where role = 'patient'),
    'pros_approved', (select count(*) from professionals where verification = 'approved'),
    'pros_pending',  (select count(*) from professionals p where verification = 'pending'
                      and exists (select 1 from professional_credentials c where c.professional_id = p.id)),
    'bookings_30d',  (select count(*) from bookings where created_at > now() - interval '30 days'
                      and status in ('confirmed', 'completed')),
    'gmv_30d',       (select coalesce(sum(fee_inr), 0) from bookings where created_at > now() - interval '30 days'
                      and status in ('confirmed', 'completed')),
    'commission_30d',(select coalesce(sum(commission_inr), 0) from bookings where created_at > now() - interval '30 days'
                      and status in ('confirmed', 'completed')),
    'crisis_open',   (select count(*) from crisis_flags where status <> 'closed'),
    'sponsored_total',(select count(*) from sponsorship_requests where status in ('funded', 'used'))
  );
end $$;

grant execute on function public.book_slot(uuid, uuid, uuid), public.confirm_demo_payment(uuid),
  public.cancel_booking(uuid), public.close_booking(uuid, booking_status),
  public.enrol_package(uuid, uuid), public.review_professional(uuid, boolean, text),
  public.review_sponsorship(uuid, boolean), public.donate_demo(uuid, text),
  public.my_earnings(), public.admin_stats(), public.release_expired_holds()
  to authenticated;
grant execute on function public.donate_demo(uuid, text) to anon;

-- ================================================================ seed packages
insert into packages (slug, title, summary, session_count, weeks, discount_pct, pro_kinds, exercises) values
('after-the-breakup', 'After the Breakup',
 'Six sessions over eight weeks to process the loss, break the contact habit and rebuild routine.',
 6, 8, 15, '{relationship_counsellor,psychologist}',
 '[{"week":1,"title":"Name the loop","body":"Each time you want to reach out, note the time, trigger and feeling in your journal."},
   {"week":2,"title":"No-contact plan","body":"Write three things you will do instead of texting. Share them in session."},
   {"week":4,"title":"Values check","body":"List what you want from your next chapter, not your next partner."}]'),
('gender-affirming-care', 'Gender-Affirming Care',
 'Eight sessions over twelve weeks with affirming professionals — identity, family, and next steps at your pace.',
 8, 12, 15, '{psychologist,psychiatrist,counsellor}',
 '[{"week":1,"title":"Your words","body":"Write how you would like to be described, in your own words. No one else sees this unless you share it."},
   {"week":3,"title":"Safe people map","body":"List the people who feel safe, unsure, and unsafe. Discuss in session."}]'),
('exam-career-stress', 'Exam & Career Stress',
 'Five sessions over six weeks for students and early-career professionals under pressure.',
 5, 6, 10, '{psychologist,career_counsellor,counsellor}',
 '[{"week":1,"title":"Sleep anchor","body":"Same wake-up time every day this week. Log mood each evening."},
   {"week":2,"title":"Worry window","body":"Give worries 15 minutes a day in writing, then close the notebook."}]');

-- ================================================================ data rights (DPDP)
-- Deletes the caller's account and everything tied to it.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if is_admin() then raise exception 'Admin accounts must be removed by another admin'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
