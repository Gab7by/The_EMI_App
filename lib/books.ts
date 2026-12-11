import {
    mapBookUploadError,
    validateBookFile,
    type BookUploadError,
} from '@/lib/book-upload'
import { supabase } from '@/lib/supabase'
import type { Book } from '@/types/book-types'

/** A picked PDF, shaped like the audio picker asset used elsewhere. */
export type BookPick = {
    uri: string
    name: string
    size: number
    mimeType?: string | null
}

export type UploadBookResult =
    | { ok: true; book: Book }
    | ({ ok: false } & BookUploadError)

const BOOK_SELECT = 'id, name, category, storage_path, size_bytes, created_at'

/**
 * Fetches books for the Library. Guests, members, and admins can read books
 * (metadata). Uploading is admin-only (RLS-enforced).
 *
 * Throws on failure so React Query can show a real error state instead of
 * rendering a failed query as "No books yet".
 */
export const getBooks = async (): Promise<Book[]> => {
    const { data, error } = await supabase
        .from('books')
        .select(BOOK_SELECT)
        .order('created_at', { ascending: false })

    if (error) {
        console.error('getBooks error:', error.message)
        throw new Error(error.message)
    }

    return data ?? []
}

export const formatBytes = (bytes: number | null | undefined): string => {
    if (!bytes || bytes <= 0) return '0 B'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const safeFileName = (name: string): string => {
    const base = (name || 'book')
        .replace(/[^a-zA-Z0-9._-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60)
    return base || 'book'
}

/**
 * Uploads a PDF and inserts its `books` row.
 *
 * Follows the app's proven upload path (`lib/storage.ts`): read the picked URI
 * with `fetch`, upload the `ArrayBuffer`. Supabase's own RN guidance warns
 * against Blob/File/FormData bodies, and the old `File.bytes()` path was never
 * device-verified.
 *
 * If the storage upload succeeds but the row insert fails, the object is
 * removed so a failed upload never leaves an orphan.
 */
export const uploadBook = async (options: {
    name: string
    file: BookPick
}): Promise<UploadBookResult> => {
    const { name, file } = options
    const displayName = name.trim()

    if (!displayName) {
        return {
            ok: false,
            code: 'name_required',
            message: 'Give the book a name before uploading.',
        }
    }

    const validation = validateBookFile({
        name: file.name,
        size: file.size,
        mimeType: file.mimeType,
    })
    if (!validation.ok) {
        return { ok: false, code: validation.code, message: validation.message }
    }

    let storagePath: string | null = null

    try {
        const response = await fetch(file.uri)
        const arrayBuffer = await response.arrayBuffer()

        if (arrayBuffer.byteLength === 0) {
            return {
                ok: false,
                code: 'empty',
                message: 'That file looks empty. Choose another PDF.',
            }
        }

        const base = safeFileName(displayName)
        const suffix = base.toLowerCase().endsWith('.pdf') ? '' : '.pdf'
        storagePath = `${Date.now()}_${base}${suffix}`

        const { error: uploadError } = await supabase.storage
            .from('books')
            .upload(storagePath, arrayBuffer, {
                contentType: 'application/pdf',
                upsert: false,
            })

        if (uploadError) {
            console.error('uploadBook storage error:', uploadError.message)
            return { ok: false, ...mapBookUploadError(uploadError.message) }
        }

        const { data: book, error: insertError } = await supabase
            .from('books')
            .insert({
                name: displayName,
                storage_path: storagePath,
                size_bytes: arrayBuffer.byteLength,
            })
            .select(BOOK_SELECT)
            .single()

        if (insertError || !book) {
            console.error(
                'uploadBook insert error:',
                insertError?.message ?? 'no book returned'
            )
            // The file uploaded but nothing points at it - clean it up.
            await supabase.storage.from('books').remove([storagePath])
            return {
                ok: false,
                ...mapBookUploadError(insertError?.message ?? 'unknown'),
            }
        }

        return { ok: true, book }
    } catch (error) {
        console.error('uploadBook error:', error)
        const message = error instanceof Error ? error.message : 'unknown'
        return { ok: false, ...mapBookUploadError(message) }
    }
}

/**
 * Signed URLs are valid for 10 minutes. Reusing one for 9 minutes means
 * reopening a book does not need a network round trip, while still leaving a
 * minute to start the download before the link expires.
 */
const SIGNED_URL_TTL_MS = 9 * 60 * 1000
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>()

/**
 * A short-lived signed URL for the PDF. Throws so the viewer can show a real
 * error + retry instead of spinning forever.
 */
export const getBookSignedUrl = async (storagePath: string): Promise<string> => {
    const cached = signedUrlCache.get(storagePath)
    if (cached && cached.expiresAt > Date.now()) {
        return cached.url
    }

    const { data, error } = await supabase.storage
        .from('books')
        .createSignedUrl(storagePath, 600)

    if (error || !data?.signedUrl) {
        console.error('getBookSignedUrl error:', error?.message ?? 'no url')
        throw new Error(error?.message ?? 'Could not create a link for this book.')
    }

    signedUrlCache.set(storagePath, {
        url: data.signedUrl,
        expiresAt: Date.now() + SIGNED_URL_TTL_MS,
    })

    return data.signedUrl
}

/** Drops the cached link for a book so the next open creates a fresh one. */
export const invalidateBookSignedUrl = (storagePath: string): void => {
    signedUrlCache.delete(storagePath)
}

/**
 * Drops every cached link. Called when auth leaves the signed-in state so a
 * guest (or the next account) can never reuse a URL minted for a member.
 */
export const clearBookSignedUrlCache = (): void => {
    signedUrlCache.clear()
}

/**
 * Deletes a book row and then its PDF. The row goes first, like recordings: if
 * storage cleanup fails, the result is a private orphaned file rather than a
 * book that still appears but cannot open.
 */
export const deleteBook = async (book: Book): Promise<boolean> => {
    const { error } = await supabase
        .from('books')
        .delete()
        .eq('id', book.id)

    if (error) {
        console.error('deleteBook error:', error.message)
        return false
    }

    invalidateBookSignedUrl(book.storage_path)

    const { error: storageError } = await supabase.storage
        .from('books')
        .remove([book.storage_path])

    if (storageError) {
        console.warn(
            'Book row deleted but storage cleanup failed:',
            storageError.message
        )
    }

    return true
}
