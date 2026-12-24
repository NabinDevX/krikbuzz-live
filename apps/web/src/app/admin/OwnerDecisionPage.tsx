import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react'
import { api, type ApiError } from '../../lib/api/client'
import { ErrorState, PanelSkeleton } from '../../components/ui/StateViews'

export function OwnerDecisionPage() {
  const { token = '' } = useParams()
  const [searchParams] = useSearchParams()
  const requestedDecision = searchParams.get('decision')
  const selectedDecision =
    requestedDecision === 'accept' || requestedDecision === 'reject'
      ? requestedDecision
      : null
  const [busy, setBusy] = useState<'accept' | 'reject' | null>(null)
  const [outcome, setOutcome] = useState<'approved' | 'rejected' | null>(null)
  const [error, setError] = useState('')

  const requestQuery = useQuery<{
    status: string
    name: string
    email: string
  }>({
    queryKey: ['admin-decision', token],
    queryFn: () => api(`auth/admin/decision/${encodeURIComponent(token)}`),
    retry: false,
  })

  async function decide(decision: 'accept' | 'reject') {
    setBusy(decision)
    setError('')
    try {
      await api(`auth/admin/decision/${encodeURIComponent(token)}`, {
        decision,
        confirmed: true,
      })
      setOutcome(decision === 'accept' ? 'approved' : 'rejected')
    } catch (err) {
      setError((err as ApiError).message || 'Could not record decision.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="max-w-xl mx-auto my-8 match-card p-6 sm:p-8 space-y-5">
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-xl bg-primary-container text-secondary-container flex items-center justify-center shrink-0">
          <ShieldCheck className="w-6 h-6" aria-hidden="true" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">
            Owner Approval Review
          </h1>
          <p className="text-xs text-ink-muted">
            Explicit administrator privilege confirmation
          </p>
        </div>
      </div>

      {outcome ? (
        <div className="rounded-xl p-6 text-center space-y-3 bg-surface-low border border-border-subtle">
          {outcome === 'approved' ? (
            <CheckCircle2 className="w-12 h-12 mx-auto text-secondary" />
          ) : (
            <XCircle className="w-12 h-12 mx-auto text-error" />
          )}
          <h2 className="font-display text-xl font-bold text-ink">
            Request {outcome === 'approved' ? 'Approved' : 'Rejected'}
          </h2>
          <p className="text-sm text-ink-muted">
            {outcome === 'approved'
              ? 'The administrator account has been created and the applicant has been notified.'
              : 'The administrator access request was rejected and its credentials were revoked.'}
          </p>
          <Link
            to="/"
            className="inline-flex px-4 py-2 rounded-lg bg-primary-container text-white text-sm font-semibold hover:bg-primary"
          >
            Back to Match Centre
          </Link>
        </div>
      ) : requestQuery.isPending ? (
        <PanelSkeleton rows={3} />
      ) : requestQuery.isError ? (
        <ErrorState
          title="Request expired or unavailable"
          description="This approval link may have already been processed or passed its 24-hour expiration window."
        />
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl bg-surface-low border border-border-subtle p-4 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Applicant Details
            </p>
            <p className="text-lg font-bold text-ink">
              {requestQuery.data.name}
            </p>
            <p className="text-sm text-ink-muted">{requestQuery.data.email}</p>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              Approving grants permission to trigger deterministic match
              deliveries via the simulator API.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {selectedDecision ? (
              <>
                <p className="sm:col-span-2 text-sm text-ink-muted">
                  Confirm this{' '}
                  {selectedDecision === 'accept' ? 'approval' : 'rejection'}.
                  The request will not change until you confirm below.
                </p>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void decide(selectedDecision)}
                  className={`py-3 px-4 rounded-lg text-sm font-bold disabled:opacity-60 cursor-pointer ${
                    selectedDecision === 'accept'
                      ? 'bg-primary-container text-white hover:bg-primary'
                      : 'border border-error/40 bg-white text-error hover:bg-error-container/30'
                  }`}
                >
                  {busy === selectedDecision
                    ? selectedDecision === 'accept'
                      ? 'Approving…'
                      : 'Rejecting…'
                    : selectedDecision === 'accept'
                      ? 'Confirm approval'
                      : 'Confirm rejection'}
                </button>
                <Link
                  to={`/admin/decision/${encodeURIComponent(token)}`}
                  className="py-3 px-4 rounded-lg border border-border-subtle text-center text-sm font-semibold text-ink hover:bg-surface-low"
                >
                  Choose another action
                </Link>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void decide('accept')}
                  className="py-3 px-4 rounded-lg bg-primary-container text-white text-sm font-bold hover:bg-primary disabled:opacity-60 cursor-pointer"
                >
                  {busy === 'accept' ? 'Approving…' : 'Approve request'}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void decide('reject')}
                  className="py-3 px-4 rounded-lg border border-error/40 bg-white text-error text-sm font-bold hover:bg-error-container/30 disabled:opacity-60 cursor-pointer"
                >
                  {busy === 'reject' ? 'Rejecting…' : 'Reject request'}
                </button>
              </>
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs font-semibold text-error">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
