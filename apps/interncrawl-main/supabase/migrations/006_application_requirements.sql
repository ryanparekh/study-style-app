-- InternCrawl 006: application requirements (CV, cover letter, other)
-- Safe to re-run: every statement uses "if not exists". Run AFTER 001-005.
-- Does not touch row-level security: the new columns inherit the rules from 003.

-- ---------------------------------------------------------------- roles
-- Roles added by the admin (or the crawler).
alter table public.roles
  add column if not exists cv_requirement text not null default 'unknown'
    check (cv_requirement in ('required','not_required','unknown')),
  add column if not exists cover_letter_requirement text not null default 'unknown'
    check (cover_letter_requirement in ('required','not_required','unknown')),
  add column if not exists other_requirements text;  -- free text: online test, written answers, video interview, reference...

-- --------------------------------------------------------- applications
-- Roles a student added themselves from a link (same three columns, so the
-- review screen can show and edit them).
alter table public.applications
  add column if not exists cv_requirement text not null default 'unknown'
    check (cv_requirement in ('required','not_required','unknown')),
  add column if not exists cover_letter_requirement text not null default 'unknown'
    check (cover_letter_requirement in ('required','not_required','unknown')),
  add column if not exists other_requirements text;
