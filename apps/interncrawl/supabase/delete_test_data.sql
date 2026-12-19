-- Removes the seed.sql test data (run before launch). Deleting the firms
-- also removes their roles, history and watchlist rows. Applications that
-- pointed at test roles keep their row but lose the link.
delete from public.firms where id in (
  '00000000-0000-4000-a000-000000000001',
  '00000000-0000-4000-a000-000000000002',
  '00000000-0000-4000-a000-000000000003'
);
