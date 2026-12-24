import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface SessionState {
  token: string
  id: string
  name: string
  role: '' | 'fan' | 'admin'
  expired: boolean
  authStatus: 'restoring' | 'anonymous' | 'authenticated' | 'error'
  authError: string
  setAuth: (
    token: string,
    user: { id?: string; name: string; role: string },
  ) => void
  setAuthStatus: (status: SessionState['authStatus'], error?: string) => void
  markExpired: () => void
  signOut: () => void
}

export const session = create<SessionState>()(
  persist(
    (set) => ({
      token: '',
      id: '',
      name: '',
      role: '',
      expired: false,
      authStatus: 'restoring',
      authError: '',
      setAuth: (token, user) => {
        if (user.role !== 'fan' && user.role !== 'admin') {
          throw new Error('The server returned an unsupported account role.')
        }
        set({
          token,
          id: user.id ?? '',
          name: user.name,
          role: user.role,
          expired: false,
          authStatus: 'authenticated',
          authError: '',
        })
      },
      setAuthStatus: (authStatus, authError = '') =>
        set({ authStatus, authError }),
      markExpired: () =>
        set({
          token: '',
          id: '',
          name: '',
          role: '',
          expired: true,
          authStatus: 'anonymous',
          authError: '',
        }),
      signOut: () =>
        set({
          token: '',
          id: '',
          name: '',
          role: '',
          expired: false,
          authStatus: 'anonymous',
          authError: '',
        }),
    }),
    {
      name: 'krikbuzz-live-session',
      partialize: (state) => ({
        token: state.token,
        id: state.id,
        name: state.name,
        role: state.role,
      }),
      onRehydrateStorage: () => (state, error) => {
        if (!state) return
        if (error) {
          state.setAuthStatus(
            'error',
            error instanceof Error
              ? error.message
              : 'Unable to restore the saved session.',
          )
        } else {
          state.setAuthStatus(state.token ? 'restoring' : 'anonymous')
        }
      },
    },
  ),
)
