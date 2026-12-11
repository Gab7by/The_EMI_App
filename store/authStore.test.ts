import * as SecureStore from 'expo-secure-store'
import { useAuthStore } from './authStore'

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: jest.fn(),
      getSession: jest.fn(),
      signOut: jest.fn(),
      onAuthStateChange: jest.fn(),
    },
    from: jest.fn(),
  },
}))

const session = { user: { id: 'user-1' } } as never

const resetStore = () => {
  useAuthStore.setState({
    isAuthLoading: true,
    authStatus: 'loading',
    session: null,
    profile: null,
  })
}

describe('authStore', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    ;(SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null)
    resetStore()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('starts in loading', () => {
    expect(useAuthStore.getState().authStatus).toBe('loading')
  })

  it('persists the guest choice and exposes the guest state', async () => {
    await useAuthStore.getState().enterGuestMode()

    expect(useAuthStore.getState().authStatus).toBe('guest')
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('emi_guest_choice', 'true')
  })

  it('restores a stored guest choice', async () => {
    ;(SecureStore.getItemAsync as jest.Mock).mockResolvedValue('true')

    await useAuthStore.getState().restoreGuestChoice()

    expect(useAuthStore.getState().authStatus).toBe('guest')
  })

  it('falls back to signed-out when no guest choice is stored', async () => {
    ;(SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null)

    await useAuthStore.getState().restoreGuestChoice()

    expect(useAuthStore.getState().authStatus).toBe('signed-out')
  })

  it('falls back to signed-out when the guest choice cannot be read', async () => {
    ;(SecureStore.getItemAsync as jest.Mock).mockRejectedValue(new Error('storage unavailable'))

    await useAuthStore.getState().restoreGuestChoice()

    expect(useAuthStore.getState().authStatus).toBe('signed-out')
  })

  it('lets a valid session override a stored guest choice', () => {
    useAuthStore.setState({ authStatus: 'guest' })

    useAuthStore.getState().setSession(session)

    expect(useAuthStore.getState().authStatus).toBe('signed-in')
    expect(useAuthStore.getState().session).toBe(session)
  })

  it('preserves guest status on clearAuth but clears the session', () => {
    useAuthStore.setState({ authStatus: 'guest', session })

    useAuthStore.getState().clearAuth()

    expect(useAuthStore.getState().authStatus).toBe('guest')
    expect(useAuthStore.getState().session).toBeNull()
  })

  it('forces signed-out when clearAuth is called with force', () => {
    useAuthStore.setState({ authStatus: 'guest', session })

    useAuthStore.getState().clearAuth(true)

    expect(useAuthStore.getState().authStatus).toBe('signed-out')
    expect(useAuthStore.getState().session).toBeNull()
  })

  it('signs a member out without a force flag', () => {
    useAuthStore.setState({ authStatus: 'signed-in', session })

    useAuthStore.getState().clearAuth()

    expect(useAuthStore.getState().authStatus).toBe('signed-out')
  })
})
