import type { MatchState } from '../api/models'

export function formatOvers(balls: number): string {
  const safeBalls = Math.max(0, Math.floor(balls || 0))
  return `${Math.floor(safeBalls / 6)}.${safeBalls % 6}`
}

export function calcRunRate(runs: number, balls: number): string {
  if (!balls || balls <= 0) return '0.00'
  return ((runs * 6) / balls).toFixed(2)
}

export function calcStrikeRate(runs: number, balls: number): string {
  if (!balls || balls <= 0) return '0.0'
  return ((runs * 100) / balls).toFixed(1)
}

export function calcEconomy(runs: number, balls: number): string {
  if (!balls || balls <= 0) return '0.00'
  return ((runs * 6) / balls).toFixed(2)
}

export function calcProjectedScore(state: MatchState): number | null {
  if (!state.balls || state.balls <= 0) return null
  return Math.round((state.runs * 120) / state.balls)
}

export function nextPredictionOver(state: MatchState): number {
  return Math.floor((state.balls || 0) / 6) + 1 + Number(Boolean(state.started))
}

export function getTeamInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'KR'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return (parts[0]![0]! + parts[1]![0]!).toUpperCase()
}

export function getOutcomeChipMeta(outcome: string): {
  label: string
  tone: 'neutral' | 'boundary' | 'wicket' | 'extra'
  ariaLabel: string
} {
  switch (outcome) {
    case 'dot':
      return { label: '0', tone: 'neutral', ariaLabel: 'Dot ball' }
    case 'single':
      return { label: '1', tone: 'neutral', ariaLabel: '1 run' }
    case 'double':
      return { label: '2', tone: 'neutral', ariaLabel: '2 runs' }
    case 'triple':
      return { label: '3', tone: 'neutral', ariaLabel: '3 runs' }
    case 'four':
      return { label: '4', tone: 'boundary', ariaLabel: 'Boundary four runs' }
    case 'six':
      return { label: '6', tone: 'boundary', ariaLabel: 'Six runs' }
    case 'wicket':
      return { label: 'W', tone: 'wicket', ariaLabel: 'Wicket' }
    case 'wide':
      return { label: 'WD', tone: 'extra', ariaLabel: 'Wide ball' }
    case 'no-ball':
      return { label: 'NB', tone: 'extra', ariaLabel: 'No ball' }
    case 'bye':
      return { label: 'B', tone: 'extra', ariaLabel: 'Bye' }
    case 'leg-bye':
      return { label: 'LB', tone: 'extra', ariaLabel: 'Leg bye' }
    default:
      return {
        label: outcome.slice(0, 2).toUpperCase(),
        tone: 'neutral',
        ariaLabel: outcome,
      }
  }
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000)
  if (diffSec < 10) return 'just now'
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function formatInningsLabel(innings: number): string {
  const display = ((Math.max(1, innings) - 1) % 2) + 1
  return display === 1 ? '1st Innings' : '2nd Innings'
}

export function formatOutcomeLabel(outcome: string): string {
  return outcome.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function getBattingTeamName(
  home: string,
  away: string,
  innings: number,
): { batting: string; bowling: string } {
  return innings % 2 === 1
    ? { batting: home, bowling: away }
    : { batting: away, bowling: home }
}

export function getMatchPhase(state: MatchState): string {
  if (state.balls === 0 && state.wickets === 0)
    return 'Pre-match / Start of Innings'
  const overNum = Math.floor(state.balls / 6) + 1
  if (state.balls >= 120 || state.wickets >= 10) return 'Innings Complete'
  if (overNum <= 6) return 'Powerplay'
  if (overNum <= 15) return 'Middle Overs'
  return 'Death Overs'
}
