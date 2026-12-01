// Glassdoor India (glassdoor.co.in) search: build the SEO results-page URL and
// parse the job cards embedded in the page's Next.js flight data
// (self.__next_f.push([1,"..."]) chunks holding {"jobview":{...}} objects).
// See url-reference.md.
//
// Job pages (/job-listing/...) answer automated requests with 403, and
// paginated result pages (_IP<n>) are disallowed by robots.txt, so this CLI
// reads page 1 of search results only.

import { decodeHtmlEntities, htmlToText } from "./helpers.js"

export const BASE = "https://www.glassdoor.co.in"

export interface SearchParams {
  query: string
  remote: boolean
  jobage?: number
}

export interface GlassdoorJob {
  id: string // Glassdoor listing id
  title: string
  company: string | null
  location: string | null
  remote: boolean
  date: string | null // ISO 8601, derived from ageInDays
  ageDays: number | null
  url: string
  salary: string | null
  easyApply: boolean
  sponsored: boolean
  attributes: string[]
  snippet: string | null
}

/** "IT support" -> "it-support" (the keyword part of Glassdoor's SEO slug). */
export function keywordSlug(q: string): string {
  return q
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9+#]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

/** Glassdoor's fromAge accepts 1, 3, 7, 14 and 30 days; round up. */
export function fromAgeFor(days: number): string | null {
  if (!days || days <= 0) return null
  for (const d of [1, 3, 7, 14, 30]) if (days <= d) return String(d)
  return null
}

export function buildSearchUrl(p: SearchParams): string {
  const kw = keywordSlug(p.query)
  // Path: india-<kw>-jobs-SRCH_IL.0,5_IN115_KO6,<6+len(kw)>.htm
  //   IL.0,5 = "india" occupies chars 0-5 of the slug; IN115 = country India;
  //   KO6,n  = the keyword occupies chars 6..n.
  const path = `/Job/india-${kw}-jobs-SRCH_IL.0,5_IN115_KO6,${6 + kw.length}.htm`
  const params = new URLSearchParams()
  if (p.remote) params.set("remoteWorkType", "1")
  const age = p.jobage ? fromAgeFor(p.jobage) : null
  if (age) params.set("fromAge", age)
  const qs = params.toString()
  return `${BASE}${path}${qs ? "?" + qs : ""}`
}

/** Concatenate the page's Next.js flight chunks into one decoded string. */
export function flightText(html: string): string {
  const re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g
  let out = ""
  let m: RegExpExecArray | null
  while ((m = re.exec(html)) !== null) {
    try {
      out += JSON.parse(m[1]) as string
    } catch {
      // skip a chunk we cannot decode
    }
  }
  return out
}

/** Every {"jobview":{...}} object in the flight text, brace-matched string-aware. */
export function extractJobviews(text: string): unknown[] {
  const out: unknown[] = []
  const marker = '{"jobview":'
  let i = 0
  while ((i = text.indexOf(marker, i)) !== -1) {
    let depth = 0
    let inStr = false
    let esc = false
    let end = -1
    for (let j = i; j < text.length; j++) {
      const ch = text[j]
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
          end = j
          break
        }
      }
    }
    if (end === -1) break
    try {
      out.push(JSON.parse(text.slice(i, end + 1)))
    } catch {
      // skip a malformed object
    }
    i = end + 1
  }
  return out
}

interface RawHeader {
  jobTitleText?: string
  employerNameFromSearch?: string
  employer?: { name?: string }
  locationName?: string
  ageInDays?: number
  seoJobLink?: string
  jobLink?: string
  payCurrency?: string
  payPeriod?: string
  payPeriodAdjustedPay?: { p10?: number; p50?: number; p90?: number }
  easyApply?: boolean
  isSponsoredJob?: boolean
  expired?: boolean
  remoteWorkTypes?: unknown
  indeedJobAttribute?: { extractedJobAttributes?: { value?: string }[] }
}

interface RawJob {
  listingId?: number | string
  descriptionFragmentsText?: string[]
}

function salaryOf(h: RawHeader): string | null {
  const p = h.payPeriodAdjustedPay
  if (!p || (!p.p10 && !p.p90)) return null
  const cur = h.payCurrency === "INR" ? "₹" : h.payCurrency ? h.payCurrency + " " : ""
  const fmt = (n?: number) => (n ? cur + n.toLocaleString(h.payCurrency === "INR" ? "en-IN" : "en-US") : "?")
  const per = h.payPeriod ? " / " + h.payPeriod.toLowerCase() : ""
  return p.p10 === p.p90 ? `${fmt(p.p10)}${per}` : `${fmt(p.p10)}–${fmt(p.p90)}${per}`
}

const REMOTE_RE = /\b(remote|work from home|wfh)\b/i

/** Parse each jobview independently so one malformed card cannot break the rest. */
export function parseJobviews(views: unknown[], now = Date.now()): GlassdoorJob[] {
  const out: GlassdoorJob[] = []
  const ids = new Set<string>()
  for (const v of views) {
    try {
      const jv = (v as { jobview?: { header?: RawHeader; job?: RawJob } }).jobview
      const h = jv?.header ?? {}
      const j = jv?.job ?? {}
      const id = j.listingId !== undefined ? String(j.listingId) : ""
      if (!/^\d+$/.test(id) || ids.has(id)) continue
      if (h.expired === true) continue
      const title = decodeHtmlEntities(h.jobTitleText ?? "").trim()
      if (!title) continue
      const link = h.seoJobLink || (h.jobLink ? BASE + h.jobLink : "")
      if (!/^https:\/\/www\.glassdoor\.[a-z.]+\//.test(link)) continue
      const age = typeof h.ageInDays === "number" && h.ageInDays >= 0 ? h.ageInDays : null
      const location = h.locationName ? decodeHtmlEntities(h.locationName).trim() || null : null
      ids.add(id)
      out.push({
        id,
        title,
        company: (h.employerNameFromSearch || h.employer?.name || "").trim() || null,
        location,
        remote: REMOTE_RE.test(location ?? ""),
        date: age !== null ? new Date(now - age * 86400000).toISOString().slice(0, 10) : null,
        ageDays: age,
        url: link,
        salary: salaryOf(h),
        easyApply: h.easyApply === true,
        sponsored: h.isSponsoredJob === true,
        attributes: (h.indeedJobAttribute?.extractedJobAttributes ?? [])
          .map((a) => a.value)
          .filter((x): x is string => typeof x === "string")
          .slice(0, 15),
        snippet: htmlToText((j.descriptionFragmentsText ?? []).join(" ")),
      })
    } catch {
      // skip a card we cannot read
    }
  }
  return out
}

/** A bot-check / block page rather than results. */
export function looksBlocked(html: string): boolean {
  return (
    !html.includes('jobview') &&
    /help us protect glassdoor|verify you are a human|just a moment|cf-chl|access denied|captcha-delivery/i.test(html)
  )
}
