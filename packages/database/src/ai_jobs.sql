alter table jobs
  add column if not exists claimed_at timestamptz,
  add column if not exists available_at timestamptz not null default clock_timestamp();

create index if not exists jobs_recoverable
  on jobs(status, available_at, claimed_at);
