-- HostelFlow database (CS3014 Phase 4, Section 7.6). Run this once in Supabase > SQL Editor.
-- Nothing here is secret. Do NOT paste the service-role key or any password into this file.

-- ---------- tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  roll text not null unique check (roll ~ '^(\d{2}[A-Za-z]-\d{4}|[A-Za-z]-\d{3})$'),
  full_name text not null check (char_length(full_name) between 2 and 80),
  role text not null default 'student' check (role in ('student', 'warden', 'supervisor', 'admin')),
  room text
);

create table if not exists public.settings (
  key text primary key,
  value text not null
);
insert into public.settings (key, value) values ('mess_cutoff', '22:00') on conflict (key) do nothing; -- sample value

create table if not exists public.mess_attendance (
  student_id uuid not null references public.profiles (id) on delete cascade,
  meal_date date not null,
  breakfast boolean not null default false,
  lunch boolean not null default false,
  dinner boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (student_id, meal_date)
);

create sequence if not exists public.complaint_number start 143;
create table if not exists public.complaints (
  id text primary key default 'HF-C-0' || nextval('public.complaint_number'),
  student_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  category text not null check (category in ('Maintenance', 'Hygiene', 'Security', 'Noise', 'Other')),
  description text not null check (char_length(btrim(description)) between 10 and 500),
  repair boolean not null default false,
  status text not null default 'Pending' check (status in ('Pending', 'In Progress', 'Resolved')),
  note text not null default '' check (char_length(note) <= 300),
  handled_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint resolved_needs_note check (status <> 'Resolved' or char_length(btrim(note)) >= 10)
);
alter table public.complaints drop constraint if exists complaints_student_id_fkey;
alter table public.complaints add constraint complaints_student_id_fkey foreign key (student_id) references public.profiles (id) on delete cascade;

create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 5 and 60),
  body text not null check (char_length(body) between 10 and 500),
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);

-- ---------- helper: the signed-in user's role ----------
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.mess_attendance enable row level security;
alter table public.complaints enable row level security;
alter table public.announcements enable row level security;

-- ---------- Table privileges for the Data API ----------
-- Newer Supabase projects do not expose tables automatically. Row Level Security still decides which rows are visible.
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.complaints to authenticated;
grant select, insert on public.announcements to authenticated;
grant select on public.mess_attendance to authenticated;
grant select on public.settings to authenticated;
grant select, insert, update on public.leave_requests to authenticated;

drop policy if exists "profile: read own or staff reads all" on public.profiles;
create policy "profile: read own or staff reads all" on public.profiles for select to authenticated
  using (id = auth.uid() or public.my_role() in ('warden', 'supervisor', 'admin'));

drop policy if exists "settings: signed-in users read" on public.settings;
create policy "settings: signed-in users read" on public.settings for select to authenticated using (true);

drop policy if exists "mess: student reads own, staff read all" on public.mess_attendance;
create policy "mess: student reads own, staff read all" on public.mess_attendance for select to authenticated
  using (student_id = auth.uid() or public.my_role() in ('warden', 'supervisor', 'admin'));
-- No insert/update policy on mess_attendance: writes go only through save_mess_attendance().

drop policy if exists "complaints: student reads own, staff read all" on public.complaints;
create policy "complaints: student reads own, staff read all" on public.complaints for select to authenticated
  using (student_id = auth.uid() or public.my_role() in ('warden', 'supervisor', 'admin'));

drop policy if exists "complaints: student creates own as Pending" on public.complaints;
create policy "complaints: student creates own as Pending" on public.complaints for insert to authenticated
  with check (student_id = auth.uid() and public.my_role() = 'student' and status = 'Pending' and note = '' and handled_by = '');

drop policy if exists "complaints: student withdraws own while Pending" on public.complaints;
create policy "complaints: student withdraws own while Pending" on public.complaints for delete to authenticated
  using (student_id = auth.uid() and status = 'Pending');
-- No update policy on complaints: status changes go only through update_complaint_status().

drop policy if exists "announcements: signed-in users read" on public.announcements;
create policy "announcements: signed-in users read" on public.announcements for select to authenticated using (true);

drop policy if exists "announcements: staff publish" on public.announcements;
create policy "announcements: staff publish" on public.announcements for insert to authenticated
  with check (created_by = auth.uid() and public.my_role() in ('warden', 'admin'));

-- ---------- server-side validation ----------
-- FR-09 / FR-10: meals for tomorrow can be saved only before today's cut-off, checked on the server clock.
create or replace function public.save_mess_attendance(p_breakfast boolean, p_lunch boolean, p_dinner boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_now timestamp := now() at time zone 'Asia/Karachi';
  v_cutoff time := (select value::time from public.settings where key = 'mess_cutoff');
begin
  if public.my_role() is distinct from 'student' then
    raise exception 'NOT_ALLOWED: only students can set mess attendance';
  end if;
  if v_now::time >= v_cutoff then
    raise exception 'CUTOFF: the cut-off has passed';
  end if;
  insert into public.mess_attendance (student_id, meal_date, breakfast, lunch, dinner, updated_at)
  values (auth.uid(), (v_now::date + 1), coalesce(p_breakfast, false), coalesce(p_lunch, false), coalesce(p_dinner, false), now())
  on conflict (student_id, meal_date)
  do update set breakfast = excluded.breakfast, lunch = excluded.lunch, dinner = excluded.dinner, updated_at = now();
end;
$$;

-- FR-08: only staff change a complaint; Resolved needs a note of at least 10 characters.
create or replace function public.update_complaint_status(p_id text, p_status text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_name text := (select full_name from public.profiles where id = auth.uid());
begin
  if public.my_role() not in ('warden', 'supervisor') or public.my_role() is null then
    raise exception 'NOT_ALLOWED: only the warden or supervisor can change a complaint';
  end if;
  if p_status not in ('Pending', 'In Progress', 'Resolved') then
    raise exception 'BAD_STATUS';
  end if;
  if p_status = 'Resolved' and char_length(btrim(coalesce(p_note, ''))) < 10 then
    raise exception 'NOTE_REQUIRED: add a note before marking a complaint Resolved';
  end if;
  update public.complaints
     set status = p_status, note = btrim(coalesce(p_note, '')), handled_by = v_name || ' (' || public.my_role() || ')', updated_at = now()
   where id = p_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
end;
$$;

revoke all on function public.save_mess_attendance(boolean, boolean, boolean) from public, anon;
revoke all on function public.update_complaint_status(text, text, text) from public, anon;
grant execute on function public.save_mess_attendance(boolean, boolean, boolean) to authenticated;
grant execute on function public.update_complaint_status(text, text, text) to authenticated;

-- ---------- demo accounts ----------
-- 1. In Supabase > Authentication > Users, add three users (tick "Auto Confirm User") with passwords you choose:
--      24f-0698@hostelflow.demo   (student)      24f-0641@hostelflow.demo   (student, no requests)
--      w-001@hostelflow.demo      (warden)
-- 2. Then run this block to create their profiles and sample data.
insert into public.profiles (id, roll, full_name, role, room)
select id, '24F-0698', 'Asad', 'student', 'Block B, Room 214' from auth.users where email = '24f-0698@hostelflow.demo'
on conflict (id) do nothing;
insert into public.profiles (id, roll, full_name, role, room)
select id, '24F-0641', 'Bilal', 'student', 'Block A, Room 105' from auth.users where email = '24f-0641@hostelflow.demo'
on conflict (id) do nothing;
insert into public.profiles (id, roll, full_name, role, room)
select id, 'W-001', 'Rana Sb', 'warden', 'Warden office' from auth.users where email = 'w-001@hostelflow.demo'
on conflict (id) do nothing;

insert into public.complaints (id, student_id, title, category, description, repair, status, note, handled_by, created_at)
select 'HF-C-0142', p.id, 'Leaking sink in washroom', 'Maintenance', 'The sink in the first-floor washroom of Block B is leaking and the floor is wet.', true, 'Pending', '', '', now() - interval '2 hours'
from public.profiles p where p.roll = '24F-0698' on conflict (id) do nothing;
insert into public.complaints (id, student_id, title, category, description, repair, status, note, handled_by, created_at)
select 'HF-C-0131', p.id, 'Room light not working', 'Maintenance', 'The tube light in Room 214 does not turn on since Friday evening.', true, 'In Progress', 'Electrician called. He will come tomorrow morning.', 'Rana Sb (warden)', now() - interval '30 hours'
from public.profiles p where p.roll = '24F-0698' on conflict (id) do nothing;

insert into public.announcements (title, body, created_by)
select 'Water off Sunday, 9 to 11 AM', 'The water tanks will be cleaned on Sunday morning. Please store water before 9 AM.', p.id
from public.profiles p where p.roll = 'W-001' and not exists (select 1 from public.announcements);
