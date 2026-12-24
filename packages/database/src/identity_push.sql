alter table users add column google_sub text unique;
alter table users alter column password_hash drop not null;
alter table users add constraint users_identity check(password_hash is not null or google_sub is not null);

create table wicket_subscriptions (
  match_id text references matches(id) on delete cascade,
  endpoint text not null,
  auth text not null,
  p256dh text not null,
  primary key(match_id,endpoint)
);
create table wicket_notifications (
  match_id text,
  seq integer,
  endpoint text,
  created_at timestamptz not null default clock_timestamp(),
  available_at timestamptz not null default clock_timestamp(),
  primary key(match_id,seq,endpoint),
  foreign key(match_id,endpoint) references wicket_subscriptions on delete cascade,
  foreign key(match_id,seq) references deliveries(match_id,seq)
);
