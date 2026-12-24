import { useState, type ReactNode } from 'react'
import {
  BarChart3,
  Bot,
  LogOut,
  Menu,
  MessageCircle,
  Play,
  Radio,
  ShieldCheck,
  Target,
  Trophy,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { SessionExpiredBanner } from '../components/ui/StateViews'
import { BrandMark } from '../components/ui/BrandMark'
import { session } from '../lib/auth/session'
import {
  getAuthenticatedPath,
  type AuthRedirectState,
} from '../lib/auth/redirect'

interface NavigationItem {
  label: string
  to: string
  icon?: LucideIcon
  anchor?: boolean
}

const publicNavigation: NavigationItem[] = [
  { label: 'Features', to: '/#features', anchor: true },
  { label: 'How It Works', to: '/#how-it-works', anchor: true },
  { label: 'About', to: '/#about', anchor: true },
]

const fanNavigation: NavigationItem[] = [
  { label: 'Live Matches', to: '/fan/', icon: Radio },
  { label: 'My Predictions', to: '/profile', icon: Target },
  {
    label: 'Leaderboard',
    to: '/matches/demo/leaderboard',
    icon: BarChart3,
  },
  { label: 'Fan Chat', to: '/matches/demo/chat', icon: MessageCircle },
  { label: 'Ask the Match', to: '/matches/demo/ask', icon: Bot },
]

const adminNavigation: NavigationItem[] = [
  { label: 'Admin Dashboard', to: '/admin', icon: ShieldCheck },
  { label: 'Simulator Controls', to: '/admin#simulator-controls', icon: Play },
]

function AppHeader({
  variant,
  brandTo,
  navigation,
}: {
  variant: 'public' | 'fan' | 'admin'
  brandTo: string
  navigation: NavigationItem[]
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const { name, signOut } = session()
  const location = useLocation()
  const isPublic = variant === 'public'
  const desktopNavigationBreakpoint = isPublic ? 'md:flex' : 'lg:flex'
  const menuBreakpoint = isPublic ? 'md:hidden' : 'lg:hidden'

  const closeMenu = () => setMenuOpen(false)
  const closeProfile = () => setProfileOpen(false)
  const handleSignOut = () => {
    signOut()
    closeMenu()
    closeProfile()
  }

  const renderNavigationItem = (item: NavigationItem, mobile = false) => {
    const className = mobile
      ? 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-ink hover:bg-surface-low'
      : `whitespace-nowrap border-b-2 pb-1 text-sm font-semibold transition-colors ${
          location.pathname === item.to
            ? 'border-primary text-primary'
            : 'border-transparent text-ink-muted hover:text-primary'
        }`

    if (item.anchor) {
      return (
        <a
          key={item.label}
          href={item.to}
          onClick={closeMenu}
          className={className}
        >
          {mobile && item.icon && (
            <item.icon className="h-4 w-4 text-primary" aria-hidden="true" />
          )}
          {item.label}
        </a>
      )
    }

    return (
      <NavLink
        key={item.label}
        to={item.to}
        onClick={closeMenu}
        className={({ isActive }) =>
          mobile
            ? className
            : `whitespace-nowrap border-b-2 pb-1 text-sm font-semibold transition-colors ${
                isActive
                  ? 'border-primary text-primary'
                  : 'border-transparent text-ink-muted hover:text-primary'
              }`
        }
      >
        {mobile && item.icon && (
          <item.icon className="h-4 w-4 text-primary" aria-hidden="true" />
        )}
        {item.label}
      </NavLink>
    )
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border-subtle bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-6 lg:gap-8">
          <Link
            to={brandTo}
            onClick={closeMenu}
            aria-label="Krikbuzz Live home"
            className="focus-visible:rounded-lg"
          >
            <span className="sm:hidden">
              <BrandMark compact />
            </span>
            <span className="hidden sm:inline-flex">
              <BrandMark />
            </span>
          </Link>
          <nav
            aria-label={`${variant} navigation`}
            className={`hidden items-center gap-5 lg:gap-6 ${desktopNavigationBreakpoint}`}
          >
            {navigation.map((item) => renderNavigationItem(item))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {isPublic ? (
            <>
              <Link
                to="/login"
                className="whitespace-nowrap rounded-lg border border-outline-variant bg-white px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-surface-low sm:px-4 sm:text-sm"
              >
                Sign In
              </Link>
              <Link
                to="/signup"
                className="whitespace-nowrap rounded-lg bg-primary-container px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-primary sm:px-4 sm:text-sm"
              >
                Get Started
              </Link>
            </>
          ) : (
            <div className="relative">
              <button
                type="button"
                aria-label={`Open ${variant} profile menu`}
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                onClick={() => setProfileOpen((open) => !open)}
                className="flex cursor-pointer items-center gap-2 rounded-full border border-outline-variant bg-white p-1.5 pr-3 text-sm font-semibold text-primary hover:bg-surface-low"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-container text-sm font-bold text-secondary-container">
                  {(name || (variant === 'admin' ? 'A' : 'F'))
                    .slice(0, 1)
                    .toUpperCase()}
                </span>
                <span className="hidden max-w-32 truncate sm:inline">
                  {name || (variant === 'admin' ? 'Admin' : 'Fan')}
                </span>
              </button>
              {profileOpen && (
                <div
                  role="menu"
                  aria-label={`${variant} profile`}
                  className="absolute right-0 top-full z-50 mt-2 w-52 rounded-xl border border-border-subtle bg-white p-2 shadow-lg"
                >
                  <Link
                    role="menuitem"
                    to="/account"
                    onClick={() => {
                      closeMenu()
                      closeProfile()
                    }}
                    className="block rounded-lg px-3 py-2 text-sm text-ink hover:bg-surface-low"
                  >
                    {variant === 'admin' ? 'Admin Profile' : 'My Profile'}
                  </Link>
                  <Link
                    role="menuitem"
                    to="/change-password"
                    onClick={() => {
                      closeMenu()
                      closeProfile()
                    }}
                    className="block rounded-lg px-3 py-2 text-sm text-ink hover:bg-surface-low"
                  >
                    Change Password
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-error hover:bg-error-container/40"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className={`rounded-lg border border-outline-variant p-2 text-primary hover:bg-surface-low ${menuBreakpoint}`}
            aria-label={
              menuOpen ? 'Close navigation menu' : 'Open navigation menu'
            }
            aria-expanded={menuOpen}
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className={`overflow-hidden space-y-1 border-t border-border-subtle bg-white px-4 py-4 shadow-lg ${menuBreakpoint}`}
        >
          {navigation.map((item) => renderNavigationItem(item, true))}
          {isPublic ? (
            <div className="grid grid-cols-2 gap-2 border-t border-border-subtle pt-3">
              <Link
                to="/login"
                onClick={closeMenu}
                className="rounded-lg border border-outline-variant px-3 py-2.5 text-center text-sm font-semibold text-primary"
              >
                Sign In
              </Link>
              <Link
                to="/signup"
                onClick={closeMenu}
                className="rounded-lg bg-primary-container px-3 py-2.5 text-center text-sm font-semibold text-white"
              >
                Get Started
              </Link>
            </div>
          ) : (
            <div className="space-y-1 border-t border-border-subtle pt-3">
              <Link
                to="/account"
                onClick={closeMenu}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-ink hover:bg-surface-low"
              >
                <UserRound
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                {variant === 'admin' ? 'Admin Profile' : 'My Profile'}
              </Link>
              <Link
                to="/change-password"
                onClick={closeMenu}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-ink hover:bg-surface-low"
              >
                Change Password
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-error hover:bg-error-container/40"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Logout
              </button>
            </div>
          )}
        </nav>
      )}
    </header>
  )
}

function PageFrame({
  children,
  showFanBottomNav = false,
}: {
  children: ReactNode
  showFanBottomNav?: boolean
}) {
  const expired = session((state) => state.expired)

  return (
    <div className="flex min-h-screen flex-col bg-slate-canvas text-ink">
      <main
        className={`mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8 ${
          showFanBottomNav ? 'pb-24 md:pb-10' : 'pb-8'
        }`}
      >
        {expired && (
          <SessionExpiredBanner
            onDismiss={() => session.setState({ expired: false })}
          />
        )}
        {children}
      </main>
      {showFanBottomNav && <FanBottomNavigation />}
    </div>
  )
}

function FanBottomNavigation() {
  const location = useLocation()
  const path = location.pathname
  const isLeaderboard = path.endsWith('/leaderboard')
  const isPredictions = path.endsWith('/predictions')
  const isProfile = path === '/profile' || path === '/account'
  const isMatches =
    !isLeaderboard &&
    !isPredictions &&
    !isProfile &&
    (path === '/fan' || path === '/fan/' || path.startsWith('/matches/'))

  const items = [
    { label: 'Matches', to: '/fan/', icon: Trophy, active: isMatches },
    {
      label: 'Leaderboard',
      to: '/matches/demo/leaderboard',
      icon: BarChart3,
      active: isLeaderboard,
    },
    {
      label: 'Predictions',
      to: '/matches/demo/predictions',
      icon: Target,
      active: isPredictions,
    },
    { label: 'Profile', to: '/profile', icon: UserRound, active: isProfile },
  ]

  return (
    <nav
      aria-label="Fan shortcuts"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border-subtle bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {items.map((item) => {
        const Icon = item.icon
        return (
          <Link
            key={item.label}
            to={item.to}
            aria-current={item.active ? 'page' : undefined}
            className={`flex min-w-0 flex-col items-center justify-center gap-1 px-1 py-2.5 text-[10px] font-semibold transition-colors sm:text-[11px] ${
              item.active ? 'text-primary' : 'text-ink-muted hover:text-primary'
            }`}
          >
            <Icon
              className="h-5 w-5 shrink-0"
              strokeWidth={item.active ? 2.4 : 1.8}
              aria-hidden="true"
            />
            <span className="truncate">{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}

export function PublicLayout() {
  return (
    <>
      <AppHeader variant="public" brandTo="/" navigation={publicNavigation} />
      <PageFrame>
        <Outlet />
      </PageFrame>
      <footer className="border-t border-border-subtle bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-6 py-6 text-center sm:flex-row sm:text-left">
          <Link to="/" className="font-display font-bold text-primary">
            Krikbuzz Live
          </Link>
          <p className="text-xs text-ink-muted">
            Live cricket, predictions, fan chat, and match-aware AI.
          </p>
        </div>
      </footer>
    </>
  )
}

export function FanLayout() {
  return (
    <>
      <AppHeader variant="fan" brandTo="/fan/" navigation={fanNavigation} />
      <PageFrame showFanBottomNav>
        <Outlet />
      </PageFrame>
    </>
  )
}

export function AdminLayout() {
  return (
    <>
      <AppHeader
        variant="admin"
        brandTo="/admin"
        navigation={adminNavigation}
      />
      <PageFrame>
        <Outlet />
      </PageFrame>
    </>
  )
}

export function RequireRole({ role }: { role: 'fan' | 'admin' }) {
  const authStatus = session((state) => state.authStatus)
  const currentRole = session((state) => state.role)
  const location = useLocation()

  if (authStatus !== 'authenticated') {
    return <Navigate to="/login" state={{ from: location }} replace />
  }
  if (currentRole !== role) {
    return <Navigate to="/unauthorized" replace />
  }
  return <Outlet />
}

export function RequireAuthentication() {
  const authStatus = session((state) => state.authStatus)
  const location = useLocation()

  if (authStatus !== 'authenticated') {
    return <Navigate to="/login" state={{ from: location }} replace />
  }
  return <Outlet />
}

export function GuestOnly() {
  const authStatus = session((state) => state.authStatus)
  const role = session((state) => state.role)
  const location = useLocation()

  if (authStatus === 'authenticated') {
    return (
      <Navigate
        to={getAuthenticatedPath(
          role,
          (location.state as AuthRedirectState | null)?.from,
        )}
        replace
      />
    )
  }
  return <Outlet />
}

export function RoleAwareLayout() {
  const authStatus = session((state) => state.authStatus)
  const role = session((state) => state.role)

  if (authStatus === 'authenticated') {
    return role === 'admin' ? <AdminLayout /> : <FanLayout />
  }
  return <PublicLayout />
}

export function LegacyMatchesRedirect() {
  const authStatus = session((state) => state.authStatus)
  const role = session((state) => state.role)

  return (
    <Navigate
      to={
        authStatus !== 'authenticated'
          ? '/'
          : role === 'admin'
            ? '/admin'
            : '/fan/'
      }
      replace
    />
  )
}
