# Search Queries for Job Scraper

<!-- SETUP: Customize these queries based on your skills, target roles, and location -->
<!-- REMOTE-FROM-INDIA CONFIG (added 2026-11-22): this file is set up for a candidate living in
     India who wants fully remote roles at international (US / Europe / other foreign) employers.
     The four role groups and the experience/skills filter were set on 2026-11-24 from 26 real
     applications and confirmed by the user. /setup: keep them (add terms if the user asks; don't
     replace them with generic placeholders), and keep "Search Target", "Portal invocation",
     "Remote & Employer Filter" and the remote site: lines as written - do NOT replace them with a
     city / commute-distance filter. -->

## Search Target

**Fully remote roles, open to a candidate based in India, at employers headquartered outside India**
(US, Europe, UK, Canada, Australia, Singapore, Middle East, etc.). The job must be workable from India:
the posting names India, a region containing it (Asia, APAC, South Asia, IST / UTC+5:30), or "worldwide / anywhere".

## Installed portal CLIs (primary for `/scrape`)

`/scrape` discovers every portal skill under `.agents/skills/*/SKILL.md` and runs its CLI first. You do **not** need a matching `site:` line below for those CLIs to run.

The `site:` query templates in this file are the **WebSearch fallback** - for portals without a CLI, company career pages, or when a CLI fails.

**Language scope:** write every query category in every language listed in your CLAUDE.md Languages table. For international remote roles this is normally English only. A posting requiring a language you have *not* declared, as a job condition, is excluded before scoring; a posting requiring a *higher level* than you declared in a language you *do* work in is flagged for your own judgment, not excluded - see `04-job-evaluation.md`'s Language Gate, the single source of truth for this rule.

### Portal invocation (location and remote flags for this target)

Pass these flags with every plain term. Terms themselves carry no location.

| Portal skill | Flags for remote-from-India | Notes |
|---|---|---|
| `remote-boards-search` | *(defaults: `--country India`, all seven boards)* | Remote-only boards (Himalayas, Remotive, RemoteOK, Jobicy, Arbeitnow, We Work Remotely, Working Nomads). Each result has `eligibility` (`country` / `region` / `worldwide`); "USA only"-style jobs are already dropped. **Highest-value source for this target.** |
| `linkedin-search` | `-l "India"`, and prefix each term with `remote` (e.g. `-q "remote analyst"`) | **`--remote remote` does nothing** (tested 2026-11-22: identical results for remote / onsite / unset), so never treat LinkedIn hits as remote. Keep only hits whose location is the bare country `India` or whose title says Remote/WFH, then confirm with `detail`: the description must state remote ("fully remote", "Location: Remote", "remote-first", "work from home") and not require office days. City-located hits are almost always onsite or hybrid. |
| `indeed-in-search` | `--remote remote` | Search results only (no `detail`: `/viewjob` is disallowed by robots.txt). Mostly Indian employers. Keep calls few; stop on `BLOCKED`. |

| `glassdoor-in-search` | `--remote remote` | Page 1 only (~30/query), search results only (job pages 403). Loose keyword matching: judge relevance from title + `snippet` (often the requirements line). Keep calls few; stop on `BLOCKED`. |

**Cross-portal duplicates:** the same job often appears on LinkedIn, Glassdoor, Indeed and Himalayas
under different URLs. `tools/scrape_state.py candidates` drops them before detail fetches. On top of the
exact URL / company+title match, it uses a loose match that ignores legal suffixes ("Pvt Ltd", "Inc") and
location/remote/employment tags in titles ("- India (Remote)", "| Full Time"). When two copies of one job
differ in usefulness, put the copy with the richer data (a `detail`-capable portal: LinkedIn,
remote-boards-search) **first** in the results array, because the first copy wins.

Not used: **Naukri** (results only via a private API, not accessible to this tool), **Foundit**
(reCAPTCHA on search) and **Google Jobs** (`google.com/search` is disallowed by robots.txt and
Google's terms forbid automated queries; the only legitimate route is a paid API such as SerpApi's
Google Jobs API with the user's own key, not set up). Check those manually in a browser if wanted.

## Search Sites

Primary (CLIs installed in `.agents/skills/`):
- **Himalayas, Remotive, RemoteOK, Jobicy, Arbeitnow, We Work Remotely, Working Nomads** via `remote-boards-search` - remote-only boards, mostly foreign employers
- **linkedin.com/jobs** via `linkedin-search` - location India, workplace type Remote
- **in.indeed.com** via `indeed-in-search` - remote filter

WebSearch fallback / extra coverage (no CLI):
- **weworkremotely.com**, **wellfound.com** (startups), **remote.co**, **workingnomads.com**, **jobspresso.co**
- Career pages of known remote-first companies (GitLab, Automattic, Zapier, Toptal, Deel, Remote.com, Canonical, Doist, ...)

## Query Categories

Queries are grouped by priority. Write **each category in every language from your Languages table** (see Language scope above).

Each priority has two kinds of block. **Plain terms** blocks are what the portal CLIs consume: one term per line, one CLI call per term, no `OR`, no `site:` prefix, and no location (the flags in the Portal invocation table above carry it). Quote a multi-word phrase only if the portal's `Query syntax:` line says quoting is honoured. **WebSearch-only** blocks are Google syntax (`site:`, quotes, `OR`) for the fallback path and are never passed to a CLI.

**Organize by function, not job title.** The same underlying work carries different titles across companies and markets (a "Data Scientist" role at one employer may be posted as "Insights Analyst" or "Data Consultant" at another). Name each priority category after the function it covers, and list several plausible job titles as query variants within that category rather than betting an entire priority tier on one exact title string.

**Keep terms short for the remote boards.** `remote-boards-search` requires every word of a term to match, so `python developer` finds fewer jobs than `python`. Prefer 1-2 word terms.

<!-- Role groups below were derived on 2026-11-24 from the requirements sections of 26 postings the
     user applied to (saved in documents/applications/). Common thread: entry-level / junior (0-3 yrs),
     no programming required, strong English + documentation + business tools + AI/no-code tools. -->

### Priority 1: Business Analysis (junior, non-coding)

Requirements gathering, BRDs, user stories, acceptance criteria, process flows, UAT support, Excel/Sheets
reporting, stakeholder communication. 9 of 26 applications (QuantumLoopAi, Staff-Link, Data Eminence,
ecoPortal, QBYSS, IFIT, Outsourced Pro, Controvia, Delicut).

#### Plain terms (portal CLIs)

```
business analyst
junior business analyst
requirements analyst
product business analyst
```

#### WebSearch-only (`site:` fallback)

```
site:linkedin.com/jobs "junior business analyst" remote India
site:linkedin.com/jobs "business analyst" remote India "0-2 years"
site:weworkremotely.com "business analyst"
site:himalayas.app/companies "business analyst" India
```

### Priority 2: AI & Automation Implementation (no-code)

Implementing AI tools (ChatGPT, Claude, Gemini), prompt design and output review, no-code workflow
automation (Zapier, Make, n8n, Power Automate), SOPs and process documentation, basic API/webhook
understanding without writing code. 7 of 26 (The Hello Team, Team-91, Bush & Bush, Hotwire, Acumen
Strategy, Navon, Parkland).

#### Plain terms (portal CLIs)

```
AI automation specialist
AI implementation specialist
automation specialist
no-code automation
zapier
n8n
AI specialist
```

#### WebSearch-only (`site:` fallback)

```
site:linkedin.com/jobs "AI automation specialist" remote India
site:linkedin.com/jobs "AI implementation" remote India
site:weworkremotely.com (zapier OR n8n OR "make.com") automation
site:himalayas.app/companies "automation specialist" India
```

### Priority 3: IT Support & Administration (entry-level)

Help desk / desktop support, user accounts and access, Microsoft 365, Windows, basic networking/VPN,
SaaS technical support, IT admin assistance. 6 of 26 (HIKINEX, Bcerta, GetixHealth, Applicantz,
SD Industries, Porch).

#### Plain terms (portal CLIs)

```
IT support specialist
IT administrator
desktop support
technical support
IT specialist
```

#### WebSearch-only (`site:` fallback)

```
site:linkedin.com/jobs "IT support" remote India
site:linkedin.com/jobs "technical support" SaaS remote India
site:weworkremotely.com "technical support"
```

### Priority 4: Project Coordination, Zoho & ERP

Project coordination, operations coordination, Zoho / Zoho One implementation, ERP data and admin.
4 of 26 (Syskode, searchparty digital, Tech Sierra, Medivant).

#### Plain terms (portal CLIs)

```
project coordinator
operations coordinator
zoho
ERP specialist
```

#### WebSearch-only (`site:` fallback)

```
site:linkedin.com/jobs "project coordinator" remote India
site:linkedin.com/jobs "zoho" consultant remote
site:weworkremotely.com "project coordinator"
```

## Remote & Employer Filter

This replaces a commute-distance location filter. Apply it in `/scrape` Step 3 (Quick Fit Assessment) to every result, using the portal output plus the `detail` text where available.

### 1. Must be workable from India (hard filter: exclude if it fails)

- **Fully remote.** Exclude hybrid or on-site roles, including "remote" roles that require periodic office days in an Indian city.
- **Open to India.** Keep a posting that names India, a region containing it (Asia, APAC, South Asia, IST / UTC+5:30 overlap) or worldwide/anywhere. `remote-boards-search` has already done the first pass via `eligibility`.
- **Exclude on description text** even if the board's location says worldwide: "must be based in / authorized to work in the US / EU / UK", "US residents only", state licences (e.g. "licensed in Florida & Texas"), "must be able to travel to our office weekly", security clearances.
- `eligibility: unspecified` (only if `--include-unspecified` was used): read the description; if it still doesn't say, keep it and flag "location eligibility unclear".

### 2. Employer must be international (soft filter: rank, don't silently drop)

Classify each employer and record it in the highlight bullets:

- **International (preferred):** company headquartered outside India hiring directly - e.g. a US/EU startup or product company, global remote-first company, or a foreign company's own careers page / ATS (Greenhouse, Lever, Ashby, Workable, Personio, Teamtailor).
- **Indian entity of a foreign company:** e.g. "<Company> India Pvt Ltd", a GCC / captive centre. Acceptable, flag it.
- **Indian employer or staffing / outsourcing firm serving foreign clients:** e.g. "US shift", "UK client", "offshore", "Pvt Ltd" recruiter or agency. Flag as **Low** unless the user says they accept these; never present one as a direct international hire.
- Signals of international employers: salary in USD/EUR/GBP, "contractor via Deel / Remote.com / Oyster / Rippling", HQ in another country on the company page, `.com` careers page with global offices. Signals of Indian employers/agencies: "Pvt Ltd" / "Private Limited", INR CTC / LPA salary, "immediate joiners", "notice period", walk-ins, Indian city in the company name or location.

### 3. Experience & skills level (hard filter: exclude if it fails)

The user targets roles they can get **without a programming background or long experience**. Read the
posting's Requirements / Qualifications / Experience section, not just the title.

- **Exclude** if the posting *requires* a programming language (Python, Java, JavaScript, SQL, R, etc.)
  as a must-have, or the job is mainly writing code (developer, software/data/ML engineer, SDET).
  Coding listed as "a plus", "preferred", "nice to have" or "bonus" is fine: keep it.
- **Exclude** if it requires **4+ years** of experience, or the title is Senior / Lead / Principal /
  Manager / Head / Director (exception: a "manager" title whose requirements still say 0-3 years).
- **Flag, don't exclude:** exactly 3 years required, or "2-5 years" style ranges (show "stretch: X years").
- **Good signals** (raise fit): "0-2 years", "entry level", "fresh graduates", "internships count",
  "graduate in any field", "no specific qualification required", "we value skills over formal
  qualifications", AI tools (ChatGPT / Claude / Gemini), no-code tools (Zapier / Make / n8n /
  Power Automate), Excel / Google Sheets, Jira / Trello / Asana / ClickUp / Monday, Microsoft 365,
  Zoho, HubSpot, documentation / SOPs / user stories.

### 4. Practical flags (surface, don't exclude)

- **Engagement type:** full-time employee via EOR vs independent contractor (record as `employment_type` from the posting text only).
- **Time zone:** note required overlap (e.g. "4h overlap with US Eastern" = late evening IST).
- **Pay:** note currency and range when given.

## Language Filter

Your working languages and levels are in CLAUDE.md's Languages table. When filtering scraped results, apply `04-job-evaluation.md`'s Language Gate: a posting requiring a language you haven't declared at all is excluded; a posting requiring a higher level than you declared in a language you do work in is not excluded, flag it clearly instead (see `job-scraper/SKILL.md`'s Step 3 "Quick Fit Assessment" for how the flag surfaces in `/scrape` output). Postings simply *written* in a language you don't work in, that don't require it on the job, are fine.

## Date Filter

Only include jobs posted within the last 14 days, matching `/scrape` Step 1b.3: use a supported recency filter or filter the returned publication dates client-side. A future application deadline does not bypass this discovery window; `/rank` handles deadline expiry and urgency separately after discovery. If a posting date cannot be determined, include it but flag as "date unknown".

## Adapting Queries

If the user specifies a focus area, select queries from the matching category and also generate 2-3 custom queries for that focus. For example:
- "/scrape [focus_area]" -> relevant category queries + custom focus-specific queries
