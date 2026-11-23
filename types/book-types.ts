export type BookCategory = string | null

export type Book = {
    id: string
    name: string
    category: BookCategory
    storage_path: string
    size_bytes: number | null
    created_at: string
}
