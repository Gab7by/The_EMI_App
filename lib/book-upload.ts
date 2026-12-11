/**
 * Pure validation + error-message helpers for book uploads.
 *
 * Kept separate from `lib/books.ts` (which imports the Supabase client) so
 * these can be unit-tested in Jest without the app runtime.
 */

export const MAX_BOOK_BYTES = 50 * 1024 * 1024

export type BookFileInput = {
  name: string
  size: number
  mimeType?: string | null
}

export type BookUploadErrorCode =
  | "name_required"
  | "wrong_type"
  | "empty"
  | "too_large"
  | "missing_bucket"
  | "not_admin"
  | "network"
  | "unknown"

export type BookUploadError = {
  code: BookUploadErrorCode
  message: string
}

export type BookUploadValidation =
  | { ok: true }
  | ({ ok: false } & BookUploadError)

const isPdf = (file: BookFileInput) =>
  file.mimeType === "application/pdf" ||
  file.name.trim().toLowerCase().endsWith(".pdf")

export const validateBookFile = (file: BookFileInput): BookUploadValidation => {
  if (!isPdf(file)) {
    return {
      ok: false,
      code: "wrong_type",
      message: "Choose a PDF file. Other formats are not supported yet.",
    }
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      code: "empty",
      message: "That file looks empty. Choose another PDF.",
    }
  }

  if (file.size > MAX_BOOK_BYTES) {
    return {
      ok: false,
      code: "too_large",
      message: "Books must be 50 MB or smaller. Choose a smaller PDF.",
    }
  }

  return { ok: true }
}

/**
 * Turns the raw Postgrest / Storage message into something a person can act
 * on. The UI must never show the backend string directly.
 */
export const mapBookUploadError = (raw: string): BookUploadError => {
  const message = raw.toLowerCase()

  if (message.includes("bucket not found")) {
    return {
      code: "missing_bucket",
      message: "The books storage is not set up yet. Please contact an admin.",
    }
  }

  if (
    message.includes("row-level security") ||
    message.includes("violates row-level security") ||
    message.includes("permission denied") ||
    message.includes("not authorized")
  ) {
    return {
      code: "not_admin",
      message: "Only admins can upload books.",
    }
  }

  if (
    message.includes("payload too large") ||
    message.includes("exceeded the maximum allowed size") ||
    message.includes("too large")
  ) {
    return {
      code: "too_large",
      message: "Books must be 50 MB or smaller. Choose a smaller PDF.",
    }
  }

  if (message.includes("mime") || message.includes("content type")) {
    return {
      code: "wrong_type",
      message: "That file type is not allowed. Choose a PDF.",
    }
  }

  if (
    message.includes("network") ||
    message.includes("failed to fetch") ||
    message.includes("timeout")
  ) {
    return {
      code: "network",
      message: "Could not reach the server. Check your connection and try again.",
    }
  }

  return {
    code: "unknown",
    message: "The book could not be uploaded. Please try again.",
  }
}

/** "My Book.PDF" → "My Book" (used to pre-fill the name field). */
export const bookNameFromFile = (fileName: string): string =>
  fileName.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim()
