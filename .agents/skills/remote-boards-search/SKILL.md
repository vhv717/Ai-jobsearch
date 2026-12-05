---
name: remote-boards-search
version: 1.0.0
description: >
  Use this skill to find fully remote jobs at international (US, European and
  other foreign) companies that hire candidates living in a given country,
  default India. Searches the remote-only boards Himalayas, Remotive and
  RemoteOK and keeps only postings whose location restriction admits that
  country (named explicitly, via a region like Asia/APAC, or worldwide).
  Trigger phrases: remote jobs, work from home, WFH, remote jobs for Indians,
  international remote jobs, work remotely for a foreign company, remote job
  from India, US company remote India, Europe company remote India.
context: fork
enabled: true  # set to false to keep this portal installed but have /scrape skip it
allowed-tools: Bash(bun run .agents/skills/remote-boards-search/cli/src/cli.ts *)
---

# Remote Boards Search Skill

Searches three **remote-only** job boards through their public JSON APIs and
returns the jobs a candidate in your country may apply for. No login, no API key,
**zero runtime dependencies** (plain `bun`).

| Board | What it adds | Notes |
|---|---|---|
| **Himalayas** | Server-side "hires from <country>" filter; the largest India-eligible pool | Paginates (20/page) |
| **Remotive** | Curated remote jobs, mostly US/EU employers | Small, delayed public feed (~15-20 jobs); filtered locally |
| **RemoteOK** | Large global remote feed | `location` is often the employer's base, so blank ones are `unspecified` |
| **Jobicy** | Newest 100 jobs plus the newest 100 tagged India | `jobGeo` (APAC, Anywhere, country names) |
| **Arbeitnow** | Mostly Europe-based; only jobs flagged remote are kept | `location` is often a German city or "Homeoffice", so many are `restricted`/`unspecified` |
| **We Work Remotely** | Public RSS of the newest ~100 jobs | `<region>` ("Anywhere in the World", "USA Only", ...) |
| **Working Nomads** | Free public sample feed (~40 jobs) | `location` text; time-zone-only restrictions count as `restricted` |

## ⚠️ Personal use only

Each board's API terms ask you to **credit and link back to the board** and not to
republish its listings on other job sites. Keep volume low: feeds are cached for
30 minutes so one `/scrape` run fetches each feed once.

## Eligibility

Every result carries an `eligibility` field:

- `country` - your country is named in the allowed locations
- `region` - a region containing it is named (Asia, APAC, IST / UTC+5:30, ...)
- `worldwide` - open to anywhere
- `unspecified` - the board gave no restriction; returned only with `--include-unspecified`. Read the description before applying.

Postings restricted to other places only ("USA only", "Europe") are always dropped.
The label is a first pass from the board's structured field: **the description can
still say otherwise** (e.g. "must be US-based", "Florida & Texas licensed"), so the
fit evaluation must read it.

**Indian employers:** Himalayas' India filter also returns Indian companies and
staffing agencies hiring remotely. Deciding whether an employer is international
happens in fit evaluation, not here.

## Commands

### Search

```bash
bun run .agents/skills/remote-boards-search/cli/src/cli.ts search [flags]
```

Query syntax: plain keywords, every word must match (title, company, tags); phrase quoting and OR are not supported.

- `--query`, `-q <text>` - keywords. Recommended.
- `--source`, `-s <list>` - `himalayas,remotive,remoteok,jobicy,arbeitnow,weworkremotely,workingnomads` or `all` (default).
- `--country`, `-c <name>` - where the candidate lives. Default `India`.
- `--include-unspecified` - also return jobs with no stated restriction.
- `--jobage <days>` - posted within N days.
- `--page <n>` - 1-indexed; only Himalayas paginates.
- `--limit`, `-n <n>` - cap results.
- `--format json|table|plain` - default `json`.

### Detail

```bash
bun run .agents/skills/remote-boards-search/cli/src/cli.ts detail <id|url> [--format json|plain]
```

`id` is the `id` from search results (`himalayas:companies/<co>/jobs/<slug>`,
`remotive:<n>`, `remoteok:<n>`, `jobicy:<n>`, `arbeitnow:<slug>`, `weworkremotely:<slug>`, `workingnomads:<n>`) or the board's job URL. Returns the full description.
Feeds rotate, so an old job can return `NOT_FOUND`.

## Examples

```bash
bun run .agents/skills/remote-boards-search/cli/src/cli.ts search -q "python" --format table
bun run .agents/skills/remote-boards-search/cli/src/cli.ts search -q "data analyst" --jobage 14 --format table
bun run .agents/skills/remote-boards-search/cli/src/cli.ts search -q "devops" -s himalayas --page 2 --format table
bun run .agents/skills/remote-boards-search/cli/src/cli.ts detail remotive:1680495 --format plain
```

## Output

JSON: `{ "meta": { "count", "page", "country", "sources", "failedSources" }, "results": [...] }`.
Each result has `id, source, title, company, location, eligibility, date, url,
employmentType, salary, tags, excerpt` (missing values are `null`).

If one board fails, results from the others are still returned, the failure is listed
in `meta.failedSources` and on stderr, and the exit code is 0. If every board fails,
stderr gets `{ "error", "code": "FETCH_FAILED" }` and the exit code is 1.
