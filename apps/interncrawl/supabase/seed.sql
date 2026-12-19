-- InternCrawl TEST DATA. Every row is marked "TEST".
-- DELETE BEFORE LAUNCH: run supabase/delete_test_data.sql.
-- Safe to re-run (fixed ids, "on conflict do nothing").

insert into public.firms (id, name, careers_url, sector, site_type) values
  ('00000000-0000-4000-a000-000000000001', 'TEST FIRM Alpha Capital', 'https://example.com/alpha/careers', 'Investment banking', 'workday'),
  ('00000000-0000-4000-a000-000000000002', 'TEST FIRM Beta Consulting', 'https://example.com/beta/careers',  'Consulting',          'greenhouse'),
  ('00000000-0000-4000-a000-000000000003', 'TEST FIRM Gamma Law',       'https://example.com/gamma/careers', 'Law',                 'custom')
on conflict (id) do nothing;

insert into public.roles
  (id, firm_id, title, type, status, locations, opens_on, deadline, deadline_type, date_certainty, apply_url, source_note, verified, last_checked_on)
values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000001',
   'TEST Summer Analyst Programme', 'summer_internship', 'live', array['London','Edinburgh'],
   current_date - 30, current_date + 60, 'fixed', 'confirmed',
   'https://example.com/alpha/apply', 'TEST DATA: not a real role', true, current_date),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-000000000002',
   'TEST Spring Insight Week', 'spring_week', 'opening_soon', array['London'],
   current_date + 45, null, 'rolling', 'expected',
   'https://example.com/beta/apply', 'TEST DATA: not a real role', true, current_date),
  -- Deliberately NOT verified: students must never see this one.
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-a000-000000000003',
   'TEST UNVERIFIED Vacation Scheme', 'placement', 'live', array['Manchester','Leeds'],
   null, null, 'unknown', 'expected',
   'https://example.com/gamma/apply', 'TEST DATA: unverified, hidden from students', false, null)
on conflict (id) do nothing;

insert into public.role_history (id, firm_id, title, type, opened_on, closed_on, year) values
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a000-000000000001',
   'TEST Summer Analyst Programme', 'summer_internship', date '2025-08-01', date '2025-11-15', 2025)
on conflict (id) do nothing;
