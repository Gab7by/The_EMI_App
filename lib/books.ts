import { File } from 'expo-file-system'
import { supabase } from '@/lib/supabase'
import type { Book } from '@/types/book-types'

/**
 * Fetches books for the Library. Guests, members, and admins can read books
 * (metadata). Uploading is admin-only (RLS-enforced).
 */
export const getBooks = async (): Promise<Book[]> => {
    const { data, error } = await supabase
        .from('books')
        .select('id, name, category, storage_path, size_bytes, created_at')
        .order('created_at', { ascending: false })

    if (error) {
        console.error('getBooks error:', error.message)
        return []
    }
    return data ?? []
}

export const formatBytes = (bytes: number | null | undefined): string => {
    if (!bytes || bytes <= 0) return '0 B'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const uploadBook = async (options: {
    name: string
    file: File
}): Promise<Book | null> => {
    const { name, file } = options
    try {
        const base = (name || 'book').replace(/[^a-zA-Z0-9._-]+/g, '_').trim().slice(0, 60) || 'book'
        const suffix = base.endsWith('.pdf') ? '' : '.pdf'
        const storagePath = `books/${Date.now()}_${base}${suffix}`

        const bytes = await file.bytes()
        const { error: uploadError } = await supabase.storage
            .from('books')
            .upload(storagePath, bytes, { contentType: 'application/pdf' })

        if (uploadError) {
            console.error('uploadBook storage error:', uploadError.message)
            return null
        }

        const { data: book, error: insertError } = await supabase
            .from('books')
            .insert({
                name,
                storage_path: storagePath,
                size_bytes: bytes.byteLength,
            })
            .select('id, name, category, storage_path, size_bytes, created_at')
            .single()

        if (insertError || !book) {
            console.error('uploadBook insert error:', insertError?.message ?? 'no book returned')
            return null
        }

        return book
    } catch (error) {
        console.error('uploadBook error:', error)
        return null
    }
}

export const getBookSignedUrl = async (storagePath: string): Promise<string | null> => {
    const { data, error } = await supabase.storage.from('books').createSignedUrl(storagePath, 600)
    if (error) {
        console.error('getBookSignedUrl error:', error.message)
        return null
    }
    return data?.signedUrl ?? null
}
