create extension if not exists "pgcrypto";

do $$ begin
  create type public.user_role as enum ('dosen', 'asisten');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role public.user_role not null default 'asisten',
  created_at timestamptz not null default now()
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null,
  has_groups boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  student_number text not null,
  name text not null,
  course_id uuid not null references public.courses(id) on delete cascade,
  group_id uuid references public.groups(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, student_number)
);

create table if not exists public.grades (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  grader_id uuid not null references auth.users(id) on delete cascade,
  assignment_name text not null,
  score numeric not null check (score >= 0 and score <= 100),
  feedback text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, grader_id, assignment_name)
);

create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists set_courses_updated_at on public.courses;
create trigger set_courses_updated_at before update on public.courses
for each row execute function public.set_updated_at();

drop trigger if exists set_groups_updated_at on public.groups;
create trigger set_groups_updated_at before update on public.groups
for each row execute function public.set_updated_at();

drop trigger if exists set_students_updated_at on public.students;
create trigger set_students_updated_at before update on public.students
for each row execute function public.set_updated_at();

drop trigger if exists set_grades_updated_at on public.grades;
create trigger set_grades_updated_at before update on public.grades
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, role)
  values (new.id, coalesce(new.email, ''), 'asisten')
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.current_user_role()
returns public.user_role as $$
  select role from public.profiles where id = auth.uid();
$$ language sql stable security definer;

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.groups enable row level security;
alter table public.students enable row level security;
alter table public.grades enable row level security;

drop policy if exists "profiles readable by owner" on public.profiles;
create policy "profiles readable by owner" on public.profiles
for select using (id = auth.uid());

drop policy if exists "profiles manageable by dosen" on public.profiles;
create policy "profiles manageable by dosen" on public.profiles
for all using (public.current_user_role() = 'dosen')
with check (public.current_user_role() = 'dosen');

drop policy if exists "academic data readable by authenticated users" on public.courses;
create policy "academic data readable by authenticated users" on public.courses
for select using (auth.role() = 'authenticated');

drop policy if exists "courses manageable by dosen" on public.courses;
create policy "courses manageable by dosen" on public.courses
for all using (public.current_user_role() = 'dosen')
with check (public.current_user_role() = 'dosen');

drop policy if exists "groups readable by authenticated users" on public.groups;
create policy "groups readable by authenticated users" on public.groups
for select using (auth.role() = 'authenticated');

drop policy if exists "groups manageable by dosen" on public.groups;
create policy "groups manageable by dosen" on public.groups
for all using (public.current_user_role() = 'dosen')
with check (public.current_user_role() = 'dosen');

drop policy if exists "students readable by authenticated users" on public.students;
create policy "students readable by authenticated users" on public.students
for select using (auth.role() = 'authenticated');

drop policy if exists "students manageable by dosen" on public.students;
create policy "students manageable by dosen" on public.students
for all using (public.current_user_role() = 'dosen')
with check (public.current_user_role() = 'dosen');

drop policy if exists "grades readable by owner or dosen" on public.grades;
create policy "grades readable by owner or dosen" on public.grades
for select using (grader_id = auth.uid() or public.current_user_role() = 'dosen');

drop policy if exists "grades insertable by owner" on public.grades;
create policy "grades insertable by owner" on public.grades
for insert with check (grader_id = auth.uid());

drop policy if exists "grades updatable by owner or dosen" on public.grades;
create policy "grades updatable by owner or dosen" on public.grades
for update using (grader_id = auth.uid() or public.current_user_role() = 'dosen')
with check (grader_id = auth.uid() or public.current_user_role() = 'dosen');
