import { test, expect } from 'bun:test'
import {
  overs,
  startInnings,
  runRate,
  deliver,
  points,
  nextInnings,
  result,
} from '../../packages/engine/src/index'
test('notation and rate use legal balls', () => {
  expect([6, 8, 17].map(overs)).toEqual(['1.0', '1.2', '2.5'])
  expect(runRate(20, 8)).toBe(15)
  expect(runRate(2, 0)).toBe(0)
})
test('illegal first ball starts over and extras count towards prediction', () => {
  let state = startInnings()
  for (const outcome of [
    'wide',
    'no-ball',
    'bye',
    'leg-bye',
    'single',
    'four',
    'six',
  ] as const)
    state = deliver(state, outcome).state
  expect(state).toMatchObject({ runs: 15, balls: 5, extras: 4, started: true })
  expect(state.bowlers[0]).toMatchObject({ runs: 13, balls: 5 })
  expect(state.batters[0]).toMatchObject({
    runs: 1,
    fours: 0,
    sixes: 0,
    boundaries: 0,
  })
  expect(state.batters[1]).toMatchObject({
    runs: 10,
    fours: 1,
    sixes: 1,
    boundaries: 2,
  })
  const end = deliver(state, 'wicket')
  expect(end).toMatchObject({
    completeOver: true,
    overRuns: 15,
    state: { wickets: 1, started: false },
  })
  expect(startInnings().batters[0]?.runs).toBe(0)
})
test('chase and cycle', () => {
  const first = { ...startInnings(), runs: 5 }
  const chase = deliver(nextInnings(first), 'six')
  expect(chase.completeInnings).toBe(true)
  expect(result(chase.state)).toBe('Chasing team won by 10 wickets')
  expect(nextInnings(chase.state)).toMatchObject({ innings: 3, target: null })
})
test('adjacency and thresholds', () =>
  expect([5, 6, 10, 11].map((n) => points('0-5', n))).toEqual([10, 3, 3, 0]))
