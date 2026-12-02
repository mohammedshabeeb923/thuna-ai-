-- THUNA AI — Supabase PostgreSQL Schema (12 Core Tables, Foreign Keys, Indexes, RLS, Realtime)

create extension if not exists "pgcrypto";

-- 1. profiles
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  email text unique not null,
  full_name text not null,
  malayalam_name text,
  role text not null check (role in ('senior', 'family', 'responder', 'admin')),
  phone text,
  location_label text not null default 'Kottayam, Kerala',
  latitude double precision,
  longitude double precision,
  responder_available boolean default false,
  responder_unit text,
  medical_notes text,
  gate_directions text,
  created_at timestamptz not null default now()
);
create index if not exists idx_profiles_role on public.profiles(role);

-- 2. family_connections
create table if not exists public.family_connections (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.profiles(id) on delete cascade,
  family_id uuid not null references public.profiles(id) on delete cascade,
  relationship text not null default 'Son',
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  unique (senior_id, family_id)
);
create index if not exists idx_family_connections_senior on public.family_connections(senior_id);
create index if not exists idx_family_connections_family on public.family_connections(family_id);

-- 3. emergency_contacts
create table if not exists public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  relation text not null,
  phone text not null,
  priority_order int not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists idx_emergency_contacts_senior on public.emergency_contacts(senior_id);

-- 4. emergency_incidents
create table if not exists public.emergency_incidents (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.profiles(id) on delete cascade,
  responder_id uuid references public.profiles(id) on delete set null,
  incident_type text not null check (incident_type in ('sos', 'fall_unanswered', 'fraud_escalation')),
  status text not null default 'active' check (status in ('active', 'accepted', 'responding', 'arrived', 'resolved', 'cancelled')),
  summary text not null,
  latitude double precision,
  longitude double precision,
  location_note text,
  is_demo_simulated boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_emergency_incidents_senior_status on public.emergency_incidents(senior_id, status);
create index if not exists idx_emergency_incidents_created on public.emergency_incidents(created_at desc);

-- 5. emergency_events
create table if not exists public.emergency_events (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.emergency_incidents(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  event_type text not null,
  note text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_emergency_events_incident on public.emergency_events(incident_id, created_at asc);

-- 6. fraud_reports
create table if not exists public.fraud_reports (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.profiles(id) on delete cascade,
  input_type text not null default 'text' check (input_type in ('text', 'image')),
  raw_content text not null,
  image_name text,
  risk_score int not null check (risk_score between 0 and 100),
  risk_level text not null check (risk_level in ('Safe', 'Suspicious', 'High Risk')),
  category text not null,
  explanation text not null,
  malayalam_explanation text not null,
  indicators jsonb not null default '[]'::jsonb,
  recommended_action text not null,
  ai_provider text not null,
  notified_family boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_fraud_reports_senior on public.fraud_reports(senior_id, created_at desc);

-- 7. medication_schedules
create table if not exists public.medication_schedules (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  dosage text not null,
  reminder_time text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists idx_medication_schedules_senior on public.medication_schedules(senior_id);

-- 8. medication_logs
create table if not exists public.medication_logs (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.medication_schedules(id) on delete cascade,
  senior_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('taken', 'skipped', 'snoozed')),
  note text,
  logged_at timestamptz not null default now()
);
create index if not exists idx_medication_logs_senior on public.medication_logs(senior_id, logged_at desc);

-- 9. daily_checkins
create table if not exists public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('safe', 'needs_help')),
  channel text not null default 'tap',
  note text,
  created_at timestamptz not null default now()
);
create index if not exists idx_daily_checkins_senior on public.daily_checkins(senior_id, created_at desc);

-- 10. fall_assessments
create table if not exists public.fall_assessments (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.profiles(id) on delete cascade,
  previous_falls boolean not null,
  balance_problems boolean not null,
  walking_difficulties boolean not null,
  dizziness boolean not null,
  vision_problems boolean not null,
  risk_score int not null,
  risk_level text not null check (risk_level in ('Low', 'Moderate', 'High')),
  recommendations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_fall_assessments_senior on public.fall_assessments(senior_id, created_at desc);

-- 11. home_safety_assessments
create table if not exists public.home_safety_assessments (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.profiles(id) on delete cascade,
  bathroom_safe boolean not null,
  bedroom_safe boolean not null,
  staircase_safe boolean not null,
  kitchen_safe boolean not null,
  hazards_found jsonb not null default '[]'::jsonb,
  recommendations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_home_safety_senior on public.home_safety_assessments(senior_id, created_at desc);

-- 12. notification_logs
create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.profiles(id) on delete cascade,
  target_role text not null check (target_role in ('senior', 'family', 'responder', 'all')),
  category text not null,
  title text not null,
  body text not null,
  is_demo_notification boolean not null default true,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_notification_logs_senior on public.notification_logs(senior_id, created_at desc);

-- Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.family_connections enable row level security;
alter table public.emergency_contacts enable row level security;
alter table public.emergency_incidents enable row level security;
alter table public.emergency_events enable row level security;
alter table public.fraud_reports enable row level security;
alter table public.medication_schedules enable row level security;
alter table public.medication_logs enable row level security;
alter table public.daily_checkins enable row level security;
alter table public.fall_assessments enable row level security;
alter table public.home_safety_assessments enable row level security;
alter table public.notification_logs enable row level security;

-- Helper check: current authenticated user's profile id & role
create or replace function public.current_profile_id()
returns uuid
language sql
stable
security definer
as $$
  select id from public.profiles where auth_user_id = auth.uid() limit 1;
$$;

create or replace function public.current_profile_role()
returns text
language sql
stable
security definer
as $$
  select role from public.profiles where auth_user_id = auth.uid() limit 1;
$$;

-- RLS policies: senior owns data; connected family reads/notifies; responders read/accept incidents
create policy "profiles_read_authenticated" on public.profiles
  for select using (auth.role() = 'authenticated');

create policy "profiles_update_own" on public.profiles
  for update using (auth_user_id = auth.uid());

create policy "incidents_role_access" on public.emergency_incidents
  for all using (
    senior_id = public.current_profile_id()
    or public.current_profile_role() = 'responder'
    or exists (
      select 1 from public.family_connections fc
      where fc.senior_id = emergency_incidents.senior_id
        and fc.family_id = public.current_profile_id()
    )
  );

create policy "events_role_access" on public.emergency_events
  for all using (
    exists (
      select 1 from public.emergency_incidents ei
      where ei.id = emergency_events.incident_id
        and (
          ei.senior_id = public.current_profile_id()
          or public.current_profile_role() = 'responder'
          or exists (
            select 1 from public.family_connections fc
            where fc.senior_id = ei.senior_id
              and fc.family_id = public.current_profile_id()
          )
        )
    )
  );

create policy "fraud_reports_senior_family" on public.fraud_reports
  for all using (
    senior_id = public.current_profile_id()
    or exists (
      select 1 from public.family_connections fc
      where fc.senior_id = fraud_reports.senior_id
        and fc.family_id = public.current_profile_id()
    )
  );

create policy "med_schedules_senior_family" on public.medication_schedules
  for all using (
    senior_id = public.current_profile_id()
    or exists (
      select 1 from public.family_connections fc
      where fc.senior_id = medication_schedules.senior_id
        and fc.family_id = public.current_profile_id()
    )
  );

create policy "med_logs_senior_family" on public.medication_logs
  for all using (
    senior_id = public.current_profile_id()
    or exists (
      select 1 from public.family_connections fc
      where fc.senior_id = medication_logs.senior_id
        and fc.family_id = public.current_profile_id()
    )
  );

create policy "checkins_senior_family" on public.daily_checkins
  for all using (
    senior_id = public.current_profile_id()
    or exists (
      select 1 from public.family_connections fc
      where fc.senior_id = daily_checkins.senior_id
        and fc.family_id = public.current_profile_id()
    )
  );

create policy "fall_assessments_senior_family" on public.fall_assessments
  for all using (
    senior_id = public.current_profile_id()
    or exists (
      select 1 from public.family_connections fc
      where fc.senior_id = fall_assessments.senior_id
        and fc.family_id = public.current_profile_id()
    )
  );

create policy "home_safety_senior_family" on public.home_safety_assessments
  for all using (
    senior_id = public.current_profile_id()
    or exists (
      select 1 from public.family_connections fc
      where fc.senior_id = home_safety_assessments.senior_id
        and fc.family_id = public.current_profile_id()
    )
  );

create policy "notifications_role_access" on public.notification_logs
  for all using (
    senior_id = public.current_profile_id()
    or public.current_profile_role() = 'responder'
    or exists (
      select 1 from public.family_connections fc
      where fc.senior_id = notification_logs.senior_id
        and fc.family_id = public.current_profile_id()
    )
  );

-- Demo-mode anon access policies so preconfigured hackathon demo accounts work out of the box
-- (Remove or tighten these when deploying with per-user Supabase Auth passwords in production)
create policy "demo_anon_profiles" on public.profiles for all using (true) with check (true);
create policy "demo_anon_family_connections" on public.family_connections for all using (true) with check (true);
create policy "demo_anon_emergency_contacts" on public.emergency_contacts for all using (true) with check (true);
create policy "demo_anon_incidents" on public.emergency_incidents for all using (true) with check (true);
create policy "demo_anon_events" on public.emergency_events for all using (true) with check (true);
create policy "demo_anon_fraud" on public.fraud_reports for all using (true) with check (true);
create policy "demo_anon_med_sched" on public.medication_schedules for all using (true) with check (true);
create policy "demo_anon_med_logs" on public.medication_logs for all using (true) with check (true);
create policy "demo_anon_checkins" on public.daily_checkins for all using (true) with check (true);
create policy "demo_anon_fall" on public.fall_assessments for all using (true) with check (true);
create policy "demo_anon_home" on public.home_safety_assessments for all using (true) with check (true);
create policy "demo_anon_notifications" on public.notification_logs for all using (true) with check (true);

-- Enable Supabase Realtime on all live tables
alter publication supabase_realtime add table
  public.profiles,
  public.emergency_incidents,
  public.emergency_events,
  public.fraud_reports,
  public.medication_schedules,
  public.medication_logs,
  public.daily_checkins,
  public.fall_assessments,
  public.home_safety_assessments,
  public.notification_logs;

-- Seed Demo Accounts & Initial Baseline Data
insert into public.profiles (
  id, email, full_name, malayalam_name, role, phone, location_label,
  latitude, longitude, responder_available, responder_unit, medical_notes, gate_directions
) values
  (
    '11111111-1111-4111-8111-111111111111',
    'lakshmi.amma@thuna.demo',
    'Lakshmi Amma',
    'ലക്ഷ്മി അമ്മ',
    'senior',
    '+91 98470 11204',
    'Baker Junction, Kottayam, Kerala',
    9.5916,
    76.5222,
    false,
    null,
    'Hypertension (Amlodipine 5mg morning), mild osteoarthritis, allergic to Penicillin. Blood group O+.',
    'White wrought-iron gate opposite Baker Memorial lane. Spare key with Radha Teacher next door.'
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'rahul.nair@thuna.demo',
    'Rahul Nair',
    'രാഹുൽ നായർ',
    'family',
    '+971 50 482 9104',
    'Dubai Marina, UAE (Monitoring Kottayam)',
    null,
    null,
    false,
    null,
    null,
    null
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    'bindu.responder@thuna.demo',
    'Bindu M.',
    'ബിന്ദു എം.',
    'responder',
    '+91 94471 88320',
    'Kottayam East (400m from Baker Junction)',
    9.5944,
    76.5246,
    true,
    'Kudumbashree Ayalkoottam Rapid Care Unit #14',
    null,
    null
  )
on conflict (id) do nothing;

insert into public.family_connections (senior_id, family_id, relationship, is_primary)
values ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'Son', true)
on conflict (senior_id, family_id) do nothing;

insert into public.emergency_contacts (id, senior_id, name, relation, phone, priority_order) values
  ('44444444-4444-4444-8444-444444444401', '11111111-1111-4111-8111-111111111111', 'Rahul Nair', 'Son (Dubai)', '+971 50 482 9104', 1),
  ('44444444-4444-4444-8444-444444444402', '11111111-1111-4111-8111-111111111111', 'Radha Teacher', 'Next-Door Neighbour (50m)', '+91 98470 51209', 2),
  ('44444444-4444-4444-8444-444444444403', '11111111-1111-4111-8111-111111111111', 'Bindu M.', 'Kudumbashree Responder (400m)', '+91 94471 88320', 3),
  ('44444444-4444-4444-8444-444444444404', '11111111-1111-4111-8111-111111111111', '108 / Janmaithri Police', 'Emergency Services', '108 / 112', 4)
on conflict (id) do nothing;

insert into public.medication_schedules (id, senior_id, name, dosage, reminder_time, active) values
  ('55555555-5555-4555-8555-555555555501', '11111111-1111-4111-8111-111111111111', 'Amlodipine', '5 mg • 1 tablet after breakfast', '08:30', true),
  ('55555555-5555-4555-8555-555555555502', '11111111-1111-4111-8111-111111111111', 'Metformin', '500 mg • 1 tablet after dinner', '20:30', true)
on conflict (id) do nothing;
