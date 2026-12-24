import { useState, type FormEvent } from 'react'
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  MailCheck,
  Radio,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react'
import {
  login as loginContract,
  otp as otpContract,
  signup as signupContract,
} from '@krikbuzz/contracts'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { api, type ApiError } from '../../lib/api/client'
import { session } from '../../lib/auth/session'
import {
  getAuthenticatedPath,
  type AuthRedirectState,
} from '../../lib/auth/redirect'
import { BrandMark } from '../../components/ui/BrandMark'
import { ErrorState } from '../../components/ui/StateViews'

import { GoogleSignIn } from './GoogleSignIn'

export function AuthPage({ signup = false }: { signup?: boolean }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { setAuth } = session()
  const selectedRole = searchParams.get('intent') === 'admin' ? 'admin' : 'fan'

  const [step, setStep] = useState<'form' | 'verify'>('form')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{
    kind: 'success' | 'error' | 'info'
    text: string
  } | null>(null)

  async function signInWithGoogle(credential: string) {
    if (busy) return
    setBusy(true)
    setStatus(null)
    try {
      const { token, user } = await api(signup ? 'auth/signup' : 'auth/login', {
        provider: 'google',
        credential,
      })
      setAuth(token, user)
      navigate(
        getAuthenticatedPath(
          user.role,
          (location.state as AuthRedirectState | null)?.from,
        ),
      )
    } catch (error) {
      setStatus({
        kind: 'error',
        text: (error as ApiError).message || 'Google sign-in failed.',
      })
    } finally {
      setBusy(false)
    }
  }
  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault()
    if (signup && password !== confirmPassword) {
      setStatus({ kind: 'error', text: 'Passwords do not match.' })
      return
    }
    setBusy(true)
    setStatus(null)
    try {
      if (signup) {
        const payload = signupContract.parse({ email, password, name })
        const res = await api('auth/signup', payload)
        if (res?.token && res?.user) {
          setAuth(res.token, res.user)
          setStatus({ kind: 'success', text: `Signed in as ${res.user.name}` })
          navigate(
            getAuthenticatedPath(
              res.user.role,
              (location.state as AuthRedirectState | null)?.from,
            ),
          )
          return
        }
        setStep('verify')
        setStatus({
          kind: 'info',
          text: `A 6-digit verification code has been sent to ${email}. It expires in 5 minutes.`,
        })
      } else {
        const payload = loginContract.parse({ email, password })
        const res = await api('auth/login', payload)
        setAuth(res.token, res.user)
        setStatus({ kind: 'success', text: `Signed in as ${res.user.name}` })
        navigate(
          getAuthenticatedPath(
            res.user.role,
            (location.state as AuthRedirectState | null)?.from,
          ),
        )
      }
    } catch (err) {
      const apiErr = err as ApiError
      setStatus({
        kind: 'error',
        text:
          apiErr.message || 'Authentication failed. Please check your details.',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifySubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setStatus(null)
    try {
      const payload = otpContract.parse({ email, otp: otpCode.trim() })
      const res = await api('auth/signup/verify', payload)
      setAuth(res.token, res.user)
      setStatus({ kind: 'success', text: `Signed in as ${res.user.name}` })
      navigate(
        getAuthenticatedPath(
          res.user.role,
          (location.state as AuthRedirectState | null)?.from,
        ),
      )
    } catch (err) {
      const apiErr = err as ApiError
      setStatus({
        kind: 'error',
        text: apiErr.message || 'Invalid or expired verification code.',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleResendOtp() {
    setBusy(true)
    setStatus(null)
    try {
      await api('auth/signup/resend', { email: email.trim().toLowerCase() })
      setStatus({
        kind: 'info',
        text: 'A fresh 6-digit verification code has been sent.',
      })
    } catch (err) {
      setStatus({
        kind: 'error',
        text:
          (err as ApiError).message || 'Could not resend verification code.',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-5xl mx-auto my-2 sm:my-6">
      <Card className="match-card overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-sm">
        {/* Left Stadium Brand Panel */}
        <div className="lg:col-span-5 bg-primary-container text-white p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-8 on-dark">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary-container text-on-secondary-fixed text-[11px] font-bold uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-live-dot" />
              Live Stadium Telemetry
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight tracking-tight">
                Every ball, live and grounded.
              </h1>
              <p className="text-sm text-primary-fixed-dim leading-relaxed">
                Follow real-time deliveries, predict every over, climb the live
                fan leaderboard, and chat with AI-moderated commentary.
              </p>
            </div>

            <ul className="space-y-3.5 text-sm">
              <li className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-full bg-secondary-container/20 text-secondary-container flex items-center justify-center shrink-0">
                  <Radio className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-white">
                    Sub-second WebSocket feed
                  </p>
                  <p className="text-xs text-primary-fixed-dim">
                    Ordered replay with zero gaps or duplicates
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-full bg-secondary-container/20 text-secondary-container flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-white">
                    Over-by-over predictions
                  </p>
                  <p className="text-xs text-primary-fixed-dim">
                    Score 10 pts exact, 3 pts adjacent on live leaderboards
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-full bg-secondary-container/20 text-secondary-container flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-white">Grounded Match AI</p>
                  <p className="text-xs text-primary-fixed-dim">
                    AI-moderated chat and database-verified match Q&amp;A
                  </p>
                </div>
              </li>
            </ul>
          </div>

          <div className="hidden lg:flex items-center justify-between pt-5 border-t border-white/10 text-xs text-primary-fixed-dim">
            <span>Demo Match Live</span>
            <Link
              to="/matches/demo"
              className="font-bold text-secondary-container hover:underline"
            >
              Watch Coastal XI vs Hill XI →
            </Link>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 bg-white p-6 sm:p-8 lg:p-10 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div className="lg:hidden">
              <BrandMark compact />
            </div>
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 p-1 rounded-lg bg-surface-container border border-border-subtle w-full sm:w-auto sm:min-w-65"
            >
              <Link
                to={`/login${selectedRole === 'admin' ? '?intent=admin' : ''}`}
                role="tab"
                aria-selected={!signup}
                className={`text-center px-4 py-2 rounded-md text-xs sm:text-sm font-semibold transition-all ${
                  !signup
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-ink-muted hover:text-primary'
                }`}
              >
                Sign In
              </Link>
              <Link
                to={`/signup${selectedRole === 'admin' ? '?intent=admin' : ''}`}
                role="tab"
                aria-selected={signup}
                className={`text-center px-4 py-2 rounded-md text-xs sm:text-sm font-semibold transition-all ${
                  signup
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-ink-muted hover:text-primary'
                }`}
              >
                Create Account
              </Link>
            </div>
          </div>

          <div
            role="group"
            aria-label="Choose account type"
            className="grid grid-cols-2 gap-1 rounded-lg border border-border-subtle bg-surface-container p-1"
          >
            {(['fan', 'admin'] as const).map((role) => (
              <button
                key={role}
                type="button"
                aria-pressed={selectedRole === role}
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams)
                  if (role === 'fan') nextParams.delete('intent')
                  else nextParams.set('intent', role)
                  setSearchParams(nextParams, { replace: true })
                }}
                className={`rounded-md px-4 py-2 text-sm font-semibold capitalize transition-colors ${
                  selectedRole === role
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-ink-muted hover:text-primary'
                }`}
              >
                {role}
              </button>
            ))}
          </div>

          {signup && selectedRole === 'admin' ? (
            <section className="space-y-4 rounded-xl border border-secondary/25 bg-secondary-container/15 p-5">
              <div>
                <h2 className="font-display text-xl font-bold text-ink">
                  Request Admin Access
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Administrator access requires approval from the project owner.
                  Your request will be verified by email before it is sent for
                  approval.
                </p>
              </div>
              <Link
                to="/admin/request"
                className="inline-flex items-center justify-center rounded-lg bg-primary-container px-4 py-2.5 text-sm font-bold text-white hover:bg-primary"
              >
                Request Admin Access
              </Link>
            </section>
          ) : signup && step === 'verify' ? (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-xl bg-primary-fixed text-on-primary-fixed flex items-center justify-center shrink-0">
                  <MailCheck className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-2xl font-bold text-ink">
                    Verify your email
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Enter the 6-digit code sent to <strong>{email}</strong>.
                  </p>
                </div>
              </div>

              <form onSubmit={handleVerifySubmit} className="space-y-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-ink">
                    Verification code
                  </span>
                  <Input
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
                    className="w-full rounded-lg border border-outline-variant bg-white px-4 py-3 text-center text-xl font-bold tracking-[0.4em] text-ink tabular-nums"
                  />
                </label>

                <Button
                  type="submit"
                  disabled={busy || otpCode.length !== 6}
                  className="h-auto w-full py-3"
                >
                  {busy ? 'Verifying…' : 'Verify and create account'}
                </Button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleResendOtp()}
                  className="font-semibold text-primary hover:underline cursor-pointer"
                >
                  Resend verification code
                </button>
                <button
                  type="button"
                  onClick={() => setStep('form')}
                  className="text-ink-muted hover:text-primary cursor-pointer"
                >
                  Use a different email
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-ink">
                  {signup
                    ? 'Create fan account'
                    : selectedRole === 'admin'
                      ? 'Admin sign in'
                      : 'Fan sign in'}
                </h2>
                <p className="text-xs sm:text-sm text-ink-muted mt-1">
                  {signup
                    ? 'Join instantly. You can verify your email later in your profile.'
                    : selectedRole === 'admin'
                      ? 'Sign in with your approved administrator account.'
                      : 'Welcome back. Sign in to lock predictions and join fan chat.'}
                </p>
              </div>

              {selectedRole === 'fan' && (
                <GoogleSignIn onCredential={signInWithGoogle} />
              )}

              <form onSubmit={handleFormSubmit} className="space-y-4">
                {signup && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-ink">
                      Full name
                    </span>
                    <Input
                      name="name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your display name"
                      autoComplete="name"
                      required
                      maxLength={80}
                      className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-ink"
                    />
                  </label>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-ink">Email</span>
                  <Input
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                    className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-ink"
                  />
                </label>

                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink">
                      Password
                    </span>
                    {!signup && (
                      <Link
                        to="/forgot-password"
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Forgot password?
                      </Link>
                    )}
                  </div>
                  <div className="relative">
                    <Input
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        signup ? 'Minimum 8 characters' : 'Enter password'
                      }
                      autoComplete={
                        signup ? 'new-password' : 'current-password'
                      }
                      minLength={signup ? 8 : 1}
                      required
                      className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2.5 pr-11 text-sm text-ink"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-outline hover:text-primary cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </label>

                {signup && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-ink">
                      Confirm password
                    </span>
                    <Input
                      name="confirmPassword"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      minLength={8}
                      required
                      className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-ink"
                    />
                  </label>
                )}

                <Button
                  type="submit"
                  disabled={busy}
                  className="h-auto w-full py-3"
                >
                  {busy ? 'Working…' : signup ? 'Create account' : 'Sign in'}
                </Button>
              </form>
            </div>
          )}

          {location.state?.passwordSaved && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary-fixed/40 p-3 text-xs font-medium text-on-primary-fixed"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Password saved. Please sign in with your new password.
              </span>
            </div>
          )}
          {status && (
            <div
              role="status"
              aria-live="polite"
              className={`flex items-start gap-2.5 rounded-lg p-3 text-xs font-medium ${
                status.kind === 'success'
                  ? 'bg-primary-fixed/40 text-on-primary-fixed border border-primary/20'
                  : status.kind === 'info'
                    ? 'bg-surface-low text-ink border border-border-subtle'
                    : 'bg-error-container/75 text-on-error-container border border-error/25'
              }`}
            >
              {status.kind === 'success' ? (
                <CheckCircle2
                  className="w-4 h-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <KeyRound
                  className="w-4 h-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <span>{status.text}</span>
            </div>
          )}

          <div className="pt-4 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
            {!(signup && selectedRole === 'admin') && (
              <Link
                to="/admin/request"
                className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Request administrator access
              </Link>
            )}
            <Link to="/" className="hover:text-primary">
              Back to Home
            </Link>
          </div>
        </div>
      </Card>
    </div>
  )
}

export function PasswordRecoveryPage({
  mode,
}: {
  mode: 'forgot' | 'reset' | 'change' | 'set'
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const { token, signOut, role } = session()
  const [email, setEmail] = useState<string>(location.state?.email ?? '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [setupCodeSent, setSent] = useState(false)
  const sent = mode === 'reset' || (mode === 'set' && setupCodeSent)
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const accountQuery = useQuery<{ hasPassword: boolean }>({
    queryKey: ['me', token],
    queryFn: () => api('me', undefined, token),
    enabled: mode === 'change' && Boolean(token),
  })
  const requesting = mode !== 'change' && !sent
  const minLength = role === 'admin' ? 12 : 8
  const title = {
    forgot: 'Forgot password',
    reset: 'Reset password',
    change: 'Change password',
    set: 'Set password',
  }[mode]
  const field =
    'w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-ink'

  if (mode === 'change') {
    if (accountQuery.isPending)
      return (
        <p
          className="mx-auto my-8 max-w-md text-center text-sm text-ink-muted"
          role="status"
        >
          Checking your account password settings…
        </p>
      )
    if (accountQuery.isError)
      return (
        <div className="mx-auto my-8 max-w-md">
          <ErrorState
            title="Could not check your password settings"
            onRetry={() => void accountQuery.refetch()}
          />
        </div>
      )
    if (!accountQuery.data?.hasPassword)
      return <Navigate to="/set-password" replace />
  }

  async function handleResend() {
    if (!email.trim()) {
      setError('Enter your account email first to resend a code.')
      return
    }
    setResending(true)
    setError('')
    setNotice('')
    try {
      await api('auth/password/request', { email }, token)
      setNotice('If eligible, a fresh six-digit code has been sent.')
    } catch (err) {
      setError((err as Error).message || 'Could not resend code.')
    } finally {
      setResending(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setError('')
    setNotice('')
    setBusy(true)
    try {
      if (requesting) {
        await api('auth/password/request', { email }, token)
        if (mode === 'forgot') navigate('/reset-password', { state: { email } })
        else {
          setSent(true)
          setNotice('If eligible, check your inbox for a six-digit code.')
        }
        return
      }
      if (password !== data.get('confirmPassword')) {
        setError('Passwords do not match.')
        return
      }
      if (mode === 'change')
        await api(
          'auth/password/change',
          { currentPassword: data.get('currentPassword'), password },
          token,
        )
      else
        await api(
          'auth/password/reset',
          { email, otp: data.get('otp'), password },
          token,
        )
      signOut()
      navigate('/login', { replace: true, state: { passwordSaved: true } })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mx-auto my-8 max-w-md match-card space-y-5 p-6 sm:p-8">
      <div className="space-y-1.5">
        <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary-fixed text-on-primary-fixed">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="font-display text-2xl font-bold text-ink">{title}</h1>
        <p className="text-sm text-ink-muted" role="status">
          {requesting
            ? mode === 'set'
              ? 'Enter the email for your signed-in account to request a password setup code.'
              : 'Enter your account email to request a six-digit verification code.'
            : sent
              ? mode === 'set'
                ? 'Enter the six-digit code sent to your account email.'
                : 'If eligible, you’ll receive a code valid for five minutes. For Google-only accounts, sign in with Google first.'
              : 'Saving your new password signs you out on every device.'}
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4">
        {mode === 'change' ? (
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink">
              Current password
            </span>
            <Input
              className={field}
              type={showPassword ? 'text' : 'password'}
              name="currentPassword"
              autoComplete="current-password"
              required
            />
          </label>
        ) : (
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink">Email</span>
            <Input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              className={field}
            />
          </label>
        )}

        {sent && (
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink">
              Verification code
            </span>
            <Input
              name="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="000000"
              required
              className={`${field} text-center text-lg font-bold tracking-[0.35em] tabular-nums`}
            />
          </label>
        )}

        {!requesting && (
          <>
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">New password</span>
                <span className="text-ink-muted tabular-nums">
                  {password.length} / {minLength} chars
                </span>
              </div>
              <div className="relative">
                <Input
                  className={`${field} pr-11`}
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                  minLength={minLength}
                  maxLength={256}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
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
                    password.length >= minLength + 4
                      ? 'w-full bg-secondary'
                      : password.length >= minLength
                        ? 'w-2/3 bg-lime-accent'
                        : password.length > 0
                          ? 'w-1/3 bg-milestone'
                          : 'w-0'
                  }`}
                />
              </div>
            </label>
            <p className="text-xs text-ink-muted">
              Use at least 8 characters for fans or 12 for administrators.
            </p>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-ink">
                Confirm password
              </span>
              <Input
                className={field}
                type={showPassword ? 'text' : 'password'}
                name="confirmPassword"
                autoComplete="new-password"
                required
              />
            </label>
          </>
        )}

        {notice && (
          <p
            role="status"
            className="rounded-lg border border-primary/20 bg-primary-fixed/40 p-3 text-xs font-medium text-on-primary-fixed"
          >
            {notice}
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-error/25 bg-error-container/75 p-3 text-xs font-medium text-on-error-container"
          >
            {error}
          </p>
        )}

        <Button type="submit" disabled={busy} className="h-auto w-full py-3">
          {busy
            ? 'Please wait…'
            : requesting
              ? 'Request code'
              : 'Save password'}
        </Button>
      </form>

      {sent && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={resending}
            onClick={() => void handleResend()}
            className="cursor-pointer font-semibold text-primary hover:underline disabled:opacity-60"
          >
            {resending ? 'Sending…' : 'Resend verification code'}
          </button>
          <Link
            to={mode === 'set' ? '/account' : '/forgot-password'}
            className="text-ink-muted hover:text-primary hover:underline"
          >
            Start over
          </Link>
        </div>
      )}

      <Link
        to={token ? '/account' : '/login'}
        className="block text-center text-xs font-semibold text-primary hover:underline"
      >
        {token ? 'Back to account' : 'Return to Sign In'}
      </Link>
    </section>
  )
}
