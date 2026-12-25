import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { MessageSquare, Send, ShieldAlert } from 'lucide-react'
import { chat as chatContract } from '@krikbuzz/contracts'
import { api, type ApiError } from '../../lib/api/client'
import { session } from '../../lib/auth/session'
import { formatRelativeTime } from '../../lib/utils/format'
import type { ChatMessage } from '../../lib/api/models'
import { EmptyState, ErrorState, PanelSkeleton } from '../ui/StateViews'

export function FanChatPanel({
  matchId,
  messages,
  isPending,
  isError,
  onRetry,
  onSent,
}: {
  matchId: string
  messages: ChatMessage[]
  isPending: boolean
  isError: boolean
  onRetry?: () => void
  onSent: () => void
}) {
  const { token, markExpired } = session()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'error' | 'warning' | 'success'
    text: string
  } | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!token) return
    setBusy(true)
    setStatusMessage(null)
    try {
      const payload = chatContract.parse({ text })
      await api(`matches/${encodeURIComponent(matchId)}/chat`, payload, token)
      setText('')
      setStatusMessage({ kind: 'success', text: 'Message posted.' })
      onSent()
    } catch (err) {
      const apiErr = err as ApiError
      if (apiErr.status === 401) markExpired()
      if (apiErr.status === 422) {
        setStatusMessage({
          kind: 'warning',
          text: 'Blocked by AI moderation: please keep chat respectful.',
        })
      } else if (apiErr.status === 429) {
        setStatusMessage({
          kind: 'warning',
          text: 'Rate limit reached (5 messages per 10 seconds). Please wait briefly.',
        })
      } else if (apiErr.status === 503) {
        setStatusMessage({
          kind: 'error',
          text: 'Chat moderation is temporarily unavailable. Messages cannot be posted until the server-side AI provider recovers.',
        })
      } else {
        setStatusMessage({
          kind: 'error',
          text: apiErr.message || 'Could not send message.',
        })
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="match-card overflow-hidden flex flex-col">
      <div className="px-5 py-4 border-b border-border-subtle flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-primary" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-ink">
            Fan Chat
          </h2>
        </div>
        <span className="text-[11px] font-semibold text-ink-muted">
          AI moderated · 5 msgs / 10s
        </span>
      </div>

      {/* Composer */}
      <div className="p-4 sm:p-5 border-b border-border-subtle bg-surface-low/60">
        {token ? (
          <form onSubmit={handleSubmit} className="space-y-2.5">
            <div className="flex gap-2">
              <label htmlFor="fan-chat-input" className="sr-only">
                Chat message
              </label>
              <input
                id="fan-chat-input"
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="React to the match…"
                maxLength={500}
                required
                className="flex-1 min-w-0 rounded-lg border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-outline"
              />
              <button
                type="submit"
                disabled={busy || !text.trim()}
                className="px-4 py-2.5 rounded-lg bg-primary-container text-white text-sm font-semibold hover:bg-primary disabled:opacity-60 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {busy ? 'Sending…' : 'Send'}
                </span>
              </button>
            </div>
            <div className="flex items-center justify-between text-[11px] text-ink-muted">
              <span>Respectful cricket banter only.</span>
              <span className="tabular-nums">{text.length}/500</span>
            </div>
            {statusMessage && (
              <div
                role="status"
                aria-live="polite"
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                  statusMessage.kind === 'warning'
                    ? 'bg-amber-50 text-amber-900 border border-amber-200'
                    : statusMessage.kind === 'error'
                      ? 'bg-error-container/70 text-on-error-container border border-error/20'
                      : 'bg-primary-fixed/40 text-on-primary-fixed'
                }`}
              >
                {statusMessage.kind === 'warning' && (
                  <ShieldAlert
                    className="w-4 h-4 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span>{statusMessage.text}</span>
              </div>
            )}
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted">
              Sign in to join the live match conversation.
            </p>
            <Link
              to="/login"
              className="px-4 py-2 rounded-lg bg-primary-container text-white text-xs font-semibold hover:bg-primary"
            >
              Sign In
            </Link>
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="p-4 sm:p-5 max-h-[460px] overflow-y-auto space-y-3">
        {isPending ? (
          <PanelSkeleton rows={4} />
        ) : isError ? (
          <ErrorState
            title="Chat unavailable"
            description="Could not load fan messages."
            onRetry={onRetry}
          />
        ) : messages.length === 0 ? (
          <EmptyState
            title="No messages yet"
            description="Be the first fan to drop a reaction for this match."
          />
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="rounded-xl bg-surface-low border border-border-subtle px-4 py-3 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-primary">{m.name}</span>
                <span className="text-[11px] text-outline tabular-nums">
                  {formatRelativeTime(m.created_at)}
                </span>
              </div>
              <p className="text-sm text-ink break-words">{m.text}</p>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
