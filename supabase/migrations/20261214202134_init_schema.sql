-- Version 1 schema: sources (YouTube videos) -> concepts -> cards -> reviews.
-- Every table has user_id + Row Level Security so each user only sees their own rows.

-- ---------------------------------------------------------------------------
-- sources: one row per YouTube video the user adds
-- ---------------------------------------------------------------------------
create table public.sources (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  url         text not null,
  youtube_id  text not null,
  title       text,
  status      text not null default 'queued'
              check (status in ('queued', 'processing', 'done', 'failed')),
  error       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- lets child tables reference (id, user_id) so ownership always matches
  unique (id, user_id),
  -- the same user can't add the same video twice
  unique (user_id, youtube_id)
);

-- ---------------------------------------------------------------------------
-- concepts: what Gemini extracts from a video, with the timestamp it comes from
-- ---------------------------------------------------------------------------
create table public.concepts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid(),
  source_id   uuid not null,
  title       text not null,
  summary     text not null,
  start_s     integer not null check (start_s >= 0),  -- seconds into the video ("Reopen at 14:30")
  created_at  timestamptz not null default now(),
  unique (id, user_id),
  foreign key (source_id, user_id) references public.sources (id, user_id) on delete cascade
);

create index concepts_source_id_idx on public.concepts (source_id);

-- ---------------------------------------------------------------------------
-- cards: flashcards for a concept, plus FSRS scheduling state
-- ---------------------------------------------------------------------------
create table public.cards (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid(),
  concept_id   uuid not null,
  front        text not null,
  back         text not null,
  -- FSRS state (state: 0 = new, 1 = learning, 2 = review, 3 = relearning)
  due          timestamptz not null default now(),
  stability    double precision not null default 0 check (stability >= 0),
  difficulty   double precision not null default 0 check (difficulty >= 0),
  state        smallint not null default 0 check (state between 0 and 3),
  reps         integer not null default 0 check (reps >= 0),
  lapses       integer not null default 0 check (lapses >= 0),
  last_review  timestamptz,
  created_at   timestamptz not null default now(),
  unique (id, user_id),
  foreign key (concept_id, user_id) references public.concepts (id, user_id) on delete cascade
);

create index cards_concept_id_idx on public.cards (concept_id);
-- the review screen asks "which of my cards are due?"
create index cards_user_id_due_idx on public.cards (user_id, due);

-- ---------------------------------------------------------------------------
-- reviews: append-only log of every rating
-- ---------------------------------------------------------------------------
create table public.reviews (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid(),
  card_id        uuid not null,
  rating         smallint not null check (rating between 1 and 4),  -- 1 again, 2 hard, 3 good, 4 easy
  seconds_spent  integer not null default 0 check (seconds_spent >= 0),
  reviewed_at    timestamptz not null default now(),
  foreign key (card_id, user_id) references public.cards (id, user_id) on delete cascade
);

create index reviews_card_id_idx on public.reviews (card_id);
create index reviews_user_id_reviewed_at_idx on public.reviews (user_id, reviewed_at);

-- ---------------------------------------------------------------------------
-- keep sources.updated_at current
-- ---------------------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger sources_set_updated_at
  before update on public.sources
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Permissions: logged-out visitors get nothing; logged-in users get table
-- access, and RLS below narrows that to their own rows.
-- ---------------------------------------------------------------------------
revoke all on public.sources, public.concepts, public.cards, public.reviews from anon;
revoke all on function public.set_updated_at() from public, anon, authenticated;

grant select, insert, update, delete on public.sources, public.concepts, public.cards
  to authenticated;
grant select, insert on public.reviews to authenticated;
revoke update, delete on public.reviews from authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- (select auth.uid()) is evaluated once per query instead of once per row.
-- ---------------------------------------------------------------------------
alter table public.sources  enable row level security;
alter table public.concepts enable row level security;
alter table public.cards    enable row level security;
alter table public.reviews  enable row level security;

create policy "own sources" on public.sources
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "own concepts" on public.concepts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "own cards" on public.cards
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "read own reviews" on public.reviews
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "add own reviews" on public.reviews
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
