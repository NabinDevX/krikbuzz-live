import { sql } from '@krikbuzz/database'
import { overs, result, runRate, type Score } from '@krikbuzz/engine'
import type { intents } from '@krikbuzz/ai'

const unavailable =
  "I don't have enough recorded match data to answer that question."

export async function recordedAnswer(
  id: string,
  question: string,
  classification: { intent: (typeof intents)[number]; entity: string | null },
) {
  const { intent, entity } = classification
  return sql.begin(async (tx) => {
    await tx`set transaction isolation level repeatable read`
    const [match] =
      await tx`select seq,state,home,away from matches where id=${id}`
    if (!match) return null
    const state: Score = match.state
    const batting = state.innings % 2 === 1 ? match.home : match.away
    const bowling = state.innings % 2 === 1 ? match.away : match.home
    const stats = {
      score: state.runs + '/' + state.wickets,
      wickets: state.wickets,
      overs: overs(state.balls),
      rate: runRate(state.runs, state.balls).toFixed(2),
      extras: state.extras,
      partnership: state.partnership,
      boundaries: state.batters.reduce((total, b) => total + b.boundaries, 0),
    }
    let answer = unavailable
    if (intent in stats)
      answer = intent + ': ' + stats[intent as keyof typeof stats]
    if (intent === 'top' || intent === 'bowler') {
      const totals =
        intent === 'top'
          ? state.batters.map((b) => b.runs)
          : state.bowlers.map((b) => b.wickets)
      const best = Math.max(...totals)
      if (best > 0) {
        const [player] =
          await tx`select name from players where team_id=${intent === 'top' ? batting : bowling} and slot=${totals.indexOf(best)}`
        if (player)
          answer =
            player.name +
            ' with ' +
            best +
            (intent === 'top' ? ' runs.' : ' wickets.')
      }
    }
    if (
      (intent === 'batter_stats' || intent === 'bowler_stats') &&
      entity &&
      question.toLowerCase().includes(entity.toLowerCase())
    ) {
      const [player] =
        await tx`select slot,name from players where team_id=${intent === 'batter_stats' ? batting : bowling} and lower(name)=lower(${entity})`
      if (player) {
        const batter = state.batters[player.slot],
          bowler = state.bowlers[player.slot]
        if (intent === 'batter_stats' && batter)
          answer = `${player.name}: ${batter.runs} runs off ${batter.balls} balls.`
        if (intent === 'bowler_stats' && bowler)
          answer = `${player.name}: ${bowler.wickets} wickets for ${bowler.runs} runs in ${overs(bowler.balls)} overs.`
      }
    }
    if (intent === 'recent') {
      const rows =
        await tx`select event->>'outcome' as outcome from deliveries where match_id=${id} and innings=${state.innings} order by seq desc limit 6`
      if (rows.length)
        answer = rows
          .reverse()
          .map((row) => row.outcome)
          .join(', ')
    }
    if (intent === 'previous') {
      const [over] =
        await tx`select number,runs from overs where match_id=${id} and innings=${state.innings} and legal=6 order by number desc limit 1`
      if (over) answer = `Over ${over.number}: ${over.runs} runs.`
    }
    if (intent === 'result') {
      const [last] =
        await tx`select state from innings where match_id=${id} and number%2=0 and number<${state.innings} order by number desc limit 1`
      if (last) answer = result(last.state) ?? unavailable
    }
    return { answer, seq: match.seq }
  })
}
