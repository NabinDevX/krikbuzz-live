import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  MailCheck,
  ShieldCheck,
  X,
} from 'lucide-react'
import { adminRequest, otp as otpContract } from '@krikbuzz/contracts'
import { api, type ApiError } from '../../lib/api/client'
import { session } from '../../lib/auth/session'

const PREVIEW_OUTCOMES = [
  { key: 'dot', label: 'dot' },
  { key: '1', label: '1' },
  { key: '2', label: '2' },
  { key: '3', label: '3' },
  { key: '4', label: '4' },
  { key: '6', label: '6' },
  { key: 'W', label: 'W' },
  { key: 'WD', label: 'WD' },
  { key: 'NB', label: 'NB' },
] as const

export function AdminRequestPage() {
  const role = session((state) => state.role)
  const [preview, setPreview] = useState('4')
  const [step, setStep] = useState<'form' | 'verify' | 'pending'>('form')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{
    kind: 'success' | 'error' | 'info'
    text: string
  } | null>(null)

  async function handleRequest(e: FormEvent) {
    e.preventDefault()
    if (password !== confirmPassword) {
      setMessage({ kind: 'error', text: 'Passwords do not match.' })
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      const payload = adminRequest.parse({ name, email, password })
      await api('auth/admin/request', payload)
      setStep('verify')
      setMessage({
        kind: 'info',
        text: `Verification code sent to ${payload.email}. It expires in 5 minutes.`,
      })
    } catch (err) {
      setMessage({
        kind: 'error',
        text:
          (err as ApiError).message ||
          'Could not submit administrator request.',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const payload = otpContract.parse({ email, otp: otpCode.trim() })
      await api('auth/admin/request/verify', payload)
      setStep('pending')
      setMessage({
        kind: 'success',
        text: 'Your verified request has been forwarded to the platform owner.',
      })
    } catch (err) {
      setMessage({
        kind: 'error',
        text: (err as ApiError).message || 'Invalid or expired OTP code.',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleResend() {
    setBusy(true)
    setMessage(null)
    try {
      await api('auth/admin/request/resend', {
        email: email.trim().toLowerCase(),
      })
      setMessage({ kind: 'info', text: 'A new verification code was sent.' })
    } catch (err) {
      setMessage({
        kind: 'error',
        text:
          (err as ApiError).message || 'Could not resend verification code.',
      })
    } finally {
      setBusy(false)
    }
  }

  const steps = [
    { id: 'form', label: '1. Request Form', short: '1. Request' },
    {
      id: 'verify',
      label: '2. Email OTP Verification',
      short: '2. OTP Verify',
    },
    { id: 'pending', label: '3. Owner Approval', short: '3. Approval' },
  ] as const

  const activeIdx = steps.findIndex((s) => s.id === step)

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-container text-secondary-container">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Administrator Access
          </h1>
          <p className="text-xs text-ink-muted sm:text-sm">
            Email OTP verification + explicit platform owner approval required
          </p>
        </div>
      </div>

      {/* Stepper */}
      <ol className="grid grid-cols-3 gap-2 sm:gap-3">
        {steps.map((s, idx) => {
          const done = idx < activeIdx
          const current = idx === activeIdx
          return (
            <li
              key={s.id}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-[11px] font-semibold sm:justify-start sm:gap-2 sm:px-3 sm:text-xs ${
                current
                  ? 'border-primary-container bg-primary-container text-white'
                  : done
                    ? 'border-primary/20 bg-primary-fixed/50 text-on-primary-fixed'
                    : 'border-border-subtle bg-white text-ink-muted'
              }`}
            >
              {done && <CheckCircle2 className="h-4 w-4 shrink-0" />}
              <span className="truncate sm:hidden">{s.short}</span>
              <span className="hidden truncate sm:inline">{s.label}</span>
            </li>
          )
        })}
      </ol>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="match-card space-y-5 p-6 sm:p-8 lg:col-span-7">
          {step === 'pending' ? (
            <div className="space-y-4 py-6 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary-container text-on-secondary-fixed">
                <Clock className="h-7 w-7" aria-hidden="true" />
              </span>
              <h2 className="font-display text-2xl font-bold text-ink">
                Pending Owner Approval
              </h2>
              <p className="mx-auto max-w-md text-sm text-ink-muted">
                Your email <strong>{email}</strong> is verified. The platform
                owner has received a 24-hour signed review link and you will be
                notified once a decision is made.
              </p>
              <Link
                to="/login"
                className="inline-flex rounded-lg bg-primary-container px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary"
              >
                Return to Sign In
              </Link>
            </div>
          ) : step === 'verify' ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-fixed text-on-primary-fixed">
                  <MailCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-xl font-bold text-ink">
                    Verify administrator email
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Enter the 6-digit code sent to <strong>{email}</strong>.
                  </p>
                </div>
              </div>
              <form onSubmit={handleVerify} className="space-y-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-ink">
                    Verification code
                  </span>
                  <input
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) =>
                      setOtpCode(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="000000"
                    required
                    className="w-full rounded-lg border border-outline-variant bg-white px-4 py-3 text-center text-xl font-bold tracking-[0.4em] tabular-nums"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy || otpCode.length !== 6}
                  className="w-full cursor-pointer rounded-lg bg-primary-container py-3 text-sm font-bold text-white hover:bg-primary disabled:opacity-60"
                >
                  {busy ? 'Submitting…' : 'Submit for owner approval'}
                </button>
              </form>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleResend()}
                className="cursor-pointer text-xs font-semibold text-primary hover:underline"
              >
                Resend verification code
              </button>
            </div>
          ) : (
            <form onSubmit={handleRequest} className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-bold text-ink">
                  Request Admin Credentials
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Complete your profile details to receive a one-time
                  verification code.
                </p>
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-ink">
                  Full Name
                </span>
                <input
                  name="name"
                  type="text"
                  placeholder="Your full name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2.5 text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-ink">
                  Work Email
                </span>
                <input
                  name="email"
                  type="email"
                  placeholder="name@krikbuzz.live"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2.5 text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">
                    Strong Password (12+ chars)
                  </span>
                  <span className="text-ink-muted tabular-nums">
                    {password.length} / 12 chars
                  </span>
                </div>
                <div className="relative">
                  <input
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Minimum 12 characters"
                    minLength={12}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2.5 pr-11 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? 'Hide password' : 'Show password'
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-outline hover:text-primary"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-high">
                  <div
                    className={`h-full transition-all ${
                      password.length >= 16
                        ? 'w-full bg-secondary'
                        : password.length >= 12
                          ? 'w-2/3 bg-lime-accent'
                          : password.length > 0
                            ? 'w-1/3 bg-milestone'
                            : 'w-0'
                    }`}
                  />
                </div>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-ink">
                  Confirm Password
                </span>
                <input
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  minLength={12}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2.5 text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full cursor-pointer rounded-lg bg-primary-container py-3 text-sm font-bold text-white hover:bg-primary disabled:opacity-60"
              >
                {busy ? 'Sending code…' : 'Request verification code →'}
              </button>
            </form>
          )}

          {message && (
            <p
              role="status"
              className={`rounded-lg p-3 text-xs font-medium ${
                message.kind === 'error'
                  ? 'bg-error-container/75 text-on-error-container'
                  : message.kind === 'success'
                    ? 'bg-primary-fixed/40 text-on-primary-fixed'
                    : 'border border-border-subtle bg-surface-low text-ink'
              }`}
            >
              {message.text}
            </p>
          )}
        </div>

        {/* Security Checklist + Mobile Owner Review Preview */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="space-y-4 rounded-2xl bg-primary-container p-6 text-white">
            <div className="flex items-center gap-2">
              <Lock
                className="h-5 w-5 text-secondary-container"
                aria-hidden="true"
              />
              <h3 className="font-display text-lg font-bold">
                How admin approval works
              </h3>
            </div>
            <ul className="space-y-3 text-xs text-primary-fixed-dim sm:text-sm">
              <li className="flex gap-2.5">
                <span className="font-bold text-secondary-container">01</span>
                <span>
                  Your email is verified via a single-use 6-digit OTP challenge.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-bold text-secondary-container">02</span>
                <span>
                  A 24-hour signed approval link is emailed to the platform
                  owner.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-bold text-secondary-container">03</span>
                <span>
                  The owner must explicitly confirm Approve or Reject before any
                  role is granted.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-bold text-secondary-container">04</span>
                <span>
                  No default or startup-seeded administrator credentials exist.
                </span>
              </li>
            </ul>
          </div>

          {/* Owner Review Preview Card (non-destructive; real approval uses /admin/decision/:token) */}
          <div className="match-card space-y-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-low px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-lime-accent" />
                Owner Review Preview
              </span>
              <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Signed Link
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-low p-3.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">
                  {name || 'Applicant name'}
                </p>
                <p className="truncate text-xs text-ink-muted">
                  {email || 'name@krikbuzz.live'}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-surface-high px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Pending
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary-container/50 py-2.5 text-xs font-bold text-white"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Approve
              </button>
              <button
                type="button"
                disabled
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-error/30 bg-white py-2.5 text-xs font-bold text-error/60"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Reject
              </button>
            </div>
            <p className="text-[11px] text-ink-muted">
              Preview only. Real approval and rejection happen exclusively via
              the platform owner’s 24-hour signed email link.
            </p>
          </div>
        </aside>
      </div>

      {/* Full-Width Simulator Control Preview (Stitch Admin Desktop reference) */}
      <section
        aria-label="Simulator Control Preview"
        className="match-card space-y-4 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-ink">
                Simulator Control Preview
              </h2>
              <span className="rounded-full bg-secondary-container px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-secondary-fixed">
                {role === 'admin' ? 'Live Console Ready' : 'Admin Only'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-ink-muted">
              Select a ball outcome to preview telemetry dispatch.
            </p>
          </div>
          <span className="text-xs font-semibold text-ink tabular-nums">
            Selected: <strong className="text-primary">{preview}</strong>
          </span>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Preview delivery outcome"
          >
            {PREVIEW_OUTCOMES.map(({ key, label }) => {
              const selected = key === preview
              const isWicket = key === 'W'
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPreview(key)}
                  className={`h-10 min-w-10 cursor-pointer rounded-full border px-3 text-xs font-bold tabular-nums transition-colors ${
                    selected
                      ? 'border-primary-container bg-secondary-container text-on-secondary-fixed ring-2 ring-primary-container'
                      : isWicket
                        ? 'border-wicket bg-wicket text-white hover:bg-error'
                        : 'border-outline-variant bg-white text-ink hover:border-primary/40'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>

          {role === 'admin' ? (
            <Link
              to="/admin#simulator-controls"
              className="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary-container px-5 py-2.5 text-sm font-bold text-white hover:bg-primary"
            >
              Open Live Simulator →
            </Link>
          ) : (
            <button
              type="button"
              disabled
              className="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary-container/50 px-5 py-2.5 text-sm font-bold text-white"
            >
              Commit Delivery (Admin Only)
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
