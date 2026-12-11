import { canUseSermonPlayer, shouldTearDownSession } from './recording-access'

describe('canUseSermonPlayer', () => {
    it('only allows a fully signed-in session', () => {
        expect(canUseSermonPlayer('signed-in')).toBe(true)
    })

    it.each(['loading', 'guest', 'signed-out'] as const)(
        'refuses playback while %s',
        (status) => {
            expect(canUseSermonPlayer(status)).toBe(false)
        }
    )
})

describe('shouldTearDownSession', () => {
    it('tears down on every way out of a signed-in session', () => {
        expect(shouldTearDownSession('signed-in', 'signed-out')).toBe(true)
        expect(shouldTearDownSession('signed-in', 'guest')).toBe(true)
        expect(shouldTearDownSession('signed-in', 'loading')).toBe(true)
    })

    it('does not tear down when starting up or signing in', () => {
        expect(shouldTearDownSession(null, 'loading')).toBe(false)
        expect(shouldTearDownSession(null, 'signed-out')).toBe(false)
        expect(shouldTearDownSession('loading', 'signed-in')).toBe(false)
        expect(shouldTearDownSession('guest', 'signed-in')).toBe(false)
        expect(shouldTearDownSession('signed-out', 'signed-in')).toBe(false)
    })

    it('is not a teardown when a signed-in session stays signed in', () => {
        expect(shouldTearDownSession('signed-in', 'signed-in')).toBe(false)
    })

    it('does not repeat a teardown once the session is already gone', () => {
        expect(shouldTearDownSession('signed-out', 'guest')).toBe(false)
        expect(shouldTearDownSession('guest', 'signed-out')).toBe(false)
    })
})
