import { Platform, Share } from 'react-native'

import { PLAY_STORE_URL, buildAppShareMessage, shareApp } from './share-app'

const shared = { action: Share.sharedAction } as Awaited<ReturnType<typeof Share.share>>

describe('buildAppShareMessage', () => {
    it('gives Android the published Play Store listing', () => {
        const message = buildAppShareMessage('android')

        expect(message).toContain('The Menorah')
        expect(message).toContain(PLAY_STORE_URL)
    })

    it('gives iOS the same copy without a store link', () => {
        const message = buildAppShareMessage('ios')

        expect(message).toContain('The Menorah')
        expect(message).not.toMatch(/https?:\/\//)
    })

    it('never includes a link for any other platform', () => {
        for (const platform of ['web', 'windows', 'macos']) {
            expect(buildAppShareMessage(platform)).not.toMatch(/https?:\/\//)
        }
    })

    it('defaults to the running platform', () => {
        const message = buildAppShareMessage()

        if (Platform.OS === 'android') {
            expect(message).toContain(PLAY_STORE_URL)
        } else {
            expect(message).not.toMatch(/https?:\/\//)
        }
    })
})

describe('shareApp', () => {
    afterEach(() => {
        jest.restoreAllMocks()
    })

    it('opens the share sheet with the app message', async () => {
        const share = jest.spyOn(Share, 'share').mockResolvedValue(shared)

        await shareApp()

        expect(share).toHaveBeenCalledTimes(1)
        expect(share.mock.calls[0][0]).toEqual({
            message: buildAppShareMessage(),
            title: 'The Menorah',
        })
    })

    it('swallows a failed or dismissed share sheet', async () => {
        jest.spyOn(Share, 'share').mockRejectedValue(new Error('dismissed'))
        jest.spyOn(console, 'error').mockImplementation(() => {})

        await expect(shareApp()).resolves.toBeUndefined()
    })
})
