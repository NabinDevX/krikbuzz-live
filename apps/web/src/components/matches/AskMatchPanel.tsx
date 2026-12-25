import { useRef, useState, type FormEvent } from 'react'
import { Bot, Mic, MicOff, Send, Sparkles } from 'lucide-react'
import { ask as askContract } from '@krikbuzz/contracts'
import { api, type ApiError } from '../../lib/api/client'

type QAItem = {
  id: number
  question: string
  answer: string
  seq: number
}

const SUGGESTIONS = [
  'What is the current score?',
  'Who is the top scorer?',
  'What happened in the last 6 balls?',
  'What is the current run rate?',
]

export function AskMatchPanel({
  matchId,
  compact = false,
}: {
  matchId: string
  compact?: boolean
}) {
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState<QAItem[]>([])
  const idCounter = useRef(0)

  const speechSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)

  async function submitQuestion(rawQuestion: string) {
    const trimmed = rawQuestion.trim()
    if (!trimmed) return
    setBusy(true)
    setError('')
    try {
      const payload = askContract.parse({ question: trimmed })
      const res = await api<{ answer: string; seq: number; provider: string }>(
        `matches/${encodeURIComponent(matchId)}/ask`,
        payload,
      )
      idCounter.current += 1
      setHistory((prev) => [
        {
          id: idCounter.current,
          question: trimmed,
          answer: res.answer,
          seq: res.seq,
        },
        ...prev,
      ])
      setQuestion('')
    } catch (err) {
      const apiErr = err as ApiError
      setError(
        apiErr.status === 503
          ? 'Match assistant is temporarily unavailable because its server-side AI providers are not responding. Please try again later.'
          : apiErr.message || 'Match assistant unavailable.',
      )
    } finally {
      setBusy(false)
    }
  }

  function handleForm(e: FormEvent) {
    e.preventDefault()
    void submitQuestion(question)
  }

  function toggleVoice() {
    if (!speechSupported) return
    const SpeechRec =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition
    if (!SpeechRec) return
    const rec = new SpeechRec()
    rec.lang = 'en-US'
    rec.interimResults = false
    rec.maxAlternatives = 1
    setListening(true)
    rec.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript ?? ''
      setListening(false)
      if (transcript) {
        setQuestion(transcript)
        void submitQuestion(transcript)
      }
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => setListening(false)
    rec.start()
  }

  return (
    <div className="match-card p-5 space-y-4">
      <div className="flex items-start gap-2.5">
        <span className="w-9 h-9 rounded-lg bg-primary-fixed text-on-primary-fixed flex items-center justify-center shrink-0">
          <Bot className="w-5 h-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg font-semibold text-ink leading-tight">
            Ask the Match
          </h2>
          <p className="text-xs text-ink-muted">
            Answers grounded strictly in authoritative PostgreSQL match
            snapshots.
          </p>
        </div>
      </div>

      <form onSubmit={handleForm} className="flex gap-2">
        <label
          htmlFor={`ask-input-${compact ? 'mini' : 'full'}`}
          className="sr-only"
        >
          Ask a question about this match
        </label>
        <input
          id={`ask-input-${compact ? 'mini' : 'full'}`}
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. Current run rate?"
          maxLength={500}
          required
          className="flex-1 min-w-0 rounded-lg border border-outline-variant bg-white px-3 py-2 text-sm text-ink placeholder:text-outline"
        />
        {speechSupported && !compact && (
          <button
            type="button"
            onClick={toggleVoice}
            aria-label={
              listening ? 'Listening for voice question' : 'Ask by voice'
            }
            className={`px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
              listening
                ? 'bg-wicket text-white border-wicket animate-pulse'
                : 'bg-white border-outline-variant text-primary hover:bg-surface-low'
            }`}
          >
            {listening ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>
        )}
        <button
          type="submit"
          disabled={busy || !question.trim()}
          className="px-4 py-2 rounded-lg bg-primary-container text-white text-sm font-semibold hover:bg-primary disabled:opacity-60 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          {compact ? (
            <span>{busy ? '…' : 'Ask'}</span>
          ) : (
            <>
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{busy ? 'Asking…' : 'Ask'}</span>
            </>
          )}
        </button>
      </form>

      {!compact && (
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => void submitQuestion(s)}
              className="text-xs font-medium px-3 py-1.5 rounded-full bg-surface-low border border-border-subtle text-ink-muted hover:border-primary/40 hover:text-primary transition-colors cursor-pointer"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="text-xs font-medium text-on-error-container bg-error-container/70 rounded-lg px-3 py-2"
        >
          {error}
        </p>
      )}

      {history.length > 0 && (
        <div className="space-y-2.5 max-h-90 overflow-y-auto">
          {(compact ? history.slice(0, 1) : history).map((item) => (
            <div
              key={item.id}
              className="rounded-xl bg-surface-low border border-border-subtle p-3.5 space-y-1.5"
            >
              <p className="text-xs font-semibold text-ink-muted">
                Q: {item.question}
              </p>
              <p className="text-sm font-medium text-ink flex items-start gap-2">
                <Sparkles
                  className="w-4 h-4 text-secondary shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{item.answer}</span>
              </p>
              <p className="text-[11px] text-outline tabular-nums">
                Grounded at delivery snapshot #{item.seq}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
