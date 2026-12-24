export interface BatterStats {
  runs: number
  balls: number
  fours?: number
  sixes?: number
  boundaries: number
}

export interface BowlerStats {
  runs: number
  balls: number
  wickets: number
}

export interface MatchState {
  innings: number
  target: number | null
  runs: number
  wickets: number
  balls: number
  extras: number
  overRuns: number
  started: boolean
  striker: number
  partner: number
  partnership: number
  batters: BatterStats[]
  bowlers: BowlerStats[]
}

export interface MatchSummary {
  id: string
  seq: number
  state: MatchState
  home: string
  away: string
  simulated: boolean
}

export interface BallScore {
  runs: number
  wickets: number
  overs: string
}

export interface BallEvent {
  type: 'ball'
  matchId: string
  seq: number
  innings: number
  over: number
  runs: number
  outcome: string
  isLegal: boolean
  isWicket: boolean
  striker: number
  score: BallScore
  state: MatchState
}

export interface AnnotationEvent {
  type: 'commentary' | 'innings_summary'
  seq: number
  source: string
  text: string | string[]
}

export interface LeaderboardEntry {
  rank: number
  name: string
  points: number
  total: number
  correct: number
  accuracy: number
}

export interface ChatMessage {
  id: number | string
  name: string
  text: string
  created_at: string
}

export interface UserProfile {
  id: string
  name: string
  role: 'fan' | 'admin'
}

export interface PredictionRecord {
  match_id: string
  innings: number
  over_no: number
  bucket: '0-5' | '6-10' | '11+'
  status: string
  points: number | null
}

export type ConnectionStatus =
  'Connecting' | 'Connected' | 'Reconnecting' | 'Offline' | 'Disconnected'

export const MATCH_OUTCOMES = [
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

export type MatchOutcome = (typeof MATCH_OUTCOMES)[number]
