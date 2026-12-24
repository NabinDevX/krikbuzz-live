import { sql } from '@krikbuzz/database'

// Reopen a small backlog only after a successful provider call. Keep attempt
// counts so repeated failures go back to cooldown after a single attempt.
export async function recoverAnnotations(matchId: string) {
  return sql`with due as (
   select match_id,seq,kind from jobs
   where match_id=${matchId} and status='failed' and available_at<=now()
   order by available_at,seq limit 4 for update skip locked
 )
 update jobs j set status='pending',claimed_at=null,available_at=now()
 from due where (j.match_id,j.seq,j.kind)=(due.match_id,due.seq,due.kind)
 returning j.seq,j.kind`
}
