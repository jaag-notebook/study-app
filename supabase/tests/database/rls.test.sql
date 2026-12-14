-- Row Level Security tests for the Version 1 tables.
-- Runs inside a transaction that is rolled back, so it leaves no data behind.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Two test users (inserted as the postgres superuser)
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'user-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'user-b@example.com');

select is(
  (select count(*)::int from pg_tables
   where schemaname = 'public'
     and tablename in ('sources', 'concepts', 'cards', 'reviews')
     and rowsecurity),
  4,
  'RLS is enabled on all four tables'
);

-- ---------------------------------------------------------------- user A
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

insert into public.sources (id, url, youtube_id)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'https://youtu.be/abc123', 'abc123');
insert into public.concepts (id, source_id, title, summary, start_s)
  values ('aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001',
          'Sharding', 'Split data across machines', 870);
insert into public.cards (id, concept_id, front, back)
  values ('aaaaaaaa-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000002',
          'What is sharding?', 'Splitting data across machines');
insert into public.reviews (card_id, rating, seconds_spent)
  values ('aaaaaaaa-0000-0000-0000-000000000003', 3, 12);

select is((select count(*)::int from public.sources), 1, 'A sees their own source');

select throws_ok(
  $$update public.reviews set rating = 1$$,
  '42501', null,
  'reviews cannot be edited (append-only)'
);

select throws_ok(
  $$insert into public.reviews (card_id, rating) values ('aaaaaaaa-0000-0000-0000-000000000003', 7)$$,
  '23514', null,
  'rating must be between 1 and 4'
);

-- ---------------------------------------------------------------- user B
select set_config('request.jwt.claims',
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is((select count(*)::int from public.sources),  0, 'B cannot see A''s sources');
select is((select count(*)::int from public.concepts), 0, 'B cannot see A''s concepts');
select is((select count(*)::int from public.cards),    0, 'B cannot see A''s cards');
select is((select count(*)::int from public.reviews),  0, 'B cannot see A''s reviews');

select throws_ok(
  $$insert into public.concepts (source_id, title, summary, start_s)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'x', 'y', 0)$$,
  '23503', null,
  'B cannot attach a concept to A''s source'
);

select throws_ok(
  $$insert into public.sources (user_id, url, youtube_id)
    values ('11111111-1111-1111-1111-111111111111', 'https://youtu.be/zzz', 'zzz')$$,
  '42501', null,
  'B cannot create rows owned by A'
);

-- B tries to edit A's source; RLS makes it match zero rows (checked below as A)
update public.sources set title = 'hacked';

-- ---------------------------------------------------------------- anon
set local role anon;
select throws_ok(
  $$select * from public.sources$$,
  '42501', null,
  'logged-out visitors have no access'
);

-- ---------------------------------------------------------------- back to A
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is(
  (select title from public.sources where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  null::text,
  'B''s update did not change A''s source'
);

select * from finish();
rollback;
