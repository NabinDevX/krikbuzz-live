create index jobs_deferred on jobs(match_id, available_at, seq)
  where status='failed';
