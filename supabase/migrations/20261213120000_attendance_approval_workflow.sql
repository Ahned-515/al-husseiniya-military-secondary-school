alter table public.school_attendance
  add column if not exists approval_status text not null default 'pending',
  add column if not exists approved_by uuid references auth.users(id) on delete set null,
  add column if not exists approved_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='school_attendance_approval_status_check'
      and conrelid='public.school_attendance'::regclass
  ) then
    alter table public.school_attendance
      add constraint school_attendance_approval_status_check
      check (approval_status in ('pending','approved','rejected'));
  end if;
end $$;

create index if not exists school_attendance_date_approval_idx
  on public.school_attendance (attendance_date, approval_status);

alter policy "Students and linked guardians read attendance"
on public.school_attendance
using (
  approval_status = 'approved'
  and (
    student_id = (select auth.uid())
    or exists (
      select 1
      from public.guardian_student_links l
      where l.guardian_id = (select auth.uid())
        and l.student_id = school_attendance.student_id
        and l.status = 'approved'
    )
    or ((select auth.jwt())->'app_metadata'->>'role') = 'admin'
  )
);
