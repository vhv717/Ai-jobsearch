import { writeError } from "../helpers.js"

export interface DetailOpts {
  id: string
}

/**
 * Glassdoor job pages answer automated requests with HTTP 403, so this CLI
 * does not fetch them. `detail` exists to honour the portal-skill contract.
 */
export async function runDetail(opts: DetailOpts): Promise<number> {
  const isUrl = /^https:\/\/www\.glassdoor\.[a-z.]+\/job-listing\//i.test(opts.id.trim())
  writeError(
    "Glassdoor job pages refuse automated access (HTTP 403), so detail is not fetched. " +
      (isUrl
        ? `Open ${opts.id.trim()} in your browser and paste the description into the chat.`
        : "Open the job's url from the search results in your browser and paste the description into the chat."),
    "DETAIL_UNAVAILABLE",
  )
  return 1
}
