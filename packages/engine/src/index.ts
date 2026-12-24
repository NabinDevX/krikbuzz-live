export const outcomes = [
  'dot',
  'single',
  'double',
  'triple',
  'four',
  'six',
  'wicket',
  'wide',
  'no-ball',
  'bye',
  'leg-bye',
] as const
export type Outcome = (typeof outcomes)[number]
export const buckets = ['0-5', '6-10', '11+'] as const
export type Bucket = (typeof buckets)[number]
export const bucket = (runs: number): Bucket =>
  buckets[runs <= 5 ? 0 : runs <= 10 ? 1 : 2]
export function points(prediction: Bucket, runs: number) {
  return [10, 3, 0][
    Math.abs(buckets.indexOf(prediction) - buckets.indexOf(bucket(runs)))
  ]!
}
export const overs = (balls: number) =>
  Math.floor(balls / 6) + '.' + (balls % 6)
export const runRate = (runs: number, balls: number) =>
  balls ? (runs * 6) / balls : 0
export function startInnings(innings = 1, target: number | null = null) {
  return {
    innings,
    target,
    runs: 0,
    wickets: 0,
    balls: 0,
    extras: 0,
    overRuns: 0,
    started: false,
    striker: 0,
    partner: 1,
    partnership: 0,
    batters: Array.from({ length: 11 }, () => ({
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      boundaries: 0,
    })),
    bowlers: Array.from({ length: 5 }, () => ({
      runs: 0,
      balls: 0,
      wickets: 0,
    })),
  }
}
export type Score = ReturnType<typeof startInnings>
export function deliver(previous: Score, outcome: Outcome) {
  if (!outcomes.includes(outcome)) throw Error('Invalid outcome')
  const state = structuredClone(previous)
  const batRuns =
    (
      { single: 1, double: 2, triple: 3, four: 4, six: 6 } as Partial<
        Record<Outcome, number>
      >
    )[outcome] ?? 0
  const extra = ['wide', 'no-ball', 'bye', 'leg-bye'].includes(outcome)
  const legal = outcome !== 'wide' && outcome !== 'no-ball'
  const wicket = outcome === 'wicket'
  const runs = batRuns + Number(extra)
  const over = Math.floor(state.balls / 6) + 1
  const batter = state.batters[state.striker]!
  const bowler = state.bowlers[(over - 1) % 5]!
  batter.runs += batRuns
  batter.balls += Number(outcome !== 'wide')
  batter.fours = (batter.fours ?? 0) + Number(outcome === 'four')
  batter.sixes = (batter.sixes ?? 0) + Number(outcome === 'six')
  batter.boundaries += Number(batRuns >= 4)
  bowler.runs += outcome === 'bye' || outcome === 'leg-bye' ? 0 : runs
  bowler.balls += Number(legal)
  bowler.wickets += Number(wicket)
  state.extras += Number(extra)
  state.balls += Number(legal)
  state.runs += runs
  state.wickets += Number(wicket)
  state.partnership = wicket ? 0 : state.partnership + runs
  if (wicket && state.wickets < 10) state.striker = state.wickets + 1
  if (legal && runs % 2)
    [state.striker, state.partner] = [state.partner, state.striker]
  const overRuns = state.overRuns + runs
  const completeOver = legal && state.balls % 6 === 0
  if (completeOver)
    [state.striker, state.partner] = [state.partner, state.striker]
  state.started = !completeOver
  state.overRuns = completeOver ? 0 : overRuns
  const completeInnings =
    state.wickets === 10 ||
    state.balls === 120 ||
    (state.target !== null && state.runs >= state.target)
  return {
    state,
    over,
    overRuns,
    completeOver,
    completeInnings,
    runs,
    isLegal: legal,
    isWicket: wicket,
    outcome,
  }
}
export function nextInnings(state: Score) {
  return startInnings(
    state.innings + 1,
    state.innings % 2 ? state.runs + 1 : null,
  )
}
export function result(state: Score) {
  if (state.target === null) return null
  if (state.runs >= state.target)
    return 'Chasing team won by ' + (10 - state.wickets) + ' wickets'
  return state.runs === state.target - 1
    ? 'Tie'
    : 'Defending team won by ' + (state.target - 1 - state.runs) + ' runs'
}
