---
name: glassdoor-in-search
version: 1.0.0
description: >
  Use this skill to search Glassdoor India (glassdoor.co.in) for job listings
  across India, including remote / work-from-home roles. Returns title,
  company, location, date, salary range, a requirements snippet and skill
  tags. Trigger phrases: Glassdoor, glassdoor jobs, jobs in India, remote
  jobs India, work from home jobs, WFH jobs.
context: fork
enabled: true  # set to false to keep this portal installed but have /scrape skip it
allowed-tools: Bash(bun run .agents/skills/glassdoor-in-search/cli/src/cli.ts *)
---

# Glassdoor India Search Skill

Reads page 1 of Glassdoor India's public search results and parses the job cards
embedded in the page. No login, **zero runtime dependencies** (plain `bun`).

## ⚠️ Personal use only

Glassdoor's terms restrict automated access. **Keep volume low**: a few queries per
run, results cached for 30 minutes. Don't use it commercially. If Glassdoor serves a
bot check (`code: "BLOCKED"`), **stop**. Don't retry in a loop and don't try to get
around it.

## Limits

- **Page 1 only (about 30 jobs per query).** `robots.txt` disallows paginated result
  pages (`_IP<n>`), so there is no `--page`. Use specific keywords for coverage.
- **No full descriptions.** Job pages answer automated requests with HTTP 403. Each
  result carries a `snippet` (often the requirements line, e.g. "0-2 years", "MBA") and
  `attributes` (skill tags). For the full posting the user opens `url` and pastes it.
  `detail` exits with `DETAIL_UNAVAILABLE`.
- **Loose keyword matching.** Glassdoor returns related roles (e.g. marketing roles
  for "automation specialist"). Judge relevance from title and snippet.
- **Remote mode** = Glassdoor's remote filter plus a check that the location reads
  Remote / Work from home.
- **Dates** come from Glassdoor's `ageInDays` (day precision).
- Mostly Indian employers. Whether an employer is international is judged in fit evaluation.

## Commands

```bash
bun run .agents/skills/glassdoor-in-search/cli/src/cli.ts search -q "<keywords>" [flags]
```

Query syntax: plain keywords (turned into Glassdoor's URL slug); phrase quoting and OR not supported.

- `--query`, `-q <text>` - **required**. Searches all of India.
- `--remote remote` - remote / work-from-home jobs only.
- `--jobage <days>` - posted within N days (Glassdoor buckets 1/3/7/14/30, then exact filter).
- `--limit`, `-n <n>` - cap results.
- `--include-sponsored` - keep sponsored cards (dropped by default).
- `--format json|table|plain` - default `json`.

```bash
bun run .agents/skills/glassdoor-in-search/cli/src/cli.ts detail <url>
```
Always exits 1 with `DETAIL_UNAVAILABLE` (see Limits).

## Examples

```bash
bun run .agents/skills/glassdoor-in-search/cli/src/cli.ts search -q "business analyst" --remote remote --jobage 7 --format table
bun run .agents/skills/glassdoor-in-search/cli/src/cli.ts search -q "IT support" --remote remote --jobage 14 --format table
```

## Output

JSON: `{ "meta": { "count", "page" }, "results": [...] }`. Each result has
`id (listing id), title, company, location, remote, date, ageDays, url, salary, easyApply,
sponsored, attributes, snippet`. Errors go to stderr as `{ "error", "code" }` with exit 1
(`BLOCKED`, `PARSE_FAILED`, `NOT_FOUND`, `BAD_ARG`, `UNKNOWN_FLAG`, `DETAIL_UNAVAILABLE`).
