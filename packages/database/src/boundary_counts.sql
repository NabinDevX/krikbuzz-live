-- Scoring locks the match first. Keep the ledger stable while repairing its projections.
lock table matches in share row exclusive mode;

-- Include the whole innings, even if its first few snapshots have no split
-- and a newer writer has already started counting from zero.
create temporary table boundary_history on commit drop as
with affected as (
  select distinct match_id, innings
  from deliveries
  where exists (
    select from jsonb_array_elements(event #> '{state,batters}') as b
    where (b->>'fours')::int + (b->>'sixes')::int
          is distinct from (b->>'boundaries')::int
  )
), running as (
  select d.match_id, d.innings, d.seq, b.slot, b.stats,
    count(*) filter (where d.event->>'outcome' = 'four'
                     and (d.event->>'striker')::int = b.slot - 1) over batter as fours,
    count(*) filter (where d.event->>'outcome' = 'six'
                     and (d.event->>'striker')::int = b.slot - 1) over batter as sixes
  from affected join deliveries d using (match_id, innings)
  cross join lateral jsonb_array_elements(d.event #> '{state,batters}')
    with ordinality as b(stats, slot)
  window batter as (partition by d.match_id, d.innings, b.slot order by d.seq)
)
select match_id, innings, seq,
  jsonb_agg(stats || jsonb_build_object('fours', fours, 'sixes', sixes) order by slot) as batters
from running group by match_id, innings, seq;

update deliveries d
set event = jsonb_set(d.event, '{state,batters}', h.batters)
from boundary_history h
where d.match_id = h.match_id and d.seq = h.seq;

update outbox o
set event = jsonb_set(o.event, '{state,batters}', h.batters)
from boundary_history h
where o.match_id = h.match_id and o.event->>'type' = 'ball'
  and o.event->>'seq' = h.seq::text;

with latest as (
  select distinct on (match_id, innings) match_id, innings, batters
  from boundary_history order by match_id, innings, seq desc
)
update innings i set state = jsonb_set(i.state, '{batters}', h.batters)
from latest h where i.match_id = h.match_id and i.number = h.innings;

-- At an innings transition the last delivery belongs to the previous innings.
update matches m set state = jsonb_set(m.state, '{batters}', h.batters)
from boundary_history h where m.id = h.match_id and m.seq = h.seq
  and (m.state->>'innings')::int = h.innings;

update matches m set state = jsonb_set(m.state, '{batters}', (
  select jsonb_agg('{"fours":0,"sixes":0}'::jsonb || stats order by slot)
  from jsonb_array_elements(m.state->'batters') with ordinality as b(stats, slot)
))
where not exists (
  select from deliveries d where d.match_id = m.id and d.innings = (m.state->>'innings')::int
);
