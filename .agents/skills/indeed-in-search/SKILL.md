---
name: indeed-in-search
version: 1.0.0
description: >
  Use this skill to search Indeed India (in.indeed.com) for job listings in
  India, including remote / work-from-home roles. Returns title, company,
  location, remote flag, date, salary and a snippet. Trigger phrases: Indeed
  India, in.indeed.com, jobs in India, remote jobs India, work from home jobs,
  WFH jobs India, naukri alternative, openings in Bengaluru / Pune / Hyderabad.
context: fork
enabled: true  # set to false to keep this portal installed but have /scrape skip it
allowed-tools: Bash(bun run .agents/skills/indeed-in-search/cli/src/cli.ts *)
---

# Indeed India Search Skill

Reads Indeed India's public search-results pages and parses the job cards embedded
in them as JSON. No login, **zero runtime dependencies** (plain `bun`).

## ⚠️ Personal use only

Indeed's terms restrict automated access. **Keep volume low**: a few queries per
run, results cached for 30 minutes. Don't use it commercially. If Indeed serves a
bot check (`code: "BLOCKED"`), **stop**. Don't retry in a loop and don't try to get
around it.

## Limits

- **No full descriptions.** `robots.txt` disallows `/viewjob`, so this skill never
  fetches job pages. Each result has a short `snippet`. For the full posting, the
  user opens the `url` in their browser and pastes the text. `detail` exits with
  `DETAIL_UNAVAILABLE` and says exactly that.
- **Remote mode** searches Indeed's "Remote" location and keeps cards flagged remote.
  Indeed's own remote attribute filter returns 403 to this client.
- **Mostly Indian employers.** Indeed India lists many Indian companies and staffing
  firms. Whether an employer is international is judged in fit evaluation.
  Snippets mentioning US/UK/EU clients or shifts are useful signals.
- `--jobage` maps to Indeed's 1 / 3 / 7 / 14-day buckets (rounded up).
- Pages 1-10 only (`robots.txt` allows `start=0..90`).

## Commands

```bash
bun run .agents/skills/indeed-in-search/cli/src/cli.ts search -q "<keywords>" [flags]
```

Query syntax: plain keywords; phrase quoting and OR not verified.

- `--query`, `-q <text>` - **required**.
- `--location`, `-l <text>` - city/state (e.g. `"Bengaluru, Karnataka"`). Omit for all India.
- `--remote remote` - remote jobs only.
- `--jobage <days>` - posted within N days (1/3/7/14 buckets).
- `--page <n>` - 1-10, 10 results per page.
- `--limit`, `-n <n>` - cap results.
- `--include-sponsored` - keep sponsored cards (dropped by default).
- `--format json|table|plain` - default `json`.

```bash
bun run .agents/skills/indeed-in-search/cli/src/cli.ts detail <jobkey>
```
Always exits 1 with `DETAIL_UNAVAILABLE` and the job URL (see Limits).

## Examples

```bash
bun run .agents/skills/indeed-in-search/cli/src/cli.ts search -q "python developer" --remote remote --jobage 7 --format table
bun run .agents/skills/indeed-in-search/cli/src/cli.ts search -q "data analyst" -l "Pune, Maharashtra" --format table
```

## Output

JSON: `{ "meta": { "count", "page" }, "results": [...] }`. Each result has
`id (jobkey), title, company, location, remote, date, url, salary, jobTypes, snippet, sponsored`.
Errors go to stderr as `{ "error", "code" }` with exit 1 (`BLOCKED`, `PARSE_FAILED`,
`NOT_FOUND`, `BAD_ARG`, `UNKNOWN_FLAG`, `DETAIL_UNAVAILABLE`).
