// Indeed India (in.indeed.com) search: build the results-page URL and parse the
// job cards embedded in it as JSON
// (window.mosaic.providerData["mosaic-provider-jobcards"]). See url-reference.md.
//
// Detail pages (/viewjob) are disallowed by robots.txt, so this CLI only reads
// search results; each card carries a snippet, not the full description.

import { decodeHtmlEntities, htmlToText } from "./helpers.js"

export const BASE = "https://in.indeed.com"

export interface SearchParams {
  query?: string
  location?: string
  remote: boolean
  jobage?: number
  page: number
}

export interface IndeedJob {
  id: string // Indeed jobkey
  title: string
  company: string | null
  location: string | null
  remote: boolean
  date: string | null // ISO 8601
  url: string
  salary: string | null
  jobTypes: string[]
  snippet: string | null
  sponsored: boolean
}

/** Indeed's fromage accepts 1, 3, 7 and 14 days; round up to the next one. */
export function fromageFor(days: number): string | null {
  if (!days || days <= 0) return null
  for (const d of [1, 3, 7, 14]) if (days <= d) return String(d)
  return null // older than 14 days: no filter (Indeed shows all)
}

export function buildSearchUrl(p: SearchParams): string {
  const params = new URLSearchParams()
  params.set("q", p.query ?? "")
  // Indeed's remote attribute filter (sc=0kf:attr(DSQF7);) is answered with 403
  // for this client, so remote mode searches the "Remote" location instead and
  // the card's remoteLocation flag is filtered client-side.
  if (p.location) params.set("l", p.location)
  else if (p.remote) params.set("l", "Remote")
  const age = p.jobage ? fromageFor(p.jobage) : null
  if (age) params.set("fromage", age)
  // robots.txt explicitly allows start=0..90 (pages 1-10).
  if (p.page > 1) params.set("start", String((p.page - 1) * 10))
  return `${BASE}/jobs?${params.toString()}`
}

/** Pull the embedded job-card JSON object out of a results page. */
export function extractCardsJson(html: string): unknown | null {
  const marker = 'window.mosaic.providerData["mosaic-provider-jobcards"]'
  const at = html.indexOf(marker)
  if (at === -1) return null
  const start = html.indexOf("{", at + marker.length)
  if (start === -1) return null
  // Walk to the matching close brace, respecting strings.
  let depth = 0
  let inStr = false
  let esc = false
  for (let i = start; i < html.length; i++) {
    const ch = html[i]
    if (inStr) {
      if (esc) esc = false
      else if (ch === "\\") esc = true
      else if (ch === '"') inStr = false
      continue
    }
    if (ch === '"') inStr = true
    else if (ch === "{") depth++
    else if (ch === "}") {
      depth--
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1))
        } catch {
          return null
        }
      }
    }
  }
  return null
}

interface RawCard {
  jobkey?: string
  displayTitle?: string
  title?: string
  company?: string
  formattedLocation?: string
  remoteLocation?: boolean
  pubDate?: number
  salarySnippet?: { text?: string }
  extractedSalary?: { min?: number; max?: number; type?: string }
  jobTypes?: string[]
  snippet?: string
  sponsored?: boolean
}

function salaryOf(c: RawCard): string | null {
  const t = c.salarySnippet?.text?.trim()
  if (t) return decodeHtmlEntities(t)
  const s = c.extractedSalary
  if (s && (s.min || s.max)) {
    const f = (n?: number) => (n ? "₹" + n.toLocaleString("en-IN") : "?")
    return `${f(s.min)}–${f(s.max)}${s.type ? " / " + s.type : ""}`
  }
  return null
}

/** Parse each card independently so one malformed card cannot break the rest. */
export function parseCards(data: unknown): IndeedJob[] {
  const results =
    (data as { metaData?: { mosaicProviderJobCardsModel?: { results?: unknown[] } } })?.metaData
      ?.mosaicProviderJobCardsModel?.results ?? []
  const out: IndeedJob[] = []
  for (const raw of results) {
    try {
      const c = raw as RawCard
      if (!c.jobkey || !/^[0-9a-f]+$/i.test(c.jobkey)) continue
      const title = decodeHtmlEntities(c.displayTitle || c.title || "").trim()
      if (!title) continue
      out.push({
        id: c.jobkey,
        title,
        company: c.company ? decodeHtmlEntities(c.company).trim() || null : null,
        location: c.formattedLocation ? decodeHtmlEntities(c.formattedLocation).trim() || null : null,
        remote: c.remoteLocation === true || /\bremote\b/i.test(c.formattedLocation ?? ""),
        date: typeof c.pubDate === "number" && c.pubDate > 0 ? new Date(c.pubDate).toISOString() : null,
        url: `${BASE}/viewjob?jk=${c.jobkey}`,
        salary: salaryOf(c),
        jobTypes: Array.isArray(c.jobTypes) ? c.jobTypes.map(String) : [],
        snippet: htmlToText(c.snippet),
        sponsored: c.sponsored === true,
      })
    } catch {
      // skip a card we cannot read
    }
  }
  return out
}

/** Detect a bot-check page rather than results. */
export function looksBlocked(html: string): boolean {
  return /just a moment|cf-chl|captcha|verify you are human|security check/i.test(html.slice(0, 20000)) &&
    !html.includes("mosaic-provider-jobcards")
}
