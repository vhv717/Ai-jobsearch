import { stripInvisible, writeError } from "../helpers.js"
import { fetchDetail } from "../sources.js"

export interface DetailOpts {
  id: string
  country: string
  format: "json" | "plain"
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  const job = await fetchDetail(opts.id, opts.country)
  if (!job) {
    writeError(
      `job not found: "${opts.id}". Pass an id from search results (e.g. remotive:2091177, remoteok:1137839, himalayas:companies/<co>/jobs/<slug>) or a board URL. Feeds rotate, so older jobs may no longer be listed.`,
      "NOT_FOUND",
    )
    return 1
  }
  const clean = stripInvisible(job)
  if (opts.format === "plain") {
    process.stdout.write(
      [
        clean.title,
        `${clean.company || "—"} · ${clean.location || "—"} (${clean.eligibility}) · ${(clean.date || "—").slice(0, 10)}`,
        clean.employmentType ? `type: ${clean.employmentType}` : null,
        clean.salary ? `salary: ${clean.salary}` : null,
        clean.tags.length ? `tags: ${clean.tags.join(", ")}` : null,
        `source: ${clean.source} · ${clean.url}`,
        "",
        clean.description || "(no description)",
      ]
        .filter((l) => l !== null)
        .join("\n") + "\n",
    )
  } else {
    process.stdout.write(JSON.stringify(clean, null, 2) + "\n")
  }
  return 0
}
