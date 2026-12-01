import { httpGet, stripInvisible, writeError } from "../helpers.js"
import { buildSearchUrl, extractCardsJson, looksBlocked, parseCards, type IndeedJob, type SearchParams } from "../indeed.js"

export interface SearchOpts extends SearchParams {
  limit?: number
  includeSponsored: boolean
  format: "json" | "table" | "plain"
}

function renderTable(jobs: IndeedJob[]): string {
  if (jobs.length === 0) return "No results."
  const header = "ID".padEnd(17) + " " + "TITLE".padEnd(42) + " " + "COMPANY".padEnd(26) + " " + "LOCATION".padEnd(22) + " DATE"
  const rows = jobs.map(
    (j) =>
      `${j.id.padEnd(17)} ${j.title.slice(0, 42).padEnd(42)} ${(j.company || "—").slice(0, 26).padEnd(26)} ${(j.location || "—").slice(0, 22).padEnd(22)} ${(j.date || "—").slice(0, 10)}`,
  )
  return [header, "-".repeat(header.length), ...rows].join("\n")
}

function renderPlain(jobs: IndeedJob[]): string {
  if (jobs.length === 0) return "No results."
  return jobs
    .map(
      (j) =>
        `${j.title}\n  ${j.company || "—"} · ${j.location || "—"}${j.remote ? " (remote)" : ""} · ${(j.date || "—").slice(0, 10)}` +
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
    html = await httpGet(url, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8", (body) =>
      body.includes("mosaic-provider-jobcards"),
    )
  } catch (e) {
    if (e instanceof Error && /\b403\b/.test(e.message)) {
      writeError(
        "Indeed refused the request (HTTP 403): it is blocking automated access right now. Skip Indeed this run; do not retry in a loop or try to get around it.",
        "BLOCKED",
      )
      return 1
    }
    throw e
  }
  if (!html) {
    writeError("Indeed returned no page (404)", "NOT_FOUND")
    return 1
  }
  const data = extractCardsJson(html)
  if (!data) {
    if (looksBlocked(html)) {
      writeError(
        "Indeed served a bot check instead of results. Do not retry in a loop; wait a while, or search in your browser. This CLI does not solve captchas.",
        "BLOCKED",
      )
    } else {
      writeError("Could not find job cards in the Indeed page (markup may have changed)", "PARSE_FAILED")
    }
    return 1
  }

  let jobs = parseCards(data)
  if (opts.remote) jobs = jobs.filter((j) => j.remote)
  if (!opts.includeSponsored) jobs = jobs.filter((j) => !j.sponsored)
  if (opts.limit !== undefined) jobs = jobs.slice(0, opts.limit)
  jobs = stripInvisible(jobs)

  if (opts.format === "table") process.stdout.write(renderTable(jobs) + "\n")
  else if (opts.format === "plain") process.stdout.write(renderPlain(jobs) + "\n")
  else process.stdout.write(JSON.stringify({ meta: { count: jobs.length, page: opts.page }, results: jobs }, null, 2) + "\n")
  return 0
}
