# AI Job Search

My personal job-search workspace, run with [Claude Code](https://claude.com/claude-code).

It searches job boards for **fully remote, entry-level roles open to candidates in India**, posted by international employers, and turns each day's results into a spreadsheet with clickable links.

## What it does

- **Searches** LinkedIn, Glassdoor and the remote-only boards Himalayas, Remotive and RemoteOK for jobs posted in the last 24 hours
- **Filters** out duplicates, senior roles, jobs that require coding or 4+ years of experience, and jobs that aren't actually remote
- **Reads each description** to confirm remote status and the experience asked
- **Builds a spreadsheet** grouped into business analyst, AI / automation, IT support, and coordination roles

The job-board search tools live in `.agents/skills/`. Daily spreadsheets are saved to `job_scraper/` and kept out of git.

## Requirements

- [Claude Code](https://claude.com/claude-code)
- [Bun](https://bun.sh) for the job-board search tools
- Python 3 with `openpyxl` for the spreadsheets
- A TeX distribution (for example MiKTeX) for CVs and cover letters

## Credits

Built on [ai-job-search](https://github.com/MadsLorentzen/ai-job-search) by Mads Lorentzen and its contributors, used under the [MIT License](LICENSE).
