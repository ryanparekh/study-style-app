-- InternCrawl 007: an "outcome" stage and who a role is open to.
-- Safe to re-run. Run AFTER 001-006.
-- Not run automatically: paste it into the Supabase SQL editor when you're ready.

-- ---------------------------------------------------------- applications
-- The board's Outcome column: "outcome" means waiting to hear; the student
-- then picks offer or rejected from the card's Result drop-down.
alter table public.applications drop constraint if exists applications_stage_check;
alter table public.applications add constraint applications_stage_check
  check (stage in ('saved','applied','online_test','video_interview','assessment_centre','outcome','offer','rejected'));

-- ---------------------------------------------------------------- roles
-- e.g. "Penultimate years". Empty means not known: the role panel hides the row.
alter table public.roles
  add column if not exists eligibility text;
