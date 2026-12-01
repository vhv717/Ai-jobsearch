import { httpGet, stripInvisible, writeError } from "../helpers.js"
import {
  buildSearchUrl,
  extractJobviews,
  flightText,
  looksBlocked,
  parseJobviews,
  type GlassdoorJob,
  type SearchParams,
} from "../glassdoor.js"

export interface SearchOpts extends SearchParams {
  limit?: number
  includeSponsored: boolean
  format: "json" | "table" | "plain"
}

function renderTable(jobs: GlassdoorJob[]): string {
  if (jobs.length === 0) return "No results."
  const header = "ID".padEnd(14) + " " + "TITLE".padEnd(42) + " " + "COMPANY".padEnd(26) + " " + "LOCATION".padEnd(16) + " DATE"
  const rows = jobs.map(
    (j) =>
      `${j.id.padEnd(14)} ${j.title.slice(0, 42).padEnd(42)} ${(j.company || "—").slice(0, 26).padEnd(26)} ${(j.location || "—").slice(0, 16).padEnd(16)} ${j.date || "—"}`,
  )
  return [header, "-".repeat(header.length), ...rows].join("\n")
}

function renderPlain(jobs: GlassdoorJob[]): string {
  if (jobs.length === 0) return "No results."
  return jobs
    .map(
      (j) =>
        `${j.title}\n  ${j.company || "—"} · ${j.location || "—"} · ${j.date || "—"}` +
        (j.salary ? `\n  salary: ${j.salary}` : "") +
        (j.snippet ? `\n  ${j.snippet.replace(/\n+/g, " ").slice(0, 300)}` : "") +
        `\n  id: ${j.id}\n  ${j.url}`,
    )
    .join("\n\n")
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  const url = buildSearchUrl(opts)
  let html: string
  try {
    html = await httpGet(url, "*/*", (body) => body.includes("jobview"))
  } catch (e) {
    if (e instanceof Error && /\b403\b/.test(e.message)) {
      writeError(
        "Glassdoor refused the request (HTTP 403): it is blocking automated access right now. Skip Glassdoor this run; do not retry in a loop or try to get around it.",
        "BLOCKED",
      )
      return 1
    }
    throw e
  }
  if (!html) {
    writeError("Glassdoor returned no page (404)", "NOT_FOUND")
    return 1
  }
  const views = extractJobviews(flightText(html))
  if (views.length === 0) {
    if (looksBlocked(html)) {
      writeError(
        "Glassdoor served a bot check instead of results. Do not retry in a loop; wait, or search in your browser. This CLI does not solve captchas.",
        "BLOCKED",
      )
      return 1
    }
    // A results page with zero matches is not an error.
    if (/0 .*jobs in India|no jobs found|didn.t find any/i.test(html)) {
      process.stdout.write(opts.format === "json" ? JSON.stringify({ meta: { count: 0, page: 1 }, results: [] }, null, 2) + "\n" : "No results.\n")
      return 0
    }
    writeError("Could not find job cards in the Glassdoor page (markup may have changed)", "PARSE_FAILED")
    return 1
  }

  let jobs = parseJobviews(views)
  if (opts.remote) jobs = jobs.filter((j) => j.remote)
  if (opts.jobage) jobs = jobs.filter((j) => j.ageDays === null || j.ageDays <= opts.jobage!)
  if (!opts.includeSponsored) jobs = jobs.filter((j) => !j.sponsored)
  if (opts.limit !== undefined) jobs = jobs.slice(0, opts.limit)
  jobs = stripInvisible(jobs)

  if (opts.format === "table") process.stdout.write(renderTable(jobs) + "\n")
  else if (opts.format === "plain") process.stdout.write(renderPlain(jobs) + "\n")
  else process.stdout.write(JSON.stringify({ meta: { count: jobs.length, page: 1 }, results: jobs }, null, 2) + "\n")
  return 0
}
