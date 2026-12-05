#!/usr/bin/env bun
// remote-boards-cli: search remote-only job boards (Himalayas, Remotive,
// RemoteOK) for jobs whose location restriction admits candidates in a given
// country (default India). Zero runtime dependencies; runs with plain `bun`.
//
// Personal use only: link back to and credit each board, keep volume low, and
// don't republish their listings (each board's API terms; see url-reference.md).

import { runSearch, type SearchOpts } from "./commands/search.js"
import { runDetail, type DetailOpts } from "./commands/detail.js"
import { SOURCES, type SourceName } from "./sources.js"

interface Flags {
  _: string[]
  [k: string]: string | boolean | string[]
}

const BOOLEAN_FLAGS = new Set(["include-unspecified", "help", "h"])

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] }
  const alias: Record<string, string> = { q: "query", n: "limit", s: "source", c: "country" }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith("-") && a.length > 1) {
      const key = alias[a.replace(/^-+/, "")] ?? a.replace(/^-+/, "")
      const next = argv[i + 1]
      if (BOOLEAN_FLAGS.has(key) || next === undefined || next.startsWith("-")) {
        flags[key] = true
      } else {
        flags[key] = next
        i++
      }
    } else {
      ;(flags._ as string[]).push(a)
    }
  }
  return flags
}

const HELP = `remote-boards-cli - remote jobs from Himalayas, Remotive and RemoteOK,
filtered to ones open to candidates in your country (default: India)

USAGE
  bun run src/cli.ts search [flags]
  bun run src/cli.ts detail <id|url> [--country <name>] [--format json|plain]

SEARCH FLAGS
  --query, -q <text>        Keywords (title, skill). All words must match. Recommended.
  --source, -s <list>       Comma list of himalayas,remotive,remoteok,jobicy,arbeitnow,weworkremotely,workingnomads, or "all" (default).
  --country, -c <name>      Country the candidate lives in. Default "India".
  --include-unspecified     Also return jobs whose board gives no location restriction
                            (mostly RemoteOK); check the description before applying.
  --jobage <days>           Posted within N days. Default: all.
  --page <n>                1-indexed page. Only Himalayas paginates (20/page); the
                            Remotive and RemoteOK feeds return everything on page 1.
  --limit, -n <n>           Cap results emitted (client-side).
  --format <fmt>            json (default) | table | plain.

ELIGIBILITY (every result carries one)
  country      the country is named in the job's allowed locations
  region       a region containing it is named (Asia, APAC, IST/UTC+5:30, ...)
  worldwide    open to anywhere
  unspecified  the board gave no restriction (shown only with --include-unspecified)
  Jobs restricted to other places only (e.g. "USA only") are always dropped.

EXAMPLES
  bun run src/cli.ts search -q "python" --format table
  bun run src/cli.ts search -q "data analyst" --jobage 14 --include-unspecified --format table
  bun run src/cli.ts search -q "devops" -s himalayas --page 2
  bun run src/cli.ts detail remotive:2091177 --format plain

Personal use only - credit and link back to each board; keep volume low.
`

const KNOWN_FLAGS: Record<string, Set<string>> = {
  search: new Set(["query", "source", "country", "include-unspecified", "jobage", "page", "limit", "format", "help", "h"]),
  detail: new Set(["country", "format", "help", "h"]),
}

function fail(error: string, code: string): number {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
  return 1
}

function nonEmpty(flags: Flags, name: string): string | null | undefined {
  const v = flags[name]
  if (v === undefined) return undefined
  if (typeof v !== "string" || !v.trim()) return null
  return v.trim()
}

function wholeNumber(flags: Flags, name: string): number | null | undefined {
  const raw = flags[name]
  if (raw === undefined) return undefined
  const val = typeof raw === "string" ? Number(raw.trim()) : NaN
  if (!Number.isInteger(val) || val < 1) return null
  return val
}

async function main(): Promise<number> {
  const flags = parseFlags(process.argv.slice(2))
  const cmd = (flags._ as string[])[0]

  if (!cmd || flags.help || flags.h) {
    process.stdout.write(HELP)
    return cmd ? 0 : 1
  }

  const known = KNOWN_FLAGS[cmd]
  if (!known) return fail(`Unknown command "${cmd}"`, "BAD_CMD")
  for (const key of Object.keys(flags)) {
    if (key !== "_" && !known.has(key)) {
      return fail(
        `unknown flag --${key} for '${cmd}' - flags are never silently ignored, because a discarded filter changes what the search returns; see --help`,
        "UNKNOWN_FLAG",
      )
    }
  }

  const country = nonEmpty(flags, "country")
  if (country === null) return fail("--country requires a non-empty value", "BAD_ARG")

  if (cmd === "search") {
    const query = nonEmpty(flags, "query")
    if (query === null) return fail("--query requires a non-empty value", "BAD_ARG")

    let sources: SourceName[] = SOURCES
    const src = nonEmpty(flags, "source")
    if (src === null) return fail("--source requires a value", "BAD_ARG")
    if (src && src.toLowerCase() !== "all") {
      const list = src.toLowerCase().split(",").map((s) => s.trim()).filter(Boolean)
      const bad = list.filter((s) => !SOURCES.includes(s as SourceName))
      if (bad.length || list.length === 0) {
        return fail(`--source must be "all" or a comma list of ${SOURCES.join("|")}, got "${src}"`, "BAD_ARG")
      }
      sources = [...new Set(list)] as SourceName[]
    }

    const fmt = flags.format !== undefined ? String(flags.format) : "json"
    if (!["json", "table", "plain"].includes(fmt)) return fail(`--format must be one of json|table|plain, got "${fmt}"`, "BAD_ARG")

    const nums: Record<string, number | undefined> = {}
    for (const name of ["jobage", "page", "limit"]) {
      const v = wholeNumber(flags, name)
      if (v === null) return fail(`--${name} must be a whole number of at least 1, got "${flags[name]}"`, "BAD_ARG")
      nums[name] = v
    }

    const opts: SearchOpts = {
      query: query ?? undefined,
      sources,
      country: country ?? "India",
      includeUnspecified: flags["include-unspecified"] === true,
      jobage: nums.jobage,
      page: nums.page ?? 1,
      limit: nums.limit,
      format: fmt as SearchOpts["format"],
    }
    return runSearch(opts)
  }

  // detail
  const id = (flags._ as string[])[1]
  if (!id) return fail("detail requires an <id|url>", "NO_ID")
  const fmt = flags.format !== undefined ? String(flags.format) : "json"
  if (!["json", "plain"].includes(fmt)) return fail(`--format must be one of json|plain, got "${fmt}"`, "BAD_ARG")
  const opts: DetailOpts = { id, country: country ?? "India", format: fmt as DetailOpts["format"] }
  return runDetail(opts)
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    process.stderr.write(JSON.stringify({ error: e instanceof Error ? e.message : String(e), code: "INTERNAL_ERROR" }) + "\n")
    process.exit(1)
  })
