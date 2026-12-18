-- Mirqah backend schema for Supabase (Postgres).
-- How to use: open your Supabase project, go to SQL Editor, paste this whole file, and press Run.
-- It is safe to run again: every statement uses "if not exists" or drops the old policy first.

-- ---------------------------------------------------------------------------
-- 1. profiles: one row per signed in user
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  daily_goal integer not null default 5 check (daily_goal between 1 and 100),
  preferred_reciter text not null default 'ar.alafasy',
  city text default 'abuja',
  prayer_method text default 'MWL',
  asr_school text default 'standard',
  plan_surah integer default 1 check (plan_surah between 1 and 114),
  plan_ayah integer default 1 check (plan_ayah >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. hifz_progress: one row per user, surah and ayah
-- ---------------------------------------------------------------------------
create table if not exists public.hifz_progress (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  surah integer not null check (surah between 1 and 114),
  ayah integer not null check (ayah >= 1),
  status text not null default 'memorised' check (status in ('learning', 'memorised', 'needs_revision')),
  mastery_score numeric default 0,
  last_revised date,
  due_date date,
  review_count integer not null default 0,
  review_streak integer not null default 0,
  details jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, surah, ayah)
);
create index if not exists hifz_progress_user_idx on public.hifz_progress (user_id);

-- ---------------------------------------------------------------------------
-- 3. arabic_tutor_progress: stars and completed lessons for the kids Arabic tutor
-- ---------------------------------------------------------------------------
create table if not exists public.arabic_tutor_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  learner_name text,
  stars integer not null default 0,
  completed_letters jsonb not null default '[]'::jsonb,
  completed_harakat jsonb not null default '[]'::jsonb,
  completed_words jsonb not null default '[]'::jsonb,
  streak integer not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. app_announcements: edit these in the Supabase Table Editor to show a message
--    to everyone using the app, without rebuilding the Android app.
-- ---------------------------------------------------------------------------
create table if not exists public.app_announcements (
  id bigint generated always as identity primary key,
  title text not null,
  body text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5. custom_arabic_lessons: add new Arabic lessons in the Table Editor and they
--    appear under "More lessons" on the Arabic Tutor screen.
-- ---------------------------------------------------------------------------
create table if not exists public.custom_arabic_lessons (
  id bigint generated always as identity primary key,
  title text not null,
  arabic_text text,
  transliteration text,
  english text,
  level text default 'beginner',
  sort_order integer not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row Level Security: every user can only see and change their own rows.
-- Announcements and lessons can be read by everyone, and only edited by you
-- from the Supabase dashboard.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.hifz_progress enable row level security;
alter table public.arabic_tutor_progress enable row level security;
alter table public.app_announcements enable row level security;
alter table public.custom_arabic_lessons enable row level security;

drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles for select using (auth.uid() = id);
drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "profiles: delete own" on public.profiles;
create policy "profiles: delete own" on public.profiles for delete using (auth.uid() = id);

drop policy if exists "hifz_progress: read own" on public.hifz_progress;
create policy "hifz_progress: read own" on public.hifz_progress for select using (auth.uid() = user_id);
drop policy if exists "hifz_progress: insert own" on public.hifz_progress;
create policy "hifz_progress: insert own" on public.hifz_progress for insert with check (auth.uid() = user_id);
drop policy if exists "hifz_progress: update own" on public.hifz_progress;
create policy "hifz_progress: update own" on public.hifz_progress for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "hifz_progress: delete own" on public.hifz_progress;
create policy "hifz_progress: delete own" on public.hifz_progress for delete using (auth.uid() = user_id);

drop policy if exists "arabic_tutor_progress: read own" on public.arabic_tutor_progress;
create policy "arabic_tutor_progress: read own" on public.arabic_tutor_progress for select using (auth.uid() = user_id);
drop policy if exists "arabic_tutor_progress: insert own" on public.arabic_tutor_progress;
create policy "arabic_tutor_progress: insert own" on public.arabic_tutor_progress for insert with check (auth.uid() = user_id);
drop policy if exists "arabic_tutor_progress: update own" on public.arabic_tutor_progress;
create policy "arabic_tutor_progress: update own" on public.arabic_tutor_progress for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "arabic_tutor_progress: delete own" on public.arabic_tutor_progress;
create policy "arabic_tutor_progress: delete own" on public.arabic_tutor_progress for delete using (auth.uid() = user_id);

drop policy if exists "app_announcements: public read active" on public.app_announcements;
create policy "app_announcements: public read active" on public.app_announcements for select to anon, authenticated using (active = true);

drop policy if exists "custom_arabic_lessons: public read published" on public.custom_arabic_lessons;
create policy "custom_arabic_lessons: public read published" on public.custom_arabic_lessons for select to anon, authenticated using (published = true);

-- ---------------------------------------------------------------------------
-- Create a profile row automatically when someone creates an account.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  insert into public.arabic_tutor_progress (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- A small sample announcement and lesson so you can see how editing works.
insert into public.app_announcements (title, body, active)
select 'Welcome to Mirqah', 'Edit or delete this message in the Supabase Table Editor.', false
where not exists (select 1 from public.app_announcements);

insert into public.custom_arabic_lessons (title, arabic_text, transliteration, english, sort_order, published)
select 'Sample lesson', 'بِسْمِ ٱللَّٰهِ', 'Bismillah', 'In the name of Allah', 1, false
where not exists (select 1 from public.custom_arabic_lessons);
