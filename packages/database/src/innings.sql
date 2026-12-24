create table innings(match_id text references matches,number integer not null check(number>0),cycle integer generated always as ((number-1)/2+1) stored,display_number integer generated always as ((number-1)%2+1) stored,state jsonb not null,primary key(match_id,number));
create table overs(match_id text,innings integer,number integer check(number between 1 and 20),runs integer not null check(runs>=0),legal integer not null check(legal between 0 and 6),primary key(match_id,innings,number),foreign key(match_id,innings) references innings);
insert into innings(match_id,number,state) select distinct on(match_id,innings) match_id,innings,event->'state' from deliveries order by match_id,innings,seq desc;
insert into overs select match_id,innings,over_no,sum((event->>'runs')::int),count(*) filter(where (event->>'isLegal')::boolean) from deliveries group by match_id,innings,over_no;
create index player_deliveries on deliveries(match_id,innings,(event->>'striker'));
create index user_predictions on predictions(user_id,id desc);
