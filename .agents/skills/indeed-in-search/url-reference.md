# indeed-in-search: endpoint reference

Recon done 2026-11-21/22. User-Agent: `Mozilla/5.0 (compatible; indeed-in-cli/1.0)`.

## Search

`GET https://in.indeed.com/jobs?q=<kw>&l=<location>&fromage=<1|3|7|14>&start=<0,10,...,90>`

- Results are server-rendered. The job cards are embedded as JSON in
  `window.mosaic.providerData["mosaic-provider-jobcards"] = {...};`
  at `metaData.mosaicProviderJobCardsModel.results[]`, about 15 per page.
- Card fields used: `jobkey` (hex), `displayTitle`/`title`, `company`, `formattedLocation`,
  `remoteLocation` (bool), `pubDate` (epoch ms), `salarySnippet.text`, `extractedSalary{min,max,type}`,
  `jobTypes[]`, `snippet` (HTML), `sponsored`.
- `l=Remote` returns remote listings. The remote attribute filter `sc=0kf:attr(DSQF7);`
  returned **HTTP 403** to this client (2026-11-22), so it is not used.
- The JSON object is extracted by brace-matching (string-aware), not by a regex up to `;`.

## Detail: not used

- `robots.txt` (`User-agent: *`): `Disallow: /viewjob` and `Disallow: /m/viewjob`.
  A test request returned 403. The CLI builds `https://in.indeed.com/viewjob?jk=<jobkey>`
  only as a link for the user to open.

## robots.txt notes (User-agent: *)

- `Allow: /` plus explicit `Allow: /*&start=0&` … `/*&start=90&` (pages 1-10).
- Disallowed and avoided: `/*rt=nc`, `/*&alid=`, `/*&iafilter=`, `/*?rss`, `/advanced_search`,
  `/viewjob`, `/jobs/IN/` (and other country-prefixed `/jobs/XX/` paths).

## Bot checks

A bot-check page (no job-card JSON plus captcha/"just a moment" text) gives
`code: "BLOCKED"` and is never cached. The CLI does not retry through it.

## Caching

30 minutes in `<os tmpdir>/indeed-in-cli-cache/`. Only pages that contain job cards
are cached. `INDEED_NO_CACHE=1` bypasses the cache.
