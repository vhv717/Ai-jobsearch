import { writeError } from "../helpers.js"
import { BASE } from "../indeed.js"

export interface DetailOpts {
  id: string
}

/**
 * Indeed's robots.txt disallows /viewjob (and it answers automated requests
 * with 403), so this CLI does not fetch job pages. `detail` exists to honour
 * the portal-skill contract: it validates the id and explains what to do.
 */
export async function runDetail(opts: DetailOpts): Promise<number> {
  const m = opts.id.trim().match(/(?:jk=|^)([0-9a-f]{12,20})\b/i)
  const url = m ? `${BASE}/viewjob?jk=${m[1].toLowerCase()}` : null
  writeError(
    `Indeed job pages are disallowed for automated access (robots.txt: Disallow: /viewjob), so detail is not fetched. ` +
      (url ? `Open ${url} in your browser and paste the description into the chat.` : `"${opts.id}" is not an Indeed jobkey.`),
    "DETAIL_UNAVAILABLE",
  )
  return 1
}
