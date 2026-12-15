-- ============================================================================
-- SISTEM ABSENSI SEKOLAH BERBASIS QR CODE
-- Skrip SQL Lengkap: Ekstensi, Tabel, Relasi, Indeks, Trigger, RLS, Storage, Realtime
-- Jalankan seluruh skrip ini di Supabase Dashboard -> SQL Editor
-- ============================================================================

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. TABEL UTAMA
-- ============================================================================

-- 1.1 Sekolah
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  npsn text unique,
  address text,
  phone text,
  timezone text not null default 'Asia/Jakarta'
    check (timezone in ('Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura')),
  jam_masuk time not null default '07:00:00',
  batas_terlambat time not null default '07:15:00',
  jam_pulang time not null default '15:00:00',
  toleransi_guru_menit integer not null default 10 check (toleransi_guru_menit between 0 and 60),
  wa_template_datang text not null default 'Yth. Orang Tua/Wali, ananda {nama} ({kelas}) telah {status} di {sekolah} pada {tanggal} pukul {jam}.',
  wa_template_terlambat text not null default 'Yth. Orang Tua/Wali, ananda {nama} ({kelas}) tercatat {status} di {sekolah} pada {tanggal} pukul {jam}.',
  wa_template_pulang text not null default 'Yth. Orang Tua/Wali, ananda {nama} ({kelas}) telah {status} dari {sekolah} pada {tanggal} pukul {jam}.',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1.2 Rahasia QR Dinamis Sekolah (Hanya diakses oleh server via SUPABASE_SERVICE_ROLE_KEY)
create table if not exists public.school_qr_secrets (
  school_id uuid primary key references public.schools(id) on delete cascade,
  qr_secret text not null default encode(gen_random_bytes(32), 'hex'),
  rotated_at timestamptz not null default now()
);

-- 1.3 Profil Pengguna (terhubung 1:1 dengan auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  role text not null check (role in ('developer', 'kepala_sekolah', 'guru', 'petugas_piket')),
  username text not null unique,
  email text not null unique,
  full_name text not null,
  nip text,
  phone text,
  avatar_url text,
  is_active boolean not null default true,
  must_change_password boolean not null default false,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_school_role_check check (
    (role = 'developer' and school_id is null) or
    (role <> 'developer')
  )
);

-- 1.4 Hari Libur Sekolah
create table if not exists public.holidays (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  holiday_date date not null,
  description text not null,
  created_at timestamptz not null default now(),
  unique (school_id, holiday_date)
);

-- 1.5 Kelas & QR Ruang Kelas
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  grade_level text,
  room_name text,
  qr_token text not null unique default encode(gen_random_bytes(24), 'hex'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (school_id, name)
);

-- 1.6 Mata Pelajaran
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  code text,
  name text not null,
  created_at timestamptz not null default now(),
  unique (school_id, name)
);

-- 1.7 Siswa & Token QR Kartu Acak
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete restrict,
  nis text not null,
  nisn text,
  full_name text not null,
  gender text check (gender in ('L', 'P')),
  photo_url text,
  parent_name text,
  parent_wa text,
  qr_token text not null unique default encode(gen_random_bytes(24), 'hex'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, nis)
);

-- 1.8 Jadwal Pelajaran
create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 1 and 7),
  period_number smallint not null default 1,
  start_time time not null,
  end_time time not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);

-- 1.9 Absensi Datang & Pulang Guru
create table if not exists public.teacher_attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  attendance_date date not null,
  check_in_at timestamptz,
  check_out_at timestamptz,
  status text not null default 'hadir' check (status in ('hadir', 'terlambat', 'izin', 'sakit', 'alpa')),
  notes text,
  created_at timestamptz not null default now(),
  unique (school_id, teacher_id, attendance_date)
);

-- 1.10 Absensi Datang, Terlambat, Pulang Siswa
create table if not exists public.student_attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  attendance_date date not null,
  check_in_at timestamptz,
  check_out_at timestamptz,
  check_in_status text check (check_in_status in ('hadir', 'terlambat')),
  scanned_in_by uuid references public.profiles(id) on delete set null,
  scanned_out_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (school_id, student_id, attendance_date)
);

-- 1.11 Sesi Guru Mengajar di Kelas (Scan QR Kelas)
create table if not exists public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  schedule_id uuid not null references public.schedules(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  session_date date not null,
  scanned_at timestamptz not null default now(),
  status text not null default 'hadir' check (status in ('hadir', 'terlambat')),
  notes text,
  unique (schedule_id, session_date)
);

-- 1.12 Absensi Siswa Per Jam Pelajaran di Kelas
create table if not exists public.class_student_attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_session_id uuid not null references public.class_sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  status text not null default 'hadir' check (status in ('hadir', 'alpa', 'sakit', 'izin')),
  notes text,
  updated_at timestamptz not null default now(),
  unique (class_session_id, student_id)
);

-- 1.13 Log Notifikasi WhatsApp Orang Tua
create table if not exists public.whatsapp_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid references public.students(id) on delete set null,
  student_attendance_id uuid references public.student_attendance(id) on delete set null,
  event_type text not null check (event_type in ('datang', 'terlambat', 'pulang')),
  recipient_phone text not null,
  message_body text not null,
  provider text not null,
  status text not null check (status in ('pending', 'sent', 'failed')),
  provider_response text,
  error_message text,
  attempts integer not null default 1,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

-- 1.14 Log Aktivitas Sistem
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_username text,
  actor_role text,
  action text not null,
  entity_type text,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. INDEKS PERFORMA
-- ============================================================================

create index if not exists idx_profiles_school_role on public.profiles(school_id, role);
create index if not exists idx_profiles_username_lower on public.profiles(lower(username));
create index if not exists idx_holidays_school_date on public.holidays(school_id, holiday_date);
create index if not exists idx_classes_school on public.classes(school_id);
create index if not exists idx_subjects_school on public.subjects(school_id);
create index if not exists idx_students_school_class on public.students(school_id, class_id);
create index if not exists idx_schedules_school_day on public.schedules(school_id, day_of_week, start_time);
create index if not exists idx_schedules_teacher on public.schedules(teacher_id, day_of_week);
create index if not exists idx_teacher_att_school_date on public.teacher_attendance(school_id, attendance_date);
create index if not exists idx_teacher_att_teacher_date on public.teacher_attendance(teacher_id, attendance_date);
create index if not exists idx_student_att_school_date on public.student_attendance(school_id, attendance_date);
create index if not exists idx_class_sessions_school_date on public.class_sessions(school_id, session_date);
create index if not exists idx_class_student_att_session on public.class_student_attendance(class_session_id);
create index if not exists idx_wa_logs_school_created on public.whatsapp_logs(school_id, created_at desc);
create index if not exists idx_activity_logs_school_created on public.activity_logs(school_id, created_at desc);

-- ============================================================================
-- 3. TRIGGER OTOMATIS & PROTEKSI KOLOM SENSITIF
-- ============================================================================

create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_schools_updated_at on public.schools;
create trigger trg_schools_updated_at
  before update on public.schools
  for each row execute function public.update_updated_at_column();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.update_updated_at_column();

drop trigger if exists trg_students_updated_at on public.students;
create trigger trg_students_updated_at
  before update on public.students
  for each row execute function public.update_updated_at_column();

drop trigger if exists trg_class_student_att_updated_at on public.class_student_attendance;
create trigger trg_class_student_att_updated_at
  before update on public.class_student_attendance
  for each row execute function public.update_updated_at_column();

-- Otomatis membuat secret QR saat sekolah baru dibuat
create or replace function public.create_school_qr_secret()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.school_qr_secrets (school_id)
  values (new.id)
  on conflict (school_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_create_school_qr_secret on public.schools;
create trigger trg_create_school_qr_secret
  after insert on public.schools
  for each row execute function public.create_school_qr_secret();

-- ============================================================================
-- 4. FUNGSI HELPER HAK AKSES (RLS)
-- ============================================================================

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid()
    and is_active = true
  limit 1;
$$;

create or replace function public.current_user_school_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select school_id
  from public.profiles
  where id = auth.uid()
    and is_active = true
  limit 1;
$$;

create or replace function public.is_developer()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'developer', false);
$$;

create or replace function public.is_kepala_sekolah(target_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.current_user_role() = 'kepala_sekolah'
    and public.current_user_school_id() = target_school_id,
    false
  );
$$;

create or replace function public.belongs_to_school(target_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_developer() or (
    public.current_user_school_id() is not null
    and public.current_user_school_id() = target_school_id
  );
$$;

-- Mencegah eskalasi hak akses pada tabel profiles
create or replace function public.protect_profile_sensitive_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_role text;
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  caller_role := public.current_user_role();

  if caller_role = 'developer' then
    return new;
  end if;

  -- Pengguna selain developer tidak boleh mengubah role, school_id, username, atau email
  if new.role is distinct from old.role then
    raise exception 'Tidak diizinkan mengubah peran pengguna.';
  end if;
  if new.school_id is distinct from old.school_id then
    raise exception 'Tidak diizinkan memindahkan sekolah pengguna.';
  end if;
  if new.username is distinct from old.username or new.email is distinct from old.email then
    raise exception 'Tidak diizinkan mengubah username atau email secara langsung.';
  end if;

  -- Hanya kepala_sekolah yang boleh menonaktifkan akun guru/petugas_piket di sekolahnya
  if new.is_active is distinct from old.is_active then
    if not (
      caller_role = 'kepala_sekolah'
      and old.school_id = public.current_user_school_id()
      and old.role in ('guru', 'petugas_piket')
    ) then
      raise exception 'Tidak diizinkan mengubah status aktif akun ini.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_profile_columns on public.profiles;
create trigger trg_protect_profile_columns
  before update on public.profiles
  for each row execute function public.protect_profile_sensitive_columns();

-- ============================================================================
-- 5. AKTIFKAN ROW LEVEL SECURITY (RLS) & KEBIJAKAN PER TABEL
-- ============================================================================

alter table public.schools enable row level security;
alter table public.school_qr_secrets enable row level security;
alter table public.profiles enable row level security;
alter table public.holidays enable row level security;
alter table public.classes enable row level security;
alter table public.subjects enable row level security;
alter table public.students enable row level security;
alter table public.schedules enable row level security;
alter table public.teacher_attendance enable row level security;
alter table public.student_attendance enable row level security;
alter table public.class_sessions enable row level security;
alter table public.class_student_attendance enable row level security;
alter table public.whatsapp_logs enable row level security;
alter table public.activity_logs enable row level security;

-- schools
drop policy if exists "schools_select" on public.schools;
create policy "schools_select" on public.schools
  for select to authenticated
  using (public.belongs_to_school(id));

drop policy if exists "schools_developer_all" on public.schools;
create policy "schools_developer_all" on public.schools
  for all to authenticated
  using (public.is_developer())
  with check (public.is_developer());

drop policy if exists "schools_kepala_update" on public.schools;
create policy "schools_kepala_update" on public.schools
  for update to authenticated
  using (public.is_kepala_sekolah(id))
  with check (public.is_kepala_sekolah(id));

-- school_qr_secrets: tidak ada policy untuk authenticated/anon -> hanya service_role

-- profiles
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or public.is_developer()
    or (school_id is not null and school_id = public.current_user_school_id())
  );

drop policy if exists "profiles_developer_all" on public.profiles;
create policy "profiles_developer_all" on public.profiles
  for all to authenticated
  using (public.is_developer())
  with check (public.is_developer());

drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "profiles_kepala_manage_staff" on public.profiles;
create policy "profiles_kepala_manage_staff" on public.profiles
  for update to authenticated
  using (
    public.is_kepala_sekolah(school_id)
    and role in ('guru', 'petugas_piket')
  )
  with check (
    public.is_kepala_sekolah(school_id)
    and role in ('guru', 'petugas_piket')
  );

-- holidays
drop policy if exists "holidays_select" on public.holidays;
create policy "holidays_select" on public.holidays
  for select to authenticated
  using (public.belongs_to_school(school_id));

drop policy if exists "holidays_manage" on public.holidays;
create policy "holidays_manage" on public.holidays
  for all to authenticated
  using (public.is_developer() or public.is_kepala_sekolah(school_id))
  with check (public.is_developer() or public.is_kepala_sekolah(school_id));

-- classes
drop policy if exists "classes_select" on public.classes;
create policy "classes_select" on public.classes
  for select to authenticated
  using (public.belongs_to_school(school_id));

drop policy if exists "classes_manage" on public.classes;
create policy "classes_manage" on public.classes
  for all to authenticated
  using (public.is_developer() or public.is_kepala_sekolah(school_id))
  with check (public.is_developer() or public.is_kepala_sekolah(school_id));

-- subjects
drop policy if exists "subjects_select" on public.subjects;
create policy "subjects_select" on public.subjects
  for select to authenticated
  using (public.belongs_to_school(school_id));

drop policy if exists "subjects_manage" on public.subjects;
create policy "subjects_manage" on public.subjects
  for all to authenticated
  using (public.is_developer() or public.is_kepala_sekolah(school_id))
  with check (public.is_developer() or public.is_kepala_sekolah(school_id));

-- students
drop policy if exists "students_select" on public.students;
create policy "students_select" on public.students
  for select to authenticated
  using (public.belongs_to_school(school_id));

drop policy if exists "students_manage" on public.students;
create policy "students_manage" on public.students
  for all to authenticated
  using (public.is_developer() or public.is_kepala_sekolah(school_id))
  with check (public.is_developer() or public.is_kepala_sekolah(school_id));

-- schedules
drop policy if exists "schedules_select" on public.schedules;
create policy "schedules_select" on public.schedules
  for select to authenticated
  using (public.belongs_to_school(school_id));

drop policy if exists "schedules_manage" on public.schedules;
create policy "schedules_manage" on public.schedules
  for all to authenticated
  using (public.is_developer() or public.is_kepala_sekolah(school_id))
  with check (public.is_developer() or public.is_kepala_sekolah(school_id));

-- teacher_attendance (mutasi absensi dilakukan via endpoint server tervalidasi)
drop policy if exists "teacher_attendance_select" on public.teacher_attendance;
create policy "teacher_attendance_select" on public.teacher_attendance
  for select to authenticated
  using (
    public.is_developer()
    or public.is_kepala_sekolah(school_id)
    or (teacher_id = auth.uid() and school_id = public.current_user_school_id())
  );

drop policy if exists "teacher_attendance_admin_manage" on public.teacher_attendance;
create policy "teacher_attendance_admin_manage" on public.teacher_attendance
  for all to authenticated
  using (public.is_developer() or public.is_kepala_sekolah(school_id))
  with check (public.is_developer() or public.is_kepala_sekolah(school_id));

-- student_attendance (mutasi absensi dilakukan via endpoint server tervalidasi)
drop policy if exists "student_attendance_select" on public.student_attendance;
create policy "student_attendance_select" on public.student_attendance
  for select to authenticated
  using (public.belongs_to_school(school_id));

drop policy if exists "student_attendance_admin_manage" on public.student_attendance;
create policy "student_attendance_admin_manage" on public.student_attendance
  for all to authenticated
  using (public.is_developer() or public.is_kepala_sekolah(school_id))
  with check (public.is_developer() or public.is_kepala_sekolah(school_id));

-- class_sessions
drop policy if exists "class_sessions_select" on public.class_sessions;
create policy "class_sessions_select" on public.class_sessions
  for select to authenticated
  using (public.belongs_to_school(school_id));

drop policy if exists "class_sessions_admin_manage" on public.class_sessions;
create policy "class_sessions_admin_manage" on public.class_sessions
  for all to authenticated
  using (public.is_developer() or public.is_kepala_sekolah(school_id))
  with check (public.is_developer() or public.is_kepala_sekolah(school_id));

-- class_student_attendance
drop policy if exists "class_student_att_select" on public.class_student_attendance;
create policy "class_student_att_select" on public.class_student_attendance
  for select to authenticated
  using (public.belongs_to_school(school_id));

drop policy if exists "class_student_att_teacher_write" on public.class_student_attendance;
create policy "class_student_att_teacher_write" on public.class_student_attendance
  for all to authenticated
  using (
    public.is_developer()
    or public.is_kepala_sekolah(school_id)
    or exists (
      select 1 from public.class_sessions cs
      where cs.id = class_session_id
        and cs.teacher_id = auth.uid()
        and cs.school_id = public.current_user_school_id()
    )
  )
  with check (
    public.is_developer()
    or public.is_kepala_sekolah(school_id)
    or exists (
      select 1 from public.class_sessions cs
      where cs.id = class_session_id
        and cs.teacher_id = auth.uid()
        and cs.school_id = public.current_user_school_id()
    )
  );

-- whatsapp_logs
drop policy if exists "whatsapp_logs_select" on public.whatsapp_logs;
create policy "whatsapp_logs_select" on public.whatsapp_logs
  for select to authenticated
  using (public.is_developer() or public.is_kepala_sekolah(school_id));

-- activity_logs
drop policy if exists "activity_logs_select" on public.activity_logs;
create policy "activity_logs_select" on public.activity_logs
  for select to authenticated
  using (
    public.is_developer()
    or public.is_kepala_sekolah(school_id)
    or actor_id = auth.uid()
  );

-- ============================================================================
-- 6. STORAGE BUCKET UNTUK FOTO SISWA
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('student-photos', 'student-photos', false)
on conflict (id) do nothing;

drop policy if exists "student_photos_select" on storage.objects;
create policy "student_photos_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'student-photos'
    and (
      public.is_developer()
      or (storage.foldername(name))[1] = public.current_user_school_id()::text
    )
  );

drop policy if exists "student_photos_insert" on storage.objects;
create policy "student_photos_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'student-photos'
    and (
      public.is_developer()
      or (
        public.current_user_role() = 'kepala_sekolah'
        and (storage.foldername(name))[1] = public.current_user_school_id()::text
      )
    )
  );

drop policy if exists "student_photos_delete" on storage.objects;
create policy "student_photos_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'student-photos'
    and (
      public.is_developer()
      or (
        public.current_user_role() = 'kepala_sekolah'
        and (storage.foldername(name))[1] = public.current_user_school_id()::text
      )
    )
  );

-- ============================================================================
-- 7. REALTIME PUBLICATION
-- ============================================================================

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'class_sessions'
  ) then
    alter publication supabase_realtime add table public.class_sessions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'student_attendance'
  ) then
    alter publication supabase_realtime add table public.student_attendance;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'teacher_attendance'
  ) then
    alter publication supabase_realtime add table public.teacher_attendance;
  end if;
end $$;

-- ============================================================================
-- 8. SETUP AKUN DEVELOPER PERTAMA (ian.bandaesse24@gmail.com)
-- ============================================================================
-- CATATAN KEAMANAN: Demi keamanan, kata sandi tidak pernah ditulis di dalam skrip.
--
-- CARA A (Disarankan - via Supabase Auth Dashboard atau Form Aktivasi di Aplikasi):
-- 1. Buka Supabase Dashboard -> Authentication -> Users -> Add user -> Create new user
-- 2. Isi Email: ian.bandaesse24@gmail.com, masukkan kata sandi awal Anda, lalu
--    centang "Auto Confirm User".
-- 3. Jalankan query sinkronisasi di bawah (sudah aktif otomatis).
--
-- CARA B (Langsung via SQL Editor - ganti placeholder password terlebih dahulu):
-- Hapus tanda komentar (--) pada blok do $$ ... end $$; di bawah lalu ganti
-- 'GANTI_PASSWORD_AWAL_MIN_6_KARAKTER' dengan kata sandi awal pilihan Anda.
--
-- do $$
-- declare
--   new_uid uuid := gen_random_uuid();
--   initial_pw text := 'GANTI_PASSWORD_AWAL_MIN_6_KARAKTER';
-- begin
--   if not exists (select 1 from auth.users where lower(email) = 'ian.bandaesse24@gmail.com') then
--     insert into auth.users (
--       instance_id, id, aud, role, email, encrypted_password,
--       email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
--       created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token
--     ) values (
--       '00000000-0000-0000-0000-000000000000',
--       new_uid,
--       'authenticated',
--       'authenticated',
--       'ian.bandaesse24@gmail.com',
--       crypt(initial_pw, gen_salt('bf')),
--       now(),
--       '{"provider":"email","providers":["email"]}'::jsonb,
--       '{"full_name":"Developer Utama"}'::jsonb,
--       now(), now(), '', '', '', ''
--     );
--
--     insert into auth.identities (
--       id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
--     ) values (
--       gen_random_uuid(),
--       new_uid,
--       new_uid::text,
--       jsonb_build_object('sub', new_uid::text, 'email', 'ian.bandaesse24@gmail.com'),
--       'email',
--       now(), now(), now()
--     );
--   end if;
-- end $$;

-- Tautkan user ian.bandaesse24@gmail.com dari auth.users ke public.profiles
insert into public.profiles (id, school_id, role, username, email, full_name, is_active, must_change_password)
select
  id,
  null,
  'developer',
  'ian.bandaesse24@gmail.com',
  lower(email),
  'Developer Utama',
  true,
  true
from auth.users
where lower(email) = 'ian.bandaesse24@gmail.com'
on conflict (id) do update set
  role = 'developer',
  username = 'ian.bandaesse24@gmail.com',
  is_active = true;
