-- ThaliLens Supabase Schema (Indian Nutrition, Fitness & Weight Progress)

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Aarav',
  weight_kg numeric(5,1) not null default 72.0 check (weight_kg between 25 and 300),
  height_cm numeric(5,1) not null default 173.0 check (height_cm between 90 and 250),
  age int not null default 26 check (age between 10 and 110),
  gender text not null default 'male' check (gender in ('male', 'female')),
  activity_level text not null default 'moderate' check (activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  goal text not null default 'mild_cut' check (goal in ('cut', 'mild_cut', 'maintain', 'mild_bulk', 'bulk')),
  macro_preset text not null default 'high_protein' check (macro_preset in ('balanced_indian', 'high_protein', 'low_carb', 'athletic')),
  diet_preference text not null default 'all' check (diet_preference in ('all', 'veg', 'egg', 'jain')),
  unit_system text not null default 'metric' check (unit_system in ('metric', 'imperial')),
  updated_at timestamptz not null default now()
);

create table if not exists public.food_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id text not null,
  date_key date not null,
  logged_at timestamptz not null default now(),
  meal_slot text not null check (meal_slot in ('breakfast', 'lunch', 'snack', 'dinner')),
  food_id text not null,
  food_name text not null,
  hindi_name text,
  preparation_style text not null default 'home' check (preparation_style in ('home', 'restaurant', 'dhaba')),
  quantity numeric(6,2) not null check (quantity > 0),
  serving_unit text not null,
  serving_label text not null,
  grams numeric(7,1) not null,
  kcal numeric(7,1) not null,
  protein_g numeric(6,1) not null,
  carbs_g numeric(6,1) not null,
  fat_g numeric(6,1) not null,
  fiber_g numeric(6,1) not null default 0,
  source text not null,
  confidence numeric(4,3),
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create index if not exists food_logs_user_date_idx on public.food_logs (user_id, date_key desc);

create table if not exists public.workout_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id text not null,
  date_key date not null,
  logged_at timestamptz not null default now(),
  exercise_id text not null,
  exercise_name text not null,
  category text not null,
  primary_muscle text not null,
  equipment text not null,
  met numeric(4,1) not null,
  duration_mins int not null check (duration_mins > 0),
  sets int not null default 1,
  reps int not null default 0,
  weight_lifted_kg numeric(6,1) not null default 0,
  calories_burned numeric(7,1) not null,
  source text not null,
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create index if not exists workout_logs_user_date_idx on public.workout_logs (user_id, date_key desc);

create table if not exists public.weight_checkins (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  date_key date not null,
  weight_kg numeric(5,1) not null check (weight_kg between 25 and 300),
  note text,
  updated_at timestamptz not null default now(),
  unique (user_id, date_key)
);

create index if not exists weight_checkins_user_date_idx on public.weight_checkins (user_id, date_key desc);

create table if not exists public.water_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  date_key date not null,
  glasses int not null default 0 check (glasses >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, date_key)
);

create index if not exists water_logs_user_date_idx on public.water_logs (user_id, date_key desc);

create table if not exists public.vision_scan_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  engine text not null,
  top_dish text not null,
  confidence numeric(4,3),
  items_count int not null default 1,
  processing_ms int,
  created_at timestamptz not null default now()
);

create index if not exists vision_scan_history_user_idx on public.vision_scan_history (user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.food_logs enable row level security;
alter table public.workout_logs enable row level security;
alter table public.weight_checkins enable row level security;
alter table public.water_logs enable row level security;
alter table public.vision_scan_history enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "food_logs_select_own" on public.food_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "food_logs_insert_own" on public.food_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "food_logs_update_own" on public.food_logs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "food_logs_delete_own" on public.food_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "workout_logs_select_own" on public.workout_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "workout_logs_insert_own" on public.workout_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "workout_logs_update_own" on public.workout_logs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "workout_logs_delete_own" on public.workout_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "weight_checkins_select_own" on public.weight_checkins
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "weight_checkins_insert_own" on public.weight_checkins
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "weight_checkins_update_own" on public.weight_checkins
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "weight_checkins_delete_own" on public.weight_checkins
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "water_logs_select_own" on public.water_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "water_logs_insert_own" on public.water_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "water_logs_update_own" on public.water_logs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "water_logs_delete_own" on public.water_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "vision_scan_history_select_own" on public.vision_scan_history
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "vision_scan_history_insert_own" on public.vision_scan_history
  for insert to authenticated with check ((select auth.uid()) = user_id);
