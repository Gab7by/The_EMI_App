// supabase/functions/bible-chapter/index.ts
// Public proxy for API.Bible chapters. The key stays in a Supabase secret;
// guests can read Scripture in the Library, so verify_jwt = false. Inputs are
// validated and responses cached to protect the Starter plan's monthly budget.
import { serve } from 'https://deno.land/std/http/server.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const API = 'https://rest.api.bible/v1'
const CACHE_MS = 14 * 24 * 60 * 60 * 1000
const MAX_PER_MINUTE = 30

const TRANSLATIONS = { nkjv: 'NKJV', amp: 'AMP', msg: 'MSG' }
const BOOK_CODES = [
  'GEN','EXO','LEV','NUM','DEU','JOS','JDG','RUT','1SA','2SA','1KI','2KI','1CH','2CH','EZR','NEH','EST','JOB','PSA','PRO','ECC','SNG','ISA','JER','LAM','EZK','DAN','HOS','JOL','AMO','OBA','JON','MIC','NAM','HAB','ZEP','HAG','ZEC','MAL',
  'MAT','MRK','LUK','JHN','ACT','ROM','1CO','2CO','GAL','EPH','PHP','COL','1TH','2TH','1TI','2TI','TIT','PHM','HEB','JAS','1PE','2PE','1JN','2JN','3JN','JUD','REV',
]
const VALID_BOOKS = new Set(BOOK_CODES)
const bibleIds = { map: new Map(), at: 0 }
const chapters = new Map()
const hits = new Map()

const reply = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const fail = (message, status) => reply({ error: message }, status)

const limited = (ip) => {
  const now = Date.now()
  const entry = hits.get(ip)
  if (!entry || now - entry.at > 60000) {
    hits.set(ip, { count: 1, at: now })
    if (hits.size > 5000) hits.clear()
    return false
  }
  entry.count += 1
  return entry.count > MAX_PER_MINUTE
}

// One /bibles call per 14 days instead of hard-coding edition-specific IDs.
const bibleId = async (abbr, apiKey) => {
  if (Date.now() - bibleIds.at > CACHE_MS) {
    const res = await fetch(API + '/bibles?language=eng', { headers: { 'api-key': apiKey } })
    if (!res.ok) throw new Error('bible list')
    const json = await res.json()
    const map = new Map()
    for (const b of json?.data ?? []) {
      if (b?.abbreviation && b?.id) map.set(String(b.abbreviation).toUpperCase(), String(b.id))
    }
    bibleIds.map = map
    bibleIds.at = Date.now()
  }
  return bibleIds.map.get(abbr) ?? null
}

// JSON content nests text nodes carrying attrs.verseId (e.g. 'GEN.1.1');
// section titles carry none. Grouping by number keeps verse 1 at index 0.
const collect = (nodes, into, state) => {
  if (!Array.isArray(nodes)) return
  for (const n of nodes) {
    if (!n || typeof n !== 'object') continue
    const node = n
    if (node.type === 'text') {
      const text = String(node.text ?? '').trim()
      let num = state.current
      const verseId = node.attrs?.verseId
      if (verseId) {
        // MSG uses full-range ids like JHN.3.1-JHN.3.2 and lettered splits (29a).
        const range = String(verseId).replace(/[A-Z0-9]+\.\d+\./g, '')
        const match = range.match(/(\d+)[a-z]?(?:-(\d+)[a-z]?)?/)
        if (match) {
          num = Number(match[1])
          state.current = Number(match[2] ?? match[1])
          for (let i = num; i <= state.current; i++) into[i] = (into[i] ? into[i] + ' ' : '') + text
          continue
        }
      }
      if (num > 0) into[num] = (into[num] ? into[num] + ' ' : '') + text
    }
    if (node.items) collect(node.items, into, state)
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const apiKey = Deno.env.get('API_BIBLE_KEY')
  if (!apiKey) return fail('Bible service is not configured', 503)

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (limited(ip)) return fail('Too many requests', 429)

  let translation, book, chapter
  try {
    const body = await req.json()
    translation = String(body?.translation ?? '').toLowerCase()
    book = String(body?.book ?? '').toUpperCase()
    chapter = Number(body?.chapter)
  } catch {
    return fail('Invalid JSON body', 400)
  }
  if (!TRANSLATIONS[translation]) return fail('Unknown translation', 400)
  if (!VALID_BOOKS.has(book)) return fail('Unknown book', 400)
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > 150) return fail('Unknown chapter', 400)

  const key = translation + ':' + book + ':' + chapter
  const cached = chapters.get(key)
  if (cached && Date.now() - cached.at < CACHE_MS) return reply(cached.data)

  try {
    const id = await bibleId(TRANSLATIONS[translation], apiKey)
    if (!id) return fail('Translation not available on this plan', 404)
    const url = API + '/bibles/' + id + '/chapters/' + book + '.' + chapter +
      '?content-type=json&include-titles=false&include-chapter-numbers=false'
    const res = await fetch(url, { headers: { 'api-key': apiKey } })
    if (!res.ok) return fail('Bible service error: ' + res.status, 502)
    const data = (await res.json())?.data
    if (!data) return fail('Chapter not found', 404)

    const byNumber = {}
    collect(data.content, byNumber, { current: 0 })
    const numbers = Object.keys(byNumber).map(Number)
    if (!numbers.length) return fail('Chapter has no readable verses', 502)
    const verses = []
    for (let n = 1; n <= Math.max(...numbers); n++) verses.push((byNumber[n] ?? '').trim())

    const payload = {
      translation,
      book,
      chapter,
      verses,
      reference: String(data.reference ?? book + ' ' + chapter),
      copyright: String(data.copyright ?? ''),
    }
    chapters.set(key, { data: payload, at: Date.now() })
    if (chapters.size > 500) chapters.clear()
    return reply(payload)
  } catch {
    return fail('Bible service unavailable', 502)
  }
})
