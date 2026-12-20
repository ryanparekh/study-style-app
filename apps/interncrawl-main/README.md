# InternCrawl: database foundation

Database, accounts and permissions only. No screens yet. Uses the shared StudyStyle Supabase project.

## 1. Add your keys

Open `apps/interncrawl-main/.env.local` and paste three values from the Supabase dashboard (**Project Settings → API**):

| Line | Value |
| --- | --- |
| `SUPABASE_URL=` | Project URL |
| `SUPABASE_ANON_KEY=` | `anon` / publishable key (safe for browsers) |
| `SUPABASE_SERVICE_ROLE_KEY=` | `service_role` / secret key (**master key**: never share, never commit) |

`.env.local` is git-ignored. `.env.example` is the blank template.

## 2. Run the migrations

Supabase dashboard → **SQL Editor** → **New query**. For each file below, in this order: paste the whole file, press **Run**. Every file is safe to re-run.

1. `supabase/migrations/001_tables.sql`: the tables
2. `supabase/migrations/002_profile_trigger.sql`: auto-creates a profile for each new user
3. `supabase/migrations/003_permissions.sql`: the who-can-see-what rules
4. `supabase/migrations/004_full_name.sql`: adds the full name to profiles
5. `supabase/migrations/005_waitlist.sql`: the email-only waitlist (used by `apps/waitlist`)
6. `supabase/seed.sql`: optional test data (3 "TEST FIRM"s, 3 test roles)

Remove the test data before launch by running `supabase/delete_test_data.sql`.

## 3. Turn on email sign-up

**Authentication → Providers → Email** should be enabled (it is by default). Decide whether new users must confirm their email (**Authentication → Sign In / Providers**). Confirmation is the safer setting for launch; switch it off while testing if that is easier.

## 4. Make yourself an admin

Sign up once with your own email (once the sign-up screen exists, or create yourself under **Authentication → Users → Add user**). Then run this once, with your email:

```sql
update public.profiles set is_admin = true where id = (select id from auth.users where email = 'YOUR_EMAIL_HERE');
```

## 5. Check it works

```bash
cd apps/interncrawl-main && python3 tests/check_permissions.py
```

It makes temporary users, tries things each kind of user should and shouldn't be able to do, prints PASS/FAIL per check, and cleans up after itself.

## What the permission rules say

- Not signed in: nothing.
- Signed-in student: reads firms, **verified** roles and role history; reads/changes only their own profile (not `is_admin`), watchlist and applications.
- Admin (`is_admin = true`): everything above, plus sees unverified roles and creates/edits/deletes firms, roles and role history.
- Roles a student adds from a link live only in their `applications` row, never in `roles`.
