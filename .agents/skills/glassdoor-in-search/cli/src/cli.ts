#!/usr/bin/env bun
// glassdoor-in-cli: search Glassdoor India (glassdoor.co.in) results, page 1.
// Zero runtime dependencies; runs with plain `bun`.
//
// Personal use only. Glassdoor's terms restrict automated access; keep volume
// low, never retry through a bot check, and don't use it commercially.
// Job pages return 403 and paginated result pages are disallowed by
// robots.txt; neither is ever requested.

import { runSearch, type SearchOpts } from "./commands/search.js"
import { runDetail } from "./commands/detail.js"

interface Flags {
  _: string[]
  [k: string]: string | boolean | string[]
}

const BOOLEAN_FLAGS = new Set(["include-sponsored", "help", "h"])

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] }
  const alias: Record<string, string> = { q: "query", n: "limit" }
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

const HELP = `glassdoor-in-cli - search Glassdoor India (glassdoor.co.in), page 1 of results

USAGE
  bun run src/cli.ts search --query "<keywords>" [flags]
  bun run src/cli.ts detail <url>     (explains why detail is unavailable)

SEARCH FLAGS
  --query, -q <text>     Keywords. REQUIRED. Searched across all of India.
  --remote <mode>        "remote" to keep only remote / work-from-home jobs
                         (Glassdoor's remote filter plus a location check).
  --jobage <days>        Posted within N days; Glassdoor buckets 1/3/7/14/30
                         (rounded up), then filtered exactly on age.
  --limit, -n <n>        Cap results emitted (client-side).
  --include-sponsored    Keep sponsored cards (dropped by default).
  --format <fmt>         json (default) | table | plain.

  No --page: robots.txt disallows paginated result pages, so only page 1
  (about 30 jobs) is read. Use narrower keywords for more coverage.

EXAMPLES
  bun run src/cli.ts search -q "business analyst" --remote remote --jobage 3 --format table
  bun run src/cli.ts search -q "IT support" --remote remote --format table

Personal use only - Glassdoor's terms restrict automated access; keep volume low.
`

const KNOWN_FLAGS: Record<string, Set<string>> = {
  search: new Set(["query", "remote", "jobage", "limit", "include-sponsored", "format", "help", "h"]),
  detail: new Set(["format", "help", "h"]),
}

function fail(error: string, code: string): number {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
  return 1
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

  if (cmd === "detail") {
    const id = (flags._ as string[])[1]
    if (!id) return fail("detail requires a <url>", "NO_ID")
    return runDetail({ id })
  }

  const query = flags.query
  if (typeof query !== "string" || !query.trim()) {
    return fail('--query/-q is required and must be non-empty (e.g. -q "business analyst")', "BAD_ARG")
  }
  const remote = flags.remote
  if (remote !== undefined && (typeof remote !== "string" || remote.toLowerCase() !== "remote")) {
    return fail(`--remote supports only "remote", got ${typeof remote === "string" ? `"${remote}"` : "no value"}`, "BAD_ARG")
  }
  const fmt = flags.format !== undefined ? String(flags.format) : "json"
  if (!["json", "table", "plain"].includes(fmt)) return fail(`--format must be one of json|table|plain, got "${fmt}"`, "BAD_ARG")

  const nums: Record<string, number | undefined> = {}
  for (const name of ["jobage", "limit"]) {
    const v = wholeNumber(flags, name)
    if (v === null) return fail(`--${name} must be a whole number of at least 1, got "${flags[name]}"`, "BAD_ARG")
    nums[name] = v
  }

  const opts: SearchOpts = {
    query: query.trim(),
    remote: remote !== undefined,
    jobage: nums.jobage,
    limit: nums.limit,
    includeSponsored: flags["include-sponsored"] === true,
    format: fmt as SearchOpts["format"],
  }
  return runSearch(opts)
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    process.stderr.write(JSON.stringify({ error: e instanceof Error ? e.message : String(e), code: "INTERNAL_ERROR" }) + "\n")
    process.exit(1)
  })
