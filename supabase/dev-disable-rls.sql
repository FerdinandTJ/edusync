-- Development-only shortcut.
-- Run this while building/testing locally so Admin Data CRUD is not blocked by RLS.
-- Do not use this for production deployments.

alter table public.profiles disable row level security;
alter table public.courses disable row level security;
alter table public.groups disable row level security;
alter table public.students disable row level security;
alter table public.grades disable row level security;
