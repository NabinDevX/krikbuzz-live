import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { NotFoundPage, UnauthorizedState } from '../components/ui/StateViews'
import { Skeleton } from '../components/ui/skeleton'
import {
  AdminLayout,
  FanLayout,
  GuestOnly,
  LegacyMatchesRedirect,
  PublicLayout,
  RequireAuthentication,
  RequireRole,
  RoleAwareLayout,
} from './RoleLayouts'
import { AdminDashboardPage } from './admin/AdminDashboardPage'
import { AdminRequestPage } from './admin/AdminRequestPage'
import { OwnerDecisionPage } from './admin/OwnerDecisionPage'
import { ProfilePage } from './account/ProfilePage'
import { SessionGate } from './SessionGate'
import { HomePage } from './fan/HomePage'
import { MatchCentrePage } from './fan/MatchCentrePage'

const LandingPage = lazy(async () => {
  const module = await import('./LandingPage')
  return { default: module.LandingPage }
})
const AuthPage = lazy(async () => {
  const module = await import('./account/AuthPage')
  return { default: module.AuthPage }
})
const PasswordRecoveryPage = lazy(async () => {
  const module = await import('./account/AuthPage')
  return { default: module.PasswordRecoveryPage }
})

function LandingPageSkeleton() {
  return (
    <div
      aria-label="Loading landing page"
      aria-busy="true"
      className="space-y-6"
    >
      <Skeleton className="h-96 rounded-3xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-48 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}

function AuthPageSkeleton() {
  return (
    <div
      aria-label="Loading authentication page"
      aria-busy="true"
      className="mx-auto grid min-h-96 max-w-5xl gap-6 lg:grid-cols-2"
    >
      <Skeleton className="min-h-64 rounded-2xl" />
      <Skeleton className="min-h-96 rounded-2xl" />
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<SessionGate />}>
        <Route element={<GuestOnly />}>
          <Route element={<PublicLayout />}>
            <Route
              path="/"
              element={
                <Suspense fallback={<LandingPageSkeleton />}>
                  <LandingPage />
                </Suspense>
              }
            />
            <Route
              path="/login"
              element={
                <Suspense fallback={<AuthPageSkeleton />}>
                  <AuthPage />
                </Suspense>
              }
            />
            <Route
              path="/signup"
              element={
                <Suspense fallback={<AuthPageSkeleton />}>
                  <AuthPage signup />
                </Suspense>
              }
            />
            <Route
              path="/forgot-password"
              element={
                <Suspense fallback={<AuthPageSkeleton />}>
                  <PasswordRecoveryPage mode="forgot" />
                </Suspense>
              }
            />
            <Route
              path="/reset-password"
              element={
                <Suspense fallback={<AuthPageSkeleton />}>
                  <PasswordRecoveryPage key="reset" mode="reset" />
                </Suspense>
              }
            />
          </Route>
        </Route>

        <Route element={<RequireRole role="fan" />}>
          <Route element={<FanLayout />}>
            <Route path="/fan/" element={<HomePage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>
        </Route>

        <Route element={<RequireRole role="admin" />}>
          <Route element={<AdminLayout />}>
            <Route path="/admin" element={<AdminDashboardPage />} />
          </Route>
        </Route>

        <Route element={<RequireAuthentication />}>
          <Route element={<RoleAwareLayout />}>
            <Route
              path="/set-password"
              element={
                <Suspense fallback={<AuthPageSkeleton />}>
                  <PasswordRecoveryPage mode="set" />
                </Suspense>
              }
            />
            <Route path="/account" element={<ProfilePage />} />
            <Route
              path="/change-password"
              element={
                <Suspense fallback={<AuthPageSkeleton />}>
                  <PasswordRecoveryPage mode="change" />
                </Suspense>
              }
            />
          </Route>
        </Route>

        <Route element={<RoleAwareLayout />}>
          <Route path="/matches/:id" element={<MatchCentrePage />} />
          <Route path="/matches/:id/:tab" element={<MatchCentrePage />} />
          <Route path="/admin/request" element={<AdminRequestPage />} />
          <Route
            path="/admin/decision/:token"
            element={<OwnerDecisionPage />}
          />
          <Route path="/unauthorized" element={<UnauthorizedState />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route path="/matches" element={<LegacyMatchesRedirect />} />
      </Route>
    </Routes>
  )
}
