# remote-boards-search: endpoint reference

Recon done 2026-11-21. All three are public JSON APIs; no authentication.
User-Agent: `Mozilla/5.0 (compatible; remote-boards-cli/1.0)`.

## Himalayas

- **Search:** `GET https://himalayas.app/jobs/api/search?q=<kw>&country=<Country>&page=<n>`
  - `country` takes a capitalised country name (`India`); returns jobs that hire from it, incl. worldwide ones.
  - 20 per page. The response's own `comments` field documents `?page=2, 3, ...` for search.
  - Top level: `comments, updatedAt, offset, limit, totalCount, jobs[]`.
- **Job fields used:** `title, excerpt, companyName, employmentType, minSalary, maxSalary, currency, salaryPeriod, seniority[], locationRestrictions[], categories[], description (HTML), pubDate (unix s), guid (job URL)`.
  - Empty `locationRestrictions` = open worldwide.
- **Detail:** no single-job endpoint. `detail` searches the slug's words and matches `guid` exactly.
- **robots.txt:** `Allow: /`; disallows `page=` on the HTML listing pages (`/jobs?page=` etc.). The JSON API documents `page` itself. The CLI never requests page > 1 unless `--page` is passed.

## Remotive

- **Feed:** `GET https://remotive.com/api/remote-jobs`. The public feed is small (about 16 jobs at recon) and delayed versus the site.
- **robots.txt disallows `/*search=`**, so the CLI never sends `search=`. It fetches the whole feed and filters by keyword locally.
- **Job fields used:** `id, url, title, company_name, category, tags[], job_type, publication_date (ISO, no TZ = UTC), candidate_required_location (free text, e.g. "Worldwide", "USA", "LATAM, Europe, USA, Canada, APAC"), salary, description (HTML)`.
- **Detail:** found by `id` in the feed.
- **Terms (`0-legal-notice` in the response):** the API exists so developers can share jobs further. Don't submit Remotive jobs to third-party job sites. Link back and credit Remotive. Keep request volume low.

## RemoteOK

- **Feed:** `GET https://remoteok.com/api`. Element 0 is `{ last_updated, legal }`; elements 1..n are jobs (about 100).
- **Job fields used:** `id, slug, epoch, date, company, position, tags[], description (HTML), location, salary_min, salary_max (USD/yr), url`.
  - `location` is often blank or the employer's HQ city, not an eligibility rule. Blank means `unspecified`.
  - Some strings arrive double-encoded (UTF-8 bytes read as Latin-1); `repairMojibake` fixes them.
- **Detail:** found by `id` in the feed.
- **Terms (`legal`):** link back to the Remote OK URL (follow link) and mention Remote OK as the source. Don't use their logo.
- **robots.txt:** `User-agent: *` → `Allow: /` with `Content-Signal: search=yes, ai-train=no, use=reference`. AI *crawler* user-agents (ClaudeBot, GPTBot…) are disallowed. This CLI is a personal search tool, not a crawler, and identifies itself honestly.

## Caching

Responses are cached for 30 minutes in `<os tmpdir>/remote-boards-cli-cache/` (keyed by URL hash). Set `REMOTE_BOARDS_NO_CACHE=1` to bypass.

## Jobicy

- **Feed:** `GET https://jobicy.com/api/v2/remote-jobs?count=100` and `...&geo=india`. JSON `{ jobs: [...] }`; fields `id`, `url`, `jobTitle`, `companyName`, `jobGeo`, `jobType`, `jobLevel`, `jobDescription` (HTML), `pubDate`.
- **robots.txt:** `/api/` not disallowed.
- **Terms (`friendlyNotice`):** credit Jobicy with a direct link and send applicants to the original job URL.

## Arbeitnow

- **Feed:** `GET https://www.arbeitnow.com/api/job-board-api` (page 1 = newest 300, updated hourly). Fields `slug`, `title`, `company_name`, `remote` (bool), `location`, `tags`, `job_types`, `description` (HTML), `created_at` (epoch).
- **robots.txt:** allows everything.
- **Terms (`meta.terms`):** free public API, don't abuse, link back; commercial use needs permission.

## We Work Remotely

- **Feed:** `GET https://weworkremotely.com/remote-jobs.rss` (newest ~100 across categories). Item tags: `title` ("Company: Role"), `region`, `country`, `category`, `type`, `description` (entity-escaped HTML), `pubDate`, `link`/`guid`.
- **robots.txt:** allows `/` except account/admin pages and `/remote-jobs/*/apply`.

## Working Nomads

- **Feed:** `GET https://www.workingnomads.com/api/exposed_jobs/` (free public sample, ~40 jobs). Fields `url` (`/job/go/<id>/` redirect to the employer), `title`, `company_name`, `category_name`, `tags` (comma string), `location`, `pub_date`, `description` (HTML).
- **robots.txt:** allows everything. Only the free feed is used, never the paid Premium listings.

All four are free for job seekers: applications go to the employer at no cost.
