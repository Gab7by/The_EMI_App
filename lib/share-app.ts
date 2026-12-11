import { Platform, Share } from "react-native"

/** The published Android listing (package: com.snr_roko.the_menorah). */
export const PLAY_STORE_URL =
    "https://play.google.com/store/apps/details?id=com.snr_roko.the_menorah"

export const APP_SHARE_TAGLINE =
    "The Menorah — sermons, live podcasts, testimonies and discipleship."

/**
 * Android recipients get the Play Store listing. There is no App Store listing
 * yet, so iOS (and anything else) gets the same copy without a link that
 * cannot install the app.
 */
export const buildAppShareMessage = (platform: string = Platform.OS): string => {
    if (platform === "android") {
        return `${APP_SHARE_TAGLINE}\n\n${PLAY_STORE_URL}`
    }
    return APP_SHARE_TAGLINE
}

export const shareApp = async (): Promise<void> => {
    try {
        await Share.share(
            { message: buildAppShareMessage(), title: "The Menorah" },
            { dialogTitle: "Share The Menorah" }
        )
    } catch (error) {
        console.error("Error sharing the app:", error)
    }
}
