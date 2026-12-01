# glassdoor-in-search: endpoint reference

Recon done 2026-11-24. User-Agent: `Mozilla/5.0 (compatible; glassdoor-in-cli/1.0)`.

## Search (page 1 only)

`GET https://www.glassdoor.co.in/Job/india-<kw>-jobs-SRCH_IL.0,5_IN115_KO6,<6+len(kw)>.htm?remoteWorkType=1&fromAge=<1|3|7|14|30>`

- `<kw>` is the keyword slug: lowercase, non-alphanumerics become `-`.
  `IL.0,5` = "india" spans chars 0-5 of the slug, `IN115` = India, `KO6,n` = the keyword's span.
- `remoteWorkType=1` narrows to remote, but some city-located cards still appear, so the CLI
  also requires the card's `locationName` to read Remote / Work from home.
- `fromAge` filters by days since posting.
- **Headers matter:** with this UA, sending `Accept: text/html…` plus `Accept-Language` returned
  **403**; `Accept: */*` alone (curl's default) returned 200 (tested 2026-11-24). The CLI sends
  only `User-Agent` and `Accept: */*`. That means sending less, not impersonating a browser.
- Data: the page is Next.js. Job cards sit in the flight data, i.e. `self.__next_f.push([1,"…"])`
  JS-string chunks. Decode each chunk as JSON, concatenate them, then brace-match every
  `{"jobview":{…}}` object.
  - `jobview.header`: `jobTitleText, employerNameFromSearch, employer.name, locationName, ageInDays,
    seoJobLink, payCurrency, payPeriod, payPeriodAdjustedPay{p10,p50,p90}, easyApply, isSponsoredJob,
    expired, indeedJobAttribute.extractedJobAttributes[].value`
  - `jobview.job`: `listingId, descriptionFragmentsText[]`
- About 30 cards per page.

## Not used

- **Paginated results:** `robots.txt` has `Disallow: /Jobs/*_IP*.htm*` and `Disallow: /Job/*_IP*`.
- **Job pages** (`/job-listing/…-JV_….htm?jl=<id>`): not disallowed by robots.txt for this pattern,
  but they returned **HTTP 403** to automated requests. Never fetched.
- `/api-web/`, `/search/`, `/partner*`, `/jobview/`: disallowed.

## Bot checks

A page with no `jobview` data plus "Help Us Protect Glassdoor" / captcha text gives
`code: "BLOCKED"`. It is never cached and never retried.

## Caching

30 minutes in `<os tmpdir>/glassdoor-in-cli-cache/`. Only pages containing job data are
cached. `GLASSDOOR_NO_CACHE=1` bypasses the cache.
