import { isEligible, stripInvisible, withinDays, writeError } from "../helpers.js"
import { searchSource, type Job, type SourceName } from "../sources.js"

export interface SearchOpts {
  query?: string
  sources: SourceName[]
  country: string
  includeUnspecified: boolean
  jobage?: number
  page: number
  limit?: number
  format: "json" | "table" | "plain"
}

function renderTable(jobs: Job[]): string {
  if (jobs.length === 0) return "No results."
  const header =
    "SOURCE".padEnd(10) + " " + "TITLE".padEnd(40) + " " + "COMPANY".padEnd(24) + " " + "ELIGIBLE".padEnd(11) + " " + "LOCATION".padEnd(22) + " DATE"
  const rows = jobs.map(
    (j) =>
      `${j.source.padEnd(10)} ${j.title.slice(0, 40).padEnd(40)} ${(j.company || "—").slice(0, 24).padEnd(24)} ${j.eligibility.padEnd(11)} ${(j.location || "—").slice(0, 22).padEnd(22)} ${(j.date || "—").slice(0, 10)}`,
  )
  return [header, "-".repeat(header.length), ...rows].join("\n")
}

function renderPlain(jobs: Job[]): string {
  if (jobs.length === 0) return "No results."
  return jobs
    .map(
      (j) =>
        `${j.title}\n  ${j.company || "—"} · ${j.location || "—"} (${j.eligibility}) · ${(j.date || "—").slice(0, 10)} · ${j.source}` +
        (j.salary ? `\n  salary: ${j.salary}` : "") +
        `\n  id: ${j.id}\n  ${j.url}`,
    )
    .join("\n\n")
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  const errors: { source: SourceName; error: string }[] = []
  const settled = await Promise.all(
    opts.sources.map(async (s) => {
      try {
        return await searchSource(s, { query: opts.query, country: opts.country, page: opts.page })
      } catch (e) {
        errors.push({ source: s, error: e instanceof Error ? e.message : String(e) })
        return [] as Job[]
      }
    }),
  )

  // Every requested source failed: that is an error, not "no results".
  if (errors.length === opts.sources.length) {
    writeError(`all sources failed: ${errors.map((e) => `${e.source}: ${e.error}`).join("; ")}`, "FETCH_FAILED")
    return 1
  }

  let jobs = settled
    .flat()
    .filter((j) => isEligible(j.eligibility, opts.includeUnspecified))
    .filter((j) => withinDays(j.date, opts.jobage))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
  if (opts.limit !== undefined) jobs = jobs.slice(0, opts.limit)
  jobs = stripInvisible(jobs)

  if (opts.format === "table") {
    process.stdout.write(renderTable(jobs) + "\n")
  } else if (opts.format === "plain") {
    process.stdout.write(renderPlain(jobs) + "\n")
  } else {
    process.stdout.write(
      JSON.stringify(
        {
          meta: { count: jobs.length, page: opts.page, country: opts.country, sources: opts.sources, failedSources: errors },
          results: jobs,
        },
        null,
        2,
      ) + "\n",
    )
  }
  // A partial failure still returns what worked, but is reported on stderr too.
  for (const e of errors) writeError(`${e.source}: ${e.error}`, "SOURCE_FAILED")
  return 0
}
