alter table users add column auth_version integer not null default 0;
create index jobs_active_by_kind on jobs(match_id, kind, seq)
  where status in ('pending', 'processing');
