// Shared helpers for glassdoor-in-search: fetching with backoff and a short
// on-disk cache, HTML-to-text cleanup, invisible-character stripping, and the
// location-eligibility classifier.
//
// visibleHtml / stripInvisible / decodeHtmlEntities are copied from the
// community linkedin-search CLI (the canonical portal-skill example) so the
// output-hygiene rules match every other portal.

import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

const UA = "Mozilla/5.0 (compatible; glassdoor-in-cli/1.0)"

// Feeds are cached briefly so one /scrape run (one CLI call per query term)
// fetches each feed once instead of once per term. Remotive in particular asks
// API users to keep request volume low.
const CACHE_DIR = join(tmpdir(), "glassdoor-in-cli-cache")
const CACHE_TTL_MS = 30 * 60 * 1000

function cachePath(url: string): string {
  return join(CACHE_DIR, createHash("sha256").update(url).digest("hex").slice(0, 32) + ".txt")
}

function readCache(url: string): string | null {
  if (process.env.GLASSDOOR_NO_CACHE === "1") return null
  try {
    const p = cachePath(url)
    if (Date.now() - statSync(p).mtimeMs > CACHE_TTL_MS) return null
    return readFileSync(p, "utf8")
  } catch {
    return null
  }
}

function writeCache(url: string, body: string): void {
  try {
    mkdirSync(CACHE_DIR, { recursive: true })
    writeFileSync(cachePath(url), body, "utf8")
  } catch {
    // A cache that cannot be written only costs an extra request.
  }
}

/** GET a URL with exponential backoff + jitter on 429/5xx. Returns "" on 404. */
export async function httpGet(
  url: string,
  accept = "application/json",
  cacheIf: (body: string) => boolean = () => true,
): Promise<string> {
  const cached = readCache(url)
  if (cached !== null) return cached
  const maxRetries = 6
  let delay = 500
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, {
      // Minimal headers, like curl: Glassdoor answers 403 when a browser-style
      // Accept: text/html + Accept-Language pair comes with a non-browser UA.
      headers: { "User-Agent": UA, Accept: accept },
      redirect: "follow",
      signal: AbortSignal.timeout(20000),
    })
    if (response.status === 429 || response.status >= 500) {
      if (attempt === maxRetries) throw new Error(`Request failed: ${response.status} ${response.statusText}`)
      const jitter = Math.floor(Math.random() * 500)
      await new Promise((r) => setTimeout(r, delay + jitter))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    if (response.status === 404) return ""
    if (!response.ok) throw new Error(`Request failed: ${response.status} ${response.statusText}`)
    const body = await response.text()
    if (cacheIf(body)) writeCache(url, body)
    return body
  }
  throw new Error("Request failed after max retries")
}

export async function jsonGet<T>(url: string): Promise<T | null> {
  const body = await httpGet(url)
  if (!body) return null
  try {
    return JSON.parse(body) as T
  } catch {
    throw new Error(`Non-JSON response from ${new URL(url).host}`)
  }
}

// ---------------------------------------------------------------- text hygiene

function numericEntity(cp: number): string {
  return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ""
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => numericEntity(parseInt(dec, 10)))
    .replace(/&#[xX]([0-9a-fA-F]+);/g, (_, hex) => numericEntity(parseInt(hex, 16)))
    .replace(/&nbsp;/g, " ")
}

/**
 * Undo double-encoded UTF-8 ("â€“" / "â\u0080\u0093" for "–"), which some feeds
 * (RemoteOK) emit. Only applies when every character fits in one byte and the
 * bytes form valid UTF-8; anything else is returned unchanged.
 */
export function repairMojibake(s: string | null | undefined): string | null {
  if (s == null) return null
  if (!/[Â-ô][\u0080-¿]/.test(s)) return s
  const codes = [...s].map((ch) => ch.codePointAt(0) ?? 0)
  if (codes.some((c) => c > 0xff)) return s
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(codes))
  } catch {
    return s
  }
}

const INVISIBLE_CHARS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F­؜᠎​-‏‪-‮⁠-⁯︀-️﻿\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu

/** Strip invisible characters from every string in a result, recursively: the CLI's output boundary. */
export function stripInvisible<T>(value: T): T {
  if (typeof value === "string") return value.replace(INVISIBLE_CHARS, "") as T
  if (Array.isArray(value)) return value.map(stripInvisible) as T
  if (value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, stripInvisible(v)])) as T
  }
  return value
}

const ATTRS = String.raw`(?:[^>"']|"[^"]*"|'[^']*')*`
const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"])

function isHiddenTag(attrs: string): boolean {
  for (const m of attrs.matchAll(/([^\s"'=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    const name = m[1].toLowerCase()
    const value = m[2] ?? m[3] ?? m[4] ?? ""
    if (name === "hidden") return true
    if (name === "style" && /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|mso-hide\s*:\s*all)\b/i.test(value)) {
      return true
    }
  }
  return false
}

/** Drop markup a browser never renders (comments, script/style/template, hidden elements). */
export function visibleHtml(html: string): string {
  const src = html
    .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
    .replace(/<(script|style|template)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, "")
  const open = new RegExp(`<([a-zA-Z][a-zA-Z0-9-]*)(\\s${ATTRS})?>`, "g")
  const kept: string[] = []
  let from = 0
  let m: RegExpExecArray | null
  while ((m = open.exec(src)) !== null) {
    if (!m[2] || !isHiddenTag(m[2])) continue
    const tag = m[1].toLowerCase()
    let end = open.lastIndex
    if (!VOID_TAGS.has(tag)) {
      const same = new RegExp(`<(/?)([a-zA-Z][a-zA-Z0-9-]*)${ATTRS}>`, "g")
      same.lastIndex = end
      end = src.length
      let depth = 1
      let s: RegExpExecArray | null
      while ((s = same.exec(src)) !== null) {
        if (s[2].toLowerCase() !== tag) continue
        if (s[1]) depth--
        else depth++
        if (depth === 0) {
          end = same.lastIndex
          break
        }
      }
    }
    kept.push(src.slice(from, m.index))
    from = end
    open.lastIndex = end
  }
  kept.push(src.slice(from))
  return kept.join("")
}

/** HTML fragment -> readable plain text, keeping paragraph and list breaks. */
export function htmlToText(html: string | null | undefined): string | null {
  if (!html) return null
  const withBreaks = visibleHtml(html)
    .replace(/\s+/g, " ")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|ul|ol|div|h\d|tr)>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "• ")
  const text = withBreaks
    .split("\n")
    .map((line) => decodeHtmlEntities(line.replace(new RegExp(`<${ATTRS}>`, "g"), " ")).replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  return text || null
}

// ----------------------------------------------------------- eligibility

export type Eligibility = "country" | "region" | "worldwide" | "unspecified" | "restricted"

// Regions that include each supported country. Lower-case substrings matched
// against a posting's free-text location restriction.
const REGIONS: Record<string, string[]> = {
  india: ["asia", "apac", "asia pacific", "asia-pacific", "south asia", "southeast asia", "indian subcontinent", "ist", "utc+5:30", "gmt+5:30"],
}

const WORLDWIDE = ["worldwide", "anywhere", "global", "remote anywhere", "work from anywhere", "international", "all countries"]

/**
 * Classify whether a posting's location restriction admits candidates living
 * in `country`. `restrictions` is the posting's list of allowed places (empty
 * or blank = the board gave none).
 *   country     - the country is named explicitly
 *   region      - a region containing the country is named (Asia, APAC, ...)
 *   worldwide   - open to anywhere
 *   unspecified - no usable restriction given; read the description
 *   restricted  - only other places are named
 */
export function classifyEligibility(restrictions: string[], country: string): Eligibility {
  const c = country.trim().toLowerCase()
  const items = restrictions.map((r) => r.trim().toLowerCase()).filter((r) => r && r !== "remote" && r !== "remote,")
  if (items.length === 0) return "unspecified"
  const joined = " " + items.join(" | ") + " "
  if (joined.includes(c)) return "country"
  const regions = REGIONS[c] ?? []
  for (const r of regions) {
    // Short tokens like "ist" must match as whole words.
    const re = new RegExp(`(^|[^a-z])${r.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`)
    if (re.test(joined)) return "region"
  }
  if (WORLDWIDE.some((w) => joined.includes(w))) return "worldwide"
  return "restricted"
}

export function isEligible(e: Eligibility, includeUnspecified: boolean): boolean {
  if (e === "restricted") return false
  if (e === "unspecified") return includeUnspecified
  return true
}

/** Case-insensitive match of every query word against a haystack. */
export function matchesQuery(query: string | undefined, ...fields: (string | null | undefined)[]): boolean {
  if (!query) return true
  const hay = fields.filter(Boolean).join(" \n ").toLowerCase()
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w))
}

export function withinDays(iso: string | null, days: number | undefined): boolean {
  if (!days || !iso) return true
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return true
  return Date.now() - t <= days * 86400 * 1000
}
