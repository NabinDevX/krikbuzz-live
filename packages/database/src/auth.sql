alter table users add column if not exists email_verified boolean not null default false;

create table if not exists administrator_requests(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  normalized_email text not null,
  password_hash text not null,
  status text not null default 'pending' check(status in ('pending','approved','rejected','expired')),
  verification_hash text,
  approval_token_hash text,
  expires_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  decided_at timestamptz,
  unique(normalized_email)
);

create index if not exists administrator_requests_status
  on administrator_requests(status, expires_at);
