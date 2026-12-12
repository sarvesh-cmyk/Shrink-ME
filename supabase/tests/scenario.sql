-- End-to-end privacy & flow test. Run as superuser; switches roles to simulate users.
\set ON_ERROR_STOP 1
create or replace function public.expect_fail(q text, label text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'PASS (blocked) %: %', label, sqlerrm; return; end;
  raise exception 'FAIL: % should have been blocked', label;
end $$;
grant execute on function public.expect_fail(text, text) to anon, authenticated;
create or replace function public.ok(ok boolean, label text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
raise notice 'PASS %', label; end $$;
grant execute on function public.ok(boolean, text) to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'a@x', '{"display_name":"Quiet Owl"}'),
 ('00000000-0000-0000-0000-00000000000b', 'b@x', '{"display_name":"River","role":"admin"}'),
 ('00000000-0000-0000-0000-00000000000c', 'p@x', '{"display_name":"Dr Meera","role":"professional","full_name":"Dr Meera Iyer"}'),
 ('00000000-0000-0000-0000-00000000000d', 'admin@x', '{"display_name":"Admin"}');
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000d';
select ok((select role from profiles where id='00000000-0000-0000-0000-00000000000b') = 'patient',
             'signup cannot self-assign admin');

-- ---------------- professional submits licence
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
insert into professional_credentials (professional_id, registration_body, registration_no, qualification)
  values (auth.uid(), 'RCI', 'A12345', 'M.Phil Clinical Psychology');
update professionals set fee_inr = 900, languages = '{Tamil,English}', kind = 'psychologist' where id = auth.uid();
select expect_fail($$update professionals set verification = 'approved' where id = auth.uid()$$, 'pro self-approve');
select expect_fail($$insert into availability_slots (professional_id, starts_at, ends_at) values
  (auth.uid(), now() - interval '1 day', now() - interval '23 hours')$$, 'slot in the past');
insert into availability_slots (professional_id, starts_at, ends_at) values
  (auth.uid(), now() + interval '2 days', now() + interval '2 days 50 minutes'),
  (auth.uid(), now() + interval '3 days', now() + interval '3 days 50 minutes'),
  (auth.uid(), now() + interval '4 days', now() + interval '4 days 50 minutes');

-- ---------------- patient A cannot see unverified pro
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select ok((select count(*) from professionals) = 0, 'unverified pro hidden from patients');
select ok((select count(*) from professional_credentials) = 0, 'credentials hidden from patients');
select expect_fail($$update profiles set role = 'admin' where id = auth.uid()$$, 'patient self-promote');
update profiles set display_name = 'Quiet Owl 2' where id = auth.uid();

-- ---------------- admin approves
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
select ok((select admin_stats()->>'pros_pending') = '1', 'admin sees pending pro');
select review_professional('00000000-0000-0000-0000-00000000000c', true);

-- ---------------- patient A books + pays (demo)
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select ok((select count(*) from professionals) = 1, 'approved pro visible');
select ok((select count(*) from availability_slots where not is_booked) = 3, 'slots visible');
select book_slot((select id from availability_slots order by starts_at limit 1));
select ok((select fee_inr = 900 and commission_inr = 180 and payout_inr = 720 and status = 'pending_payment'
              from bookings), 'fee + 20% commission computed server-side');
select expect_fail($$update bookings set fee_inr = 1$$, 'patient edits fee');
select confirm_demo_payment((select id from bookings));
select ok((select status from bookings) = 'confirmed', 'demo payment confirms');
insert into mood_entries (mood, note) values (2, 'rough day');
insert into journal_entries (body) values ('private thoughts');
insert into screenings (tool, answers) values ('phq9', '{2,2,1,2,1,1,2,1,1}');
select ok((select score = 13 and severity = 'moderate' and risk_item_positive from screenings),
             'PHQ-9 scored in DB incl. item 9');
select expect_fail($$insert into screenings (tool, answers) values ('gad7', '{1,1}')$$, 'bad screening');
insert into crisis_flags (source, wants_callback, callback_phone) values ('phq9', true, '+91 98765 43210');

-- ---------------- pro: sees booking + patient name, but no moods without consent
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select ok((select count(*) from bookings) = 1, 'pro sees own booking');
select ok((select display_name from profiles where id = '00000000-0000-0000-0000-00000000000a') = 'Quiet Owl 2',
             'pro sees patient display name');
select ok((select count(*) from mood_entries) = 0, 'no consent -> no moods');
select ok((select count(*) from journal_entries) = 0, 'no consent -> no journal');
select ok((select count(*) from crisis_flags) = 0, 'pro cannot see crisis flags');
select expect_fail($$select close_booking((select id from bookings), 'completed')$$, 'close before start');
insert into session_notes (booking_id, professional_id, body) values ((select id from bookings), auth.uid(), 'Intake done');

-- ---------------- patient grants mood + screenings consent only
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into consents (professional_id, scope) values
  ('00000000-0000-0000-0000-00000000000c', 'mood'), ('00000000-0000-0000-0000-00000000000c', 'screenings');
select ok((select count(*) from session_notes) = 0, 'patient cannot read session notes');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select ok((select count(*) from mood_entries) = 1, 'consent -> moods visible');
select ok((select count(*) from screenings) = 1, 'consent -> screenings visible');
select ok((select count(*) from journal_entries) = 0, 'journal still private');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
update consents set revoked_at = now() where scope = 'mood';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select ok((select count(*) from mood_entries) = 0, 'revoked consent hides moods');

-- ---------------- patient B: isolation + sponsorship
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select ok((select count(*) from bookings) = 0, 'other patient sees no bookings');
select ok((select count(*) from mood_entries) + (select count(*) from screenings)
             + (select count(*) from crisis_flags) = 0, 'other patient sees no health data');
select ok((select count(*) from profiles) = 2, 'patient sees self + pro profiles only');
insert into sponsorship_requests (need_category, amount_inr, verifier_id, note_to_verifier)
  values ('student_stress', 1000, '00000000-0000-0000-0000-00000000000c', 'NEET aspirant');
select expect_fail($$select review_sponsorship((select id from sponsorship_requests), true)$$, 'self-verify need');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select review_sponsorship((select id from sponsorship_requests), true);

reset role; set role anon; set request.jwt.claim.sub = '';
select ok((select count(*) from public_sponsorship_needs) = 1, 'donor sees anonymised need');
select ok((select count(*) from sponsorship_requests) = 0, 'donor cannot see request owner');
select donate_demo((select id from public_sponsorship_needs), 'donor@x');
select ok((select sessions_funded from impact_summary) = 1, 'impact report counts it');

reset role; set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select book_slot((select id from availability_slots where not is_booked order by starts_at limit 1),
                 (select id from sponsorship_requests));
select ok((select status from bookings) = 'confirmed', 'sponsored booking confirmed without payment');
select cancel_booking((select id from bookings));
select ok((select status from sponsorship_requests) = 'funded', 'cancel returns sponsorship');
select book_slot((select id from availability_slots where not is_booked order by starts_at limit 1),
                 (select id from sponsorship_requests));
select ok((select count(*) from bookings where status = 'confirmed') = 1, 'freed slot rebookable');

-- ---------------- package
select enrol_package((select id from packages where slug = 'exam-career-stress'), '00000000-0000-0000-0000-00000000000c');
select book_slot((select id from availability_slots where not is_booked order by starts_at limit 1),
                 null, (select id from package_enrolments));
select ok((select fee_inr from bookings where enrolment_id is not null) = 810, 'package discount applied');

-- ---------------- admin crisis review
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
select ok((select count(*) from crisis_flags) = 1, 'admin sees crisis flag');
select ok((select count(*) from journal_entries) = 0, 'admin cannot read journals');
select ok((select count(*) from session_notes) = 0, 'admin cannot read session notes');
update crisis_flags set status = 'in_progress', handled_by = auth.uid(), admin_notes = 'Called back';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select * from my_earnings();
reset role;

-- ---------------- late payment after hold expiry is reinstated
insert into availability_slots (professional_id, starts_at, ends_at) values ('00000000-0000-0000-0000-00000000000c', now() + interval '5 days', now() + interval '5 days 50 minutes');
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select book_slot((select id from availability_slots where not is_booked order by starts_at limit 1));
reset role;
update bookings set hold_expires_at = now() - interval '1 minute' where status = 'pending_payment' and patient_id = '00000000-0000-0000-0000-00000000000a';
select release_expired_holds();
select mark_booking_paid((select id from bookings where patient_id = '00000000-0000-0000-0000-00000000000a' order by created_at desc limit 1), 'order_x', 'pay_x');
select ok((select status from bookings where razorpay_payment_id = 'pay_x') = 'confirmed', 'late payment reinstates booking');
set role authenticated;
select expect_fail($$select mark_booking_paid(gen_random_uuid(), 'a', 'b')$$, 'browser cannot mark paid');
-- ---------------- rejected pro resubmits -> back to pending
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
select review_professional('00000000-0000-0000-0000-00000000000c', false, 'blurry document');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
update professional_credentials set registration_no = 'A12346' where professional_id = auth.uid();
select ok((select verification from professionals where id = auth.uid()) = 'pending', 'resubmission requeues pro');
-- ---------------- account deletion
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select delete_my_account();
reset role;
select ok(not exists (select 1 from profiles where id = '00000000-0000-0000-0000-00000000000b')
          and not exists (select 1 from bookings where patient_id = '00000000-0000-0000-0000-00000000000b'), 'delete account removes data');
select ok((select count(*) from donations) = 1, 'donation record kept (anonymised) after patient deletion');
\echo ALL_SCENARIO_TESTS_PASSED
